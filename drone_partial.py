"""Forecast a visibly moving disc with one or zero usable shadow measurements."""

import csv
import sys
from concurrent.futures import ProcessPoolExecutor
from itertools import product

import numpy as np
from numpy.linalg import norm
from numpy.polynomial import Polynomial

from arc_fit import fit_observed_flight
from drone_forecast import STYLES, enough
from drone_pass import (
    CLIP,
    OFFSET,
    ROOT,
    SCALE,
    camera,
    disc_pair,
    frames,
    paired_frames,
    passes,
    save,
    seconds,
    sightings,
    source_ticks,
    status,
    transforms,
    warp,
)
from pass_forecast import PARAMETERS, rms
from pass_refit import candidates
from plate_contact import LandingDuringFit
from shadow_pass import opening_guess

EXTRA = ROOT / "examples/drone-plates.csv"
REPORT = ROOT / "reports/drone-plates.csv"
# Disc and hand overlap at 338. At 668 and 670 only part of the disc
# contrasts with the white pitch marking.
HAND = {338}
LINE = {668, 670}


def review(path):
    track = passes()
    clock = np.loadtxt(ROOT / "reports/drone-clock.csv", delimiter=",", skiprows=1)
    best = clock[np.argmin(clock[:, 2])]
    view, _, _, sun = camera()
    vertex = view([[*sun, 0]])[0]
    disputed = {
        int(row[1])
        for k in (3, 5)
        for row in sightings(k)
        if status(row) == "multiple plates"
    }
    extra = []
    for n, number, recent, (h, _, _) in frames(path, [3, 5]):
        if n not in disputed:
            continue
        hint = track[n * SCALE + OFFSET] * best[[4, 6]] + best[[3, 5]]
        row = disc_pair(n, number, recent, h, hint, vertex, area_limits=(65, 145))
        if row[2] == 1:
            extra.append(row[:8])
    save(EXTRA, ["pass", "frame", "plates", "rawU", "rawV", "area", "u", "v"], extra)


def plate_frames(number):
    early, late = paired_frames(number)
    if enough(early, late):
        marks = np.vstack([early, late])
    else:
        extra = {
            int(r[1]): r
            for r in np.loadtxt(EXTRA, delimiter=",", skiprows=1, ndmin=2)
            if int(r[0]) == number
        }
        marks = []
        for row in sightings(number):
            n = int(row[1])
            match = status(row)
            if n in HAND or match == "transfer":
                continue
            if n in extra:
                if match != "multiple plates":
                    raise ValueError("Unexpected second plate measurement")
                row = extra[n]
            if row[2] == 1 and 65 <= row[5] <= 145:
                shadow = row[12:14] if match == "pair" else [np.nan, np.nan]
                marks.append([n, *row[6:8], *shadow])
        marks = np.array(marks)
    split = np.mean(CLIP["events"][number - 1])
    before = source_ticks(marks[:, 0]) <= split
    early, late = marks[before], marks[~before]
    if not enough(early, late):
        raise ValueError("Insufficient image positions for the comparison")
    late[:, 3:] = np.nan
    return early, late


def launch_images(early, use_shadow):
    selected = early.copy()
    available = np.flatnonzero(np.isfinite(early[:, 3]))
    selected[:, 3:] = np.nan
    if use_shadow:
        if not len(available):
            raise ValueError("Pass has no early shadow")
        selected[available[0], 3:] = early[available[0], 3:]
    return selected


def grade(estimate, later, inv):
    if len(estimate) < len(later):
        return {"status": "landed", "reached": len(estimate)}
    error = []
    for p, mark in zip(estimate, later, strict=True):
        pred, measured = warp([p, mark[1:3]], inv[int(mark[0])])
        error.append(pred - measured)
    clean = ~np.isin(later[:, 0], list(LINE))
    err = np.array(error)
    if not np.isfinite(err).all():
        raise ValueError("Non-finite disc projection")
    return {
        "status": "complete",
        "reached": len(err),
        "plateRmsPx": rms(err),
        "plateEndPx": norm(err[-1]),
        "clearRmsPx": rms(err[clean]),
        "worstPx": norm(err, axis=1).max(),
    }


def compare(number, settings, trial, inv):
    early, late = plate_frames(number)
    clean = ~np.isin(late[:, 0], list(LINE))
    info = {
        "pass": number,
        "start": int(early[0, 0]),
        "cut": int(early[-1, 0]),
        "end": int(late[-1, 0]),
        "early": len(early),
        "late": len(late),
        "clear": int(clean.sum()),
    }
    t = seconds(early[:, 0], early[0, 0])
    u = seconds(late[:, 0], early[0, 0])
    for degree, name in [(1, "line"), (2, "quadratic")]:
        screen = [
            Polynomial.fit(t[-6:], values, degree)(u) for values in early[-6:, 1:3].T
        ]
        yield {
            **info,
            "model": name,
            "fit": name,
            **grade(np.column_stack(screen), late, inv),
        }
    p, s, *_ = camera()
    seed = opening_guess(p, early[[0, 5], 1:3])
    speed = norm(seed[1] - seed[0]) / t[5]
    spin = settings["spin"]
    for mask, fit, style in product(["first", "none"], ["disc120", "TDisc"], STYLES):
        marks = launch_images(early, mask == "first")
        test = {**info, "mask": mask, "fit": fit, "type": style, "spin": spin}
        try:
            result = fit_observed_flight(
                settings,
                trial(fit),
                marks,
                t,
                p,
                s,
                style,
                spin,
                method="partial",
                field=(54, 20),
                observed_speed=speed,
            )
        except LandingDuringFit:
            yield {**test, "status": "probe landing"}
            continue
        except ValueError as err:
            if str(err) != "No airborne starting guess":
                raise
            yield {**test, "status": "early landing"}
            continue
        params = dict(zip(PARAMETERS, result.x, strict=True))
        params["speed"] = params.pop("power")
        test.update(
            **params,
            converged=result.success,
            atBound=bool(result.active_mask.any()),
            evaluations=result.nfev,
            lostProbeSeeds=" ".join(map(str, result.probe_landings)),
            fitRms=norm(result.fun) / np.sqrt(len(marks) + int(mask == "first")),
        )
        if not result.success:
            yield {**test, "status": "fit failed"}
            continue
        for model in ["disc120", "TDisc", "disc240"]:
            flight = (
                trial("disc120")(style, spin, result.x, u, True)
                if model == "disc240"
                else trial(model)(style, spin, result.x, u)
            )
            pos = np.asarray(flight["path"])
            touchdown = flight.get("ground", np.inf)
            if np.isfinite(touchdown) != (len(pos) < len(u)):
                raise ValueError("Inconsistent airborne window and ground time")
            projected = p(pos * [1, 1, -1]) if len(pos) else []
            yield {
                **test,
                "model": model,
                **grade(projected, late, inv),
                "ground": touchdown if np.isfinite(touchdown) else None,
            }


def forecast_pass(number):
    inv = {n: np.linalg.inv(h) for n, h in transforms().items()}
    with candidates(airspeed=True) as (settings, trial):
        rows = list(compare(number, settings, trial, inv))
    print("Pass", number, len(rows), "forecasts", flush=True)
    return rows


def evaluate():
    with ProcessPoolExecutor(max_workers=3) as pool:
        rows = [
            r for group in pool.map(forecast_pass, [4, 2, 6, 3, 5, 1]) for r in group
        ]
    rows.sort(key=lambda r: r["pass"])
    with REPORT.open("w", newline="") as f:
        out = csv.DictWriter(
            f,
            fieldnames=list(dict.fromkeys(k for r in rows for k in r)),
            lineterminator="\n",
        )
        out.writeheader()
        out.writerows(rows)


if __name__ == "__main__":
    if len(sys.argv) > 1:
        review(sys.argv[1])
    evaluate()
