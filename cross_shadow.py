"""Test the cross-field flight on the ten visible shadows outside its fit."""

import argparse
import json
from functools import partial
from pathlib import Path

import numpy as np
from numpy.linalg import norm

from camera_flight import camera
from cross_field import PASS, RELEASE, RIGHT, LEFT, ROOT, TICK, evidence
from pass_refit import candidates
from pass_sightlines import bearings
from shadow_pass import sightings, sunlight
from sun_flight import save
from sun_orders import ultra

LIGHT = json.loads((ROOT / "examples/cross-shadows.json").read_text())
SAMPLE = ROOT / "examples/cross-shade.csv"


def read_shadows(folder):
    spec = PASS["right"]
    windows = LIGHT["shadowWindows"]
    marks = sightings(folder / (spec["file"] + ".mp4"), spec["sha256"],
                      range(windows[0][0], windows[-1][0] + 1), [], windows, LIGHT["bounds"])
    rows = [[n, *shade] for n, _, shade in marks if shade]
    np.savetxt(SAMPLE, rows, header="frame,u,v,area", comments="", delimiter=",",
               fmt=["%d", "%.1f", "%.1f", "%d"])


def angles():
    q = np.loadtxt(SAMPLE, delimiter=",", skiprows=1)
    right = q[:, 0].astype(int)
    if (not np.isfinite(q).all() or not np.array_equal(right, np.r_[658:665, 681, 704, 706]) or
            np.any(q[:, 3] < 10)):
        raise ValueError("Check the shadow on the cross-field throw")
    c, d = bearings(q[:, 1:3], False, RIGHT)
    if (d[:, 2] >= 0).any():
        raise ValueError("Shadow above the horizon")
    ground = c - d * c[2] / d[:, 2, None]
    return right, ground


def displacements(right):
    view = evidence()
    tick = 2 * (right - RELEASE)
    indices = np.searchsorted(view.paired, tick)
    if not np.array_equal(view.paired[indices], tick):
        raise ValueError("Missing paired disc sighting")
    yield "cameras", "depth", False, view.site[indices]
    for model in ["disc120", "TDisc"]:
        trials = json.loads((ROOT / f"reports/cross-{model}-orders.json").read_text())
        with candidates() as (_, run):
            motor = run(model) if model == "disc120" else partial(ultra, run(model))
            for plan in trials:
                if plan["choice"] is None:
                    continue
                best = plan["attempts"][plan["choice"]]
                outcome = motor(best["style"], best["spin"], best["shot"], tick * TICK)
                path = np.full((len(tick), 3), np.nan)
                end = outcome.get("ground")
                n = len(tick) if end is None else int(np.sum(tick * TICK < end))
                if n:
                    path[:n] = outcome["path"][:n]
                yield model, plan["method"], plan["early"], path


def check():
    marks = np.array(LIGHT["left"])
    project, _ = camera(LEFT)
    right, ground = angles()
    cases = list(displacements(right))
    for panel in ["both", *np.unique(marks[:, 0]).astype(int)]:
        sample = marks if panel == "both" else marks[marks[:, 0] == panel]
        sun = sunlight(project, sample)
        up = np.r_[-sun, 1]
        up /= norm(up)
        for model, method, early, path in cases:
            delta = path - ground
            # An order behind the shadow cannot use a point under the turf.
            distance = np.maximum(delta @ up, 0)
            gap = norm(delta - distance[:, None] * up, axis=1)
            for frame, miss, depth in zip(right, gap, distance, strict=True):
                yield dict(frame=frame, group=panel, sunX=sun[0], sunY=sun[1],
                           model=model, method=method, early=early,
                           shade=miss if np.isfinite(miss) else None,
                           behind=depth == 0 if np.isfinite(depth) else None)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--video", type=Path)
    parser.add_argument("--read-only", action="store_true")
    args = parser.parse_args()
    if args.video:
        read_shadows(args.video)
    if not args.read_only:
        save("cross-shade", check())
