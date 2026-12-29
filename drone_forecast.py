"""Forecast the second half of USO passes from early disc-shadow pairs."""

import csv
from itertools import product

import numpy as np
from numpy.linalg import norm
from numpy.polynomial import Polynomial

from arc_fit import fit_observed_flight
from drone_pass import (
    CLIP,
    FIELD,
    HZ,
    OFFSET,
    ROOT,
    camera,
    measurements,
    paired_frames,
    save,
    seconds,
    sightings,
    status,
    transforms,
    warp,
)
from pass_forecast import PARAMETERS, rms
from pass_refit import candidates
from shadow_pass import pass_pixels, sites

SETUPS = {
    "main": ("penalty", 1.6, "all"),
    "low": ("penalty", 1.4, "all"),
    "high": ("penalty", 1.8, "all"),
    "pitch": ("pitch", 1.6, "all"),
    "left": ("penalty", 1.6, "left"),
    "right": ("penalty", 1.6, "right"),
}
SPINS = {"halfSpin": 0.5, "lowSpin": 0.0}
CLOCK = {"earlier": OFFSET + 1, "later": OFFSET - 1}
STYLES = ["forehand", "backhand", "push"]


def observed(number, setting):
    early, late = paired_frames(number, CLOCK.get(setting, OFFSET))
    return early, late, camera(*SETUPS.get(setting, SETUPS["main"]))[:2]


def enough(early, late):
    return len(early) >= CLIP["minEarly"] and len(late) >= CLIP["minLater"]


def check_field():
    hs = transforms()
    feet = measurements(hs, "feet")[1::2]
    players = measurements(hs, "heads")
    for label, config in SETUPS.items():
        p, s, c, v = camera(*config)
        field = np.array(FIELD[config[0]])
        miss = norm(p(np.c_[field[:, :2], np.zeros(len(field))]) - field[:, 2:], axis=1)
        h = sites(p, s, players)[:, 2]
        estimates = sites(p, s, feet)
        gaps = norm(p(estimates[:, :3] * [1, 1, 0]) - feet[:, 5:7], axis=1)
        for row, point, gap in zip(feet, estimates, gaps, strict=True):
            yield [
                label,
                *c,
                *s,
                *v,
                np.median(h),
                rms(miss[:, None]),
                int(row[0]),
                row[1],
                point[2],
                point[3],
                gap,
            ]


def field_reports(numbers):
    save(
        ROOT / "reports/drone-field.csv",
        [
            "layout",
            "camX",
            "camY",
            "camZ",
            "sunX",
            "sunY",
            "rayX",
            "rayY",
            "medianHead",
            "turfRmsPx",
            "frame",
            "u",
            "head",
            "rayErrorPx",
            "footErrorPx",
        ],
        check_field(),
    )
    review = []
    positions = []
    for number in numbers:
        for row in sightings(number):
            review.append([number, int(row[1]), status(row)])
        for setting in SETUPS:
            early, late, (p, s) = observed(number, setting)
            for part, pairs in [("early", early), ("late", late)]:
                if len(pairs):
                    for mark, point in zip(pairs, sites(p, s, pairs), strict=True):
                        positions.append([number, setting, int(mark[0]), part, *point])
    save(ROOT / "reports/drone-coverage.csv", ["pass", "frame", "status"], review)
    save(
        ROOT / "reports/drone-sites.csv",
        ["pass", "layout", "frame", "part", "x", "y", "height", "rayErrorPx"],
        positions,
    )


def motion(marks, xyh):
    # Same six measured pairs for the incoming velocity across all passes.
    take = marks[-6:, 0]
    t = seconds(take, take[-1])
    models = [Polynomial.fit(t, v, 1) for v in xyh[-6:, :3].T]
    return np.array([f(0) for f in models]), np.array([f.deriv()(0) for f in models])


def estimate(run, settings, style, spin, early, p, s):
    t = seconds(early[:, 0], early[0, 0])
    seed = sites(p, s, early[[0, 5]])[:, :3]
    speed = norm(seed[1] - seed[0]) / t[5]
    return fit_observed_flight(
        settings, run, early, t, p, s, style, spin, field=(54, 20), observed_speed=speed
    )


def grade(pos, late, xyz, p, s, unwarp):
    if len(pos) > len(late) or not np.isfinite(pos).all():
        raise ValueError("Invalid flight samples")
    if len(pos) < len(late):
        return {"status": "landed", "reached": len(pos)}
    pixels = pass_pixels(p, s, pos)
    screen = []
    for measured, predicted in zip(late, pixels, strict=True):
        inv = unwarp[int(measured[0])]
        screen.append(warp(predicted, inv) - warp(measured[1:5], inv))
    plate, shadow = np.asarray(screen).transpose(1, 0, 2)
    error = pos - xyz[:, :3]
    return {
        "status": "complete",
        "reached": len(pos),
        "plateRmsPx": rms(plate),
        "plateEndPx": norm(plate[-1]),
        "shadowRmsPx": rms(shadow),
        "spaceRms": rms(error),
        "endGap": norm(error[-1]),
        "endHeight": error[-1, 2],
    }


def compare(number, setting, settings, trial, unwarp):
    early, late, (p, s) = observed(number, setting)
    info = {"pass": number, "setting": setting, "early": len(early), "late": len(late)}
    if not enough(early, late):
        yield {**info, "status": "insufficient pairs"}
        return
    info.update(start=int(early[0, 0]), cut=int(early[-1, 0]), end=int(late[-1, 0]))
    observed_early = sites(p, s, early)
    observed_late = sites(p, s, late)
    t = seconds(late[:, 0], early[0, 0])
    nominal = (late[:, 0] - early[0, 0]) / HZ
    compare_time = setting == "main" and not np.array_equal(t, nominal)
    start, v = motion(early, observed_early)
    predicted = start + np.outer(seconds(late[:, 0], early[-1, 0]), v)
    # A straight continuation is a diagnostic of camera motion only.
    yield {
        **info,
        "fit": "line",
        "model": "line",
        "speed": norm(v),
        **grade(predicted, late, observed_late, p, s, unwarp),
    }
    if compare_time:
        line = start + np.outer((late[:, 0] - early[-1, 0]) / HZ, v)
        yield {
            **info,
            "setting": "presentation",
            "fit": "line",
            "model": "line",
            "speed": norm(v),
            **grade(line, late, observed_late, p, s, unwarp),
        }
    spin = SPINS.get(setting, settings["spin"])
    for fit, style in product(
        ["disc120", "TDisc"] if setting == "main" else ["disc120"], STYLES
    ):
        run = trial(fit)
        test = {**info, "fit": fit, "type": style, "spin": spin}
        try:
            outcome = estimate(run, settings, style, spin, early, p, s)
        except ValueError as err:
            if str(err) != "No airborne starting guess":
                raise
            yield {**test, "status": "early landing"}
            continue
        params = dict(zip(PARAMETERS, outcome.x, strict=True))
        params["speed"] = params.pop("power")
        test.update(
            **params,
            converged=outcome.success,
            atBound=bool(outcome.active_mask.any()),
            evaluations=outcome.nfev,
            fitRms=rms(outcome.fun.reshape(-1, 4)),
        )
        if not outcome.success:
            yield {**test, "status": "fit failed"}
            continue
        clocks = [(setting, t)]
        if compare_time:
            clocks.append(("presentation", nominal))
        for model, (label, times) in product(["disc120", "TDisc", "disc240"], clocks):
            if model == "disc240":
                result = trial("disc120")(style, spin, outcome.x, times, True)
            else:
                result = trial(model)(style, spin, outcome.x, times)
            pos = np.array(result["path"])
            touchdown = result.get("ground", np.inf)
            if np.isfinite(touchdown) != (len(pos) < len(times)):
                raise ValueError("Inconsistent airborne window and ground time")
            row = grade(pos, late, observed_late, p, s, unwarp)
            yield {
                **test,
                "setting": label,
                "model": model,
                "ground": touchdown if np.isfinite(touchdown) else None,
                **row,
            }


def forecasts(numbers):
    unwarp = {frame: np.linalg.inv(h) for frame, h in transforms().items()}
    with candidates(airspeed=True) as (settings, trial):
        for number in numbers:
            for setting in [*SETUPS, *SPINS, *CLOCK]:
                if setting in CLOCK:
                    primary = paired_frames(number)
                    shifted = paired_frames(number, CLOCK[setting])
                    if all(
                        np.array_equal(a, b)
                        for a, b in zip(primary, shifted, strict=True)
                    ):
                        continue
                cases = list(compare(number, setting, settings, trial, unwarp))
                print(number, setting, len(cases), cases[0]["status"], flush=True)
                yield from cases


def main(numbers):
    field_reports(numbers)
    results = list(forecasts(numbers))
    with (ROOT / "reports/drone-forecasts.csv").open("w", newline="") as f:
        columns = list(dict.fromkeys(k for row in results for k in row))
        out = csv.DictWriter(f, fieldnames=columns, lineterminator="\n")
        out.writeheader()
        out.writerows(results)


if __name__ == "__main__":
    main(range(1, 7))
