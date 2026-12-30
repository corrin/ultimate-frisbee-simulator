"""Test the D3–O5 spacing conflict with paired UFA views at midfield."""

import csv
from functools import lru_cache
from itertools import product

import numpy as np
from numpy.linalg import norm
from scipy.interpolate import make_interp_spline

from cross_field import RIGS, ROOT, crossing
from midfield_views import MIDFIELD, RIGHT, left_view
from pass_sightlines import bearings
from sun_flight import save
from track_clock import runners

PLAYERS = MIDFIELD["players"]
HEADS = np.array(MIDFIELD["heads"])
VIDEO = HEADS[:, 0]


@lru_cache
def keypoints():
    with (ROOT / "reports/midfield-poses.csv").open() as f:
        rows = list(csv.DictReader(f))
    result = {(r["side"], int(r["video"]), int(r["id"]), r["model"], int(r["offset"]), r["part"]):
              (float(r["u"]), float(r["v"])) for r in rows}
    if len(rows) != len(result):
        raise ValueError("Duplicate view of D3 or O5")
    return result


@lru_cache
def opening():
    with (ROOT / "reports/opening-poses.csv").open() as stream:
        rows = [p for p in csv.DictReader(stream) if p["name"] == "midfield"]
    return {(int(p["hz"]), int(p["video"]), int(p["id"]), p["part"]):
            np.array([float(p[c]) for c in ("x", "y", "height")]) for p in rows}


def heads_and_hips(rig, model, offset=0, delay=0):
    spots = keypoints()
    parts = ["Head", "Center of Hips"]
    views = []
    for side, frames in [("left", left_view(VIDEO) + delay), ("right", VIDEO)]:
        views.append(np.array([spots[side, n, player, model, offset, name]
                               for n in frames for name in parts for player in PLAYERS]))
    result = crossing(*views, rig).reshape(len(VIDEO), 2, 2, 3)
    return result[:, 0], result[:, 1]


def marks():
    roster = runners(MIDFIELD["clip"])[:, np.array(PLAYERS) - 1, :2]
    clock = RIGHT["offset"] + 3 * np.arange(len(roster))
    paths = make_interp_spline(clock, roster, k=1)(VIDEO)
    return norm(paths[:, 0] - paths[:, 1], axis=1)


def gap(positions):
    return norm(positions[:, 0, :2] - positions[:, 1, :2], axis=1)


def measured_heads(rig):
    left, right = HEADS[:, 5:].reshape(-1, 2), HEADS[:, 1:5].reshape(-1, 2)
    return crossing(left, right, rig).reshape(len(VIDEO), 2, 3)


def check_spacing():
    track = marks()
    for rig in RIGS:
        sight = measured_heads(rig)
        for model, offset, delay in product(("body7", "soccer"), (0, -2, 2), range(-2, 3)):
            head, hips = heads_and_hips(rig, model, offset, delay)
            # The hand-marked heads identify the runners only at the nominal shutters.
            miss = norm(head - sight, axis=2) if not delay else [[None, None]] * len(VIDEO)
            for i, (n, h, d, distance, e) in enumerate(zip(
                    VIDEO, gap(head), gap(hips), track, miss, strict=True)):
                yield dict(right=n, left=left_view(n) + delay, rig=rig, model=model,
                           offset=offset, delay=delay, track=distance, hipGap=d, headGap=h,
                           height3=hips[i, 0, 2], height5=hips[i, 1, 2], head3=e[0], head5=e[1])


def camera_error():
    model = opening()
    for rig, calibrations in RIGS.items():
        sight = measured_heads(rig)
        rays = []
        for (field, radial), raw in zip(calibrations, (HEADS[:, 5:], HEADS[:, 1:5]), strict=True):
            c, d = bearings(raw.reshape(-1, 2), radial, field)
            rays.append((c, d.reshape(-1, 2, 3)))
        for i, n in enumerate(VIDEO):
            for hz in (120, 240):
                if (hz, n, PLAYERS[0], "head") not in model:
                    continue
                a, b = [model[hz, n, player, "hips"] for player in PLAYERS]
                for j, player in enumerate(PLAYERS):
                    head = model[hz, n, player, "head"]
                    left, right = [norm(np.cross(head - c, d[i, j])) for c, d in rays]
                    yield dict(hz=hz, rig=rig, right=n, id=player, leftRay=left, rightRay=right,
                               distance=norm(head - sight[i, j]), headGap=norm(sight[i, 0, :2] - sight[i, 1, :2]),
                               modelGap=norm(a[:2] - b[:2]))


if __name__ == "__main__":
    save("midfield-spacing", check_spacing())
    save("midfield-heads", camera_error())
