"""Keep disc-only sightings when a UFA shadow is missing or obscured."""

import json
import sys

import cv2
import numpy as np
from numpy.linalg import norm

from airborne_slices import pass_timing
from arc_fit import RATE
from camera_flight import FILM, ROOT, field_calibration
from return_flight import observations
from shadow_pass import MARKS, sightings

OPENING = ROOT / "examples/clip5-unpaired.csv"
WINDUP = ROOT / "examples/o10-windup.csv"


def check_source(video):
    images = sightings(
        video, MARKS["sha256"], range(265, 325), FILM["disc"], MARKS["shadowWindows"]
    )
    extra = [[n, *plate] for n, plate, shadow in images if plate and (not shadow or n == 272)]
    np.testing.assert_array_equal(extra, np.loadtxt(OPENING, delimiter=",", skiprows=1))
    # O10's disc is on or near the hand. The shadows cross a player.
    plates = [[404, 1378, 467], [406, 1373, 462], [408, 1370, 458], [409, 1364, 454],
              [410, 1361, 451], [411, 1353, 447], [412, 1345, 443], [415, 1326, 437]]
    shadows = [[408, 1463, 503], [409, 1473, 505], [410, 1483, 508], [411, 1491, 511],
               [412, 1497, 515], [413, 1502, 518], [415, 1507, 522]]
    early = sightings(video, MARKS["sha256"], range(404, 416), plates, shadows)
    held = [[n, *plate] for n, plate, _ in early if plate and n < 412]
    np.testing.assert_array_equal(held, np.loadtxt(WINDUP, delimiter=",", skiprows=1))


def unpaired(sequence):
    if sequence == (5, 1):
        return np.loadtxt(OPENING, delimiter=",", skiprows=1)[:, :3]
    marks = observations(sequence)
    return marks[~np.isfinite(marks[:, 3]), :3]


def bearings(sights, radial=False, film=FILM):
    _, k, d, (r,), (t,) = field_calibration(film, radial)
    rotation = cv2.Rodrigues(r)[0]
    axes = cv2.undistortPoints(np.ascontiguousarray(sights, dtype=float), k, d)
    # The calibration has +Z down. The UFA measurements use positive height.
    centre = (-rotation.T @ t.ravel()) * [1, 1, -1]
    world = np.column_stack((axes.reshape(-1, 2), np.ones(len(axes)))) @ rotation
    directions = world * [1, 1, -1] / norm(world, axis=1, keepdims=True)
    return centre, directions


def sightlines(check):
    sequence = check["clip"], check["pass"]
    frames, u, v = unpaired(sequence).T
    first = pass_timing(sequence)[0]["release"][1]
    times = (frames - first) * RATE
    paired = set(p["video"] for p in check["pairs"])
    if min(times) < 0 or np.any(np.diff(times) <= 0) or paired.intersection(frames):
        raise ValueError("Wrong sighting clock")
    centre, directions = bearings(np.column_stack((u, v)))
    return times, centre, directions


def camera_rays(check):
    times, centre, directions = sightlines(check)
    frames = unpaired((check["clip"], check["pass"]))[:, 0]
    return dict(
        clip=check["clip"], number=check["pass"],
        origin=centre[[0, 2, 1]].tolist(),
        rays=[dict(video=int(n), t=t, direction=d[[0, 2, 1]].tolist())
              for n, t, d in zip(frames, times, directions, strict=True)],
    )


def windup_rays(radial):
    frames, u, v, _ = np.loadtxt(WINDUP, delimiter=",", skiprows=1).T
    first = pass_timing((5, 2))[0]["release"][1]
    centre, directions = bearings(np.column_stack((u, v)), radial)
    return dict(
        clip=5, number=2, lens="radial" if radial else "standard",
        origin=centre[[0, 2, 1]].tolist(),
        rays=[dict(video=int(n), t=(n - first) * RATE, direction=d[[0, 2, 1]].tolist())
              for n, d in zip(frames, directions, strict=True)],
    )


if __name__ == "__main__":
    if len(sys.argv) > 1:
        check_source(sys.argv[1])
    checks = json.loads((ROOT / "examples/airborne-checks.json").read_text())
    (ROOT / "examples/windup-rays.json").write_text(
        json.dumps([windup_rays(r) for r in [False, True]], indent=2, allow_nan=False) + "\n",
        encoding="utf8", newline="\n",
    )
    (ROOT / "examples/pass-sightlines.json").write_text(
        json.dumps([camera_rays(c) for c in checks], indent=2, allow_nan=False) + "\n",
        encoding="utf8", newline="\n",
    )
