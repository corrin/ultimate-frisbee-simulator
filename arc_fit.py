"""Reconstruct the first airborne state in the clip 5 shadow sequence."""

import csv
import json
import subprocess
from contextlib import contextmanager
from itertools import product

import numpy as np
from scipy.optimize import least_squares

from camera_flight import FILM, PLAYERS, ROOT
from plate_contact import LandingDuringFit, airborne_probes
from shadow_pass import (
    FIT_THROUGH,
    geometry,
    observations,
    opening_guess,
    pass_pixels,
    sites,
)

RATE = FILM["rate"][1] / FILM["rate"][0]
FIRST = 268
READ_AT = 1.1 - (FIRST - 264) * RATE
TAG = 2.3 - (FIRST - 264) * RATE
# Windows end before the observations used to judge the free flights.
EARLY_PAIRS = {
    (5, 1): np.r_[268:272, 273:282, 285:295],
    (2, 4): np.r_[403:420],
    (5, 2): np.r_[413:418, 419:421],
    (5, 4): np.r_[575:580, 584:587],
}


@contextmanager
def shots(*, airspeed=False):
    with subprocess.Popen(
        ["node", "play/arc-state.js"],
        cwd=ROOT,
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        text=True,
    ) as motor:
        settings = json.loads(motor.stdout.readline())
        settings["airspeed"] = airspeed

        def fly(style, spin, shot, times, half=False, *, hand="R", normals=False):
            if (
                hand not in ("R", "L")
                or not np.isfinite(shot[4])
                or shot[4] < 0
                or (not airspeed and shot[4] > 1)
            ):
                raise ValueError("Invalid airborne speed or throw power")
            print(
                json.dumps(
                    {
                        "type": style,
                        "spin": spin,
                        "shot": list(shot),
                        "times": list(times),
                        "half": half,
                        "airspeed": airspeed,
                        "hand": hand,
                        "normals": normals,
                    },
                    allow_nan=False,
                ),
                file=motor.stdin,
                flush=True,
            )
            return json.loads(motor.stdout.readline())

        try:
            yield settings, fly
        finally:
            motor.stdin.close()
    if motor.returncode:
        raise RuntimeError("Clip 5 flight failed")


def fit_flight(
    settings, fly, early, project, sun, style, spin, method="paired", *, sequence=(5, 1)
):
    allowed = EARLY_PAIRS[sequence]
    if not np.array_equal(early[:, 0], allowed) or not np.isfinite(early[:, :5]).all():
        raise ValueError(f"Expected the {len(allowed)} early observations")
    times = (early[:, 0] - allowed[0]) * RATE
    return fit_observed_flight(
        settings,
        fly,
        early,
        times,
        project,
        sun,
        style,
        spin,
        method,
        field=(109.73, 48.77),
        opening=sequence == (5, 1),
    )


def fit_observed_flight(
    settings,
    fly,
    early,
    times,
    project,
    sun,
    style,
    spin,
    method="paired",
    *,
    field,
    opening=False,
    observed_speed=None,
):
    if (
        len(early) != len(times)
        or not len(times)
        or times[0] != 0
        or not np.all(np.diff(times) > 0)
    ):
        raise ValueError(
            "Expected consecutive sighting times from the first observation"
        )
    targets = sites(project, sun, early)[:, :3] if method == "field" else None
    partial = method == "partial"
    if partial:
        mask = np.isfinite(early[:, 1:5])
        if not (mask[:, :2].all() and np.array_equal(mask[:, 2], mask[:, 3])):
            raise ValueError("Expected plate centres and optional shadow pairs")

    def residual(shot):
        result = fly(style, spin, shot, times)
        # The integrator can accumulate a few ulps past the last requested
        # exposure. Its ground event and airborne sample count are decisive.
        if np.isfinite(result.get("ground", np.inf)):
            # A grounded disc cannot explain the remaining airborne sightings.
            dimensions = {"field": 3, "image": 2}.get(method, 4)
            return np.full(mask.sum() if partial else len(times) * dimensions, np.inf)
        pos = np.asarray(result["path"])
        if pos.shape != (len(times), 3) or not np.isfinite(pos).all():
            raise ValueError("Incomplete airborne observations without a landing")
        if method == "image":
            return (project(pos * [1, 1, -1]) - early[:, 1:3]).ravel()
        if method == "field":
            return (pos - targets).ravel()
        error = pass_pixels(project, sun, pos) - early[:, 1:5]
        return error[mask] if partial else error.ravel()

    if method not in ("paired", "field", "image", "preset", "partial"):
        raise ValueError("Unknown fit")
    count = 4 if method == "preset" else 5
    bounds = (
        [0, 0, 0, *settings["low"][:count]],
        [*field, np.inf, *settings["high"][:count]],
    )
    seed = [68, 32, 1, np.pi / 8]
    if not opening:
        if partial:
            start, end = opening_guess(project, early[[0, -1], 1:3])
        elif method == "paired":
            start, end = sites(project, sun, early[[0, -1]])[:, :3]
        else:
            raise ValueError("Returns require the disc and shadow")
        # Centre the heading interval on the pass so a cut back across
        # the negative x axis can turn either way through 180 degrees.
        dx, dy, _ = end - start
        heading = np.arctan2(dy, dx)
        seed = [*start, heading]
        for side in bounds:
            side[3] += heading
    trial = []
    probe_landings = []
    drives = [0.25, 0.55]
    if settings["airspeed"]:
        # The speed of a disc in flight can fall below the release preset.
        bounds[1][4] = np.inf
        drives = list(settings["speedSeeds"][style])
        if observed_speed is not None:
            drives.append(observed_speed)
    for drive in drives:
        guess = [*seed, drive, 0.1, 0, 0][: 3 + count]
        if observed_speed is not None and not np.all(np.isfinite(residual(guess))):
            continue
        try:
            visit = least_squares(
                residual, guess, bounds=bounds, max_nfev=100, workers=airborne_probes
            )
        except LandingDuringFit:
            probe_landings.append(drive)
            continue
        trial.append(visit)
    if not trial:
        if probe_landings:
            raise LandingDuringFit("Every airborne launch lost a flight probe")
        raise ValueError("No airborne starting guess")
    best = min(trial, key=lambda v: v.cost)
    best.probe_landings = probe_landings
    return best


def evaluate(settings, fly, marks, radial, group, style, spin, method):
    project, sun = geometry(radial, group)
    early = marks[:, 0] <= FIT_THROUGH
    fit = fit_flight(settings, fly, marks[early], project, sun, style, spin, method)
    # Each prediction starts from the same airborne fit. The viewer gets
    # a single state at frame 25, never the subsequent observation times.
    start = fly(style, spin, fit.x, [READ_AT])
    times = (marks[:, 0] - FIRST) * RATE
    result = fly(style, spin, fit.x, [*times, TAG])
    fine = fly(style, spin, fit.x, [*times, TAG], True)
    path = np.array(result["path"])
    xyz = path[: len(marks)]
    if len(xyz) < early.sum():
        raise ValueError("Landing before the last early exposure")
    visible = marks[: len(xyz)]
    fitted = early[: len(xyz)]
    pixels = pass_pixels(project, sun, xyz)
    residuals = sites(project, sun, visible)[:, :3] - xyz
    observed = np.linalg.norm(residuals, axis=1)
    image = np.linalg.norm(pixels[:, :2] - visible[:, 1:3], axis=1)
    shade = np.linalg.norm(pixels[:, 2:] - visible[:, 3:5], axis=1)
    late_ok = len(xyz) == len(marks)
    matched = min(len(path), len(fine["path"]))
    at_tag = len(path) == len(marks) + 1

    def rms(values):
        return np.sqrt(np.mean(values**2))

    record = {
        "lens": "radial" if radial else "fixed",
        "calibration": group or "both",
        "type": style,
        "spin": spin,
        "method": method,
        "success": fit.success,
        "atBound": bool(fit.active_mask.any()),
        "x": fit.x[0],
        "y": fit.x[1],
        "h": fit.x[2],
        "heading": fit.x[3],
        "power": fit.x[4],
        "angle": fit.x[5],
        "bank": fit.x[6],
        "nose": fit.x[7] if len(fit.x) > 7 else None,
        "speed": np.linalg.norm(result["opening"]["velocity"]),
        "omega": result["opening"]["omega"][2],
        "ground": result.get("ground"),
        "fineGround": fine.get("ground"),
        "earlyRMS": rms(observed[fitted]),
        "lateRMS": rms(observed[~early]) if late_ok else None,
        "lateP95": np.percentile(observed[~early], 95) if late_ok else None,
        "lateWorst": max(observed[~early]) if late_ok else None,
        "latePixelRMS": rms(image[~early]) if late_ok else None,
        "lateShadowRMS": rms(shade[~early]) if late_ok else None,
        "heightAtTag": path[-1, 2] if at_tag else None,
        "siteAtTag": np.linalg.norm(path[-1, :2] - PLAYERS[37, 10][:2])
        if at_tag
        else None,
        "stepMiss": np.linalg.norm(
            path[:matched] - np.array(fine["path"])[:matched], axis=1
        ).max()
        if matched
        else None,
    }
    return record, start["end"] if "ground" not in start and fit.success else None


def benchmark():
    marks = observations()
    results = []
    openings = {}
    with shots() as (settings, fly):
        for radial, group, style in product(
            [False, True], [0, 240, 264], ["forehand", "backhand"]
        ):
            for spin, method in [
                (settings["spin"], "paired"),
                (0.0, "paired"),
                (0.5, "paired"),
                (settings["spin"], "preset"),
                (settings["spin"], "field"),
                (settings["spin"], "image"),
            ]:
                if method == "image" and group:
                    continue
                row, opening = evaluate(
                    settings, fly, marks, radial, group, style, spin, method
                )
                results.append(row)
                if (
                    not radial
                    and not group
                    and method in ("paired", "image")
                    and spin == settings["spin"]
                ):
                    if not opening:
                        raise ValueError("Missing flight at player start")
                    key = style if method == "paired" else style + "Image"
                    openings[key] = opening
            print(radial, group, style, len(results), flush=True)
    with (ROOT / "reports/clip5-fits.csv").open("w", newline="") as f:
        out = csv.DictWriter(f, fieldnames=results[0], lineterminator="\n")
        out.writeheader()
        out.writerows(results)
    (ROOT / "examples/clip5-airborne.json").write_text(
        json.dumps(openings, allow_nan=False, indent=2) + "\n",
        encoding="utf8",
        newline="\n",
    )


if __name__ == "__main__":
    benchmark()
