"""Compare O9's movement with the separately observed hips, wrists, shoes and crown."""

import csv
from itertools import groupby, product

import numpy as np
from numpy.linalg import norm
from scipy.interpolate import make_interp_spline
from scipy.optimize import linear_sum_assignment
from scipy.spatial.distance import cdist

from chase_camera import RIGHT
from sky_camera import ROOT, RATE, RELEASE
from sun_flight import save
from team_sightlines import hip_miss, read
from track_clock import runners

PAIR = ["body7", "soccer"]
PARTS = {"Center of Hips": "hips", "Head": "head", "Left Ankle": "ankleL", "Right Ankle": "ankleR",
         "Left Wrist": "handL", "Right Wrist": "handR"}


def on_track():
    """Distance to the published O9 tag allowing any pelvis height."""
    poses = read("sky")
    poses = poses[poses["part"] == "Center of Hips"]
    if len(poses) != len(np.unique(poses["video"])) * 6:
        raise ValueError("Missing view of O9's hips")
    tags = runners(2)[:, 8, :2]
    roster = make_interp_spline(RIGHT["offset"] + 3 * np.arange(len(tags)), tags, k=1)
    sights = np.c_[poses["u"], poses["v"]]
    for delay, lens in product([-1, 0, 1], ["fixed", "radial", "field"]):
        points = roster(poses["video"] + delay)
        miss = np.abs(hip_miss(sights, points, lens))
        for n in np.unique(poses["video"]):
            values = miss[n == poses["video"]]
            yield dict(video=n, delay=delay, lens=lens, low=min(values), high=max(values))


def data(name):
    with (ROOT / "reports" / f"sky-{name}.csv").open() as f:
        return list(csv.DictReader(f))


def points(rows, keys):
    return np.array([[float(r[k]) for k in keys] for r in rows])


def compare(clock, lines, sights):
    ticks = np.array([int(p["tick"]) for p in clock])
    if not np.array_equal(ticks, np.arange(len(clock))):
        raise ValueError("Missing jump steps")
    timeline = points(clock, ["t"])[:, 0]
    rate = int(clock[0]["hz"])
    if not np.allclose(timeline, ticks / rate, atol=1e-10, rtol=0):
        raise ValueError("Inconsistent O9 movement clock")
    players = {p: make_interp_spline(timeline, points(clock, [p + c for c in ("X", "Y", "Height")]), k=1)
               for p in [*PARTS.values(), "crown", "shoeL", "shoeR"]}
    for n, exposure in lines.items():
        t = (n - RELEASE) * RATE
        if t < 0 or t > timeline[-1]:
            continue
        joint = {p: interpolate(t) for p, interpolate in players.items()}
        result = dict(video=n, t=t)
        for part, label in PARTS.items():
            c, d = exposure[part]
            miss = norm(np.cross(joint[label] - c, d), axis=1)
            result[label + "Min"], result[label + "Max"] = min(miss), max(miss)
        fixed = sights.get(n, [])
        heads = [row for row in fixed if row["part"] == "head"]
        boots = [row for row in fixed if row["part"] == "shoe"]
        if heads:
            site, = points(heads, ["x", "y", "height"])
            result.update(crown=norm(joint["crown"] - site),
                          crownHeight=joint["crown"][2] - site[2],
                          crownHorizontal=norm(joint["crown"][:2] - site[:2]))
        if boots:
            actual = points(boots, ["x", "y", "height"])
            model = np.stack([joint["shoeL"], joint["shoeR"]])
            # Screen order alone cannot label the left or right boot.
            a, b = linear_sum_assignment(cdist(actual, model))
            result.update(shoes=len(boots), shoeGap=max(norm(actual[a] - model[b], axis=1)),
                          shoeHeight=max(abs(actual[a, 2] - model[b, 2])))
        yield result


def pose_lines():
    shots = {}
    for row in data("lines"):
        if row["part"] in PARTS:
            parts = shots.setdefault(int(row["video"]), {})
            parts.setdefault(row["part"], []).append(row)
    for n, shot in sorted(shots.items()):
        result = {}
        for part in PARTS:
            rows = shot[part]
            keys = {(r["lens"], r["model"], int(r["offset"])) for r in rows}
            if len(rows) != 12 or keys != set(product(["fixed", "radial"], PAIR, [-2, 0, 2])):
                raise ValueError(f"Missing view of {part} at {n}")
            c, d = points(rows, ["x", "y", "height"]), points(rows, ["dx", "dy", "dh"])
            np.testing.assert_allclose(norm(d, axis=1), 1, atol=1e-10)
            result[part] = (c, d)
        yield n, result


def study():
    shots = dict(pose_lines())
    sights = {}
    for row in data("camera"):
        if row["lens"] == "fixed" and row["sun"] == "both":
            sights.setdefault(int(row["video"]), []).append(row)
    keys = ["route", "jumpAt", "hz"]
    for run, frames in groupby(data("motion"), lambda r: tuple(r[k] for k in keys)):
        for score in compare(list(frames), shots, sights):
            yield {**dict(zip(keys, run, strict=True)), **score}


if __name__ == "__main__":
    save("sky-track", on_track())
    save("sky-check", study())
