"""Test O9's approach and shoe clearance on O12's high pass near the sideline."""

import csv
import json
from itertools import product

import numpy as np
from numpy.linalg import norm
from scipy.interpolate import make_interp_spline
from scipy.spatial.distance import cdist

from chase_camera import RIGHT
from opening_sights import WINDOWS
from pass_sightlines import bearings
from return_flight import views
from sun_flight import RATE, ROOT, lit_positions, save
from track_clock import runners

SIGHTS = json.loads((ROOT / "examples/sky-sights.json").read_text())
RELEASE = WINDOWS[2, 4]["trial"]


def sightings(part, lens, light):
    marks = np.array(SIGHTS[part], dtype=float)
    if (part not in ("head", "shoe") or not np.isfinite(marks).all() or marks.shape[1] != 5
            or np.any(np.diff(marks[:, 0]) < (1 if part == "head" else 0))):
        raise ValueError("Incomplete view of O9")

    def depth(points):
        return lit_positions(2, RELEASE, RELEASE, RELEASE, points, lens, light)

    pair = depth(marks)
    # Vary the identified image landmark and the more diffuse shadow
    # separately. Corners bracket the reading choices, not lens uncertainty.
    deltas = np.array(list(product([0], [-2, 2], [-2, 2], [-4, 4], [-4, 4])))
    corners = np.stack([depth(marks + delta).midpoint for delta in deltas])
    return pair, corners


def position_samples(part, lens, light):
    pair, corners = sightings(part, lens, light)
    roster = runners(2)[:, SIGHTS["id"] - 1, :2]
    reference = make_interp_spline(RIGHT["offset"] + 3 * np.arange(len(roster)), roster, k=1)
    for i, n in enumerate(pair.points):
        site = pair.midpoint[i]
        offset = corners[:, i] - site
        tag = reference(n)
        yield dict(part=part, video=n, t=(n - RELEASE) * RATE, lens=lens, sun=light,
                   x=site[0], y=site[1], height=site[2], skew=pair.separation[i],
                   imageShift=norm(pair.image[i] - site),
                   cornerShift=max(norm(offset, axis=1)),
                   low=min(corners[:, i, 2]), high=max(corners[:, i, 2]),
                   trackX=tag[0], trackY=tag[1], tagGap=norm(site[:2] - tag),
                   nearestTag=min(norm(corners[:, i, :2] - tag, axis=1)))


def observations():
    for lens, light in views(2):
        for part in ("head", "shoe"):
            yield from position_samples(part, lens, light)


def during_jump():
    """Crown travel while both shoes are off the grass, before the shadows merge."""
    for lens, light in views(2):
        pair, limits = sightings("head", lens, light)
        start, end = (list(pair.points).index(n) for n in (436, 440))
        delta = pair.midpoint[end] - pair.midpoint[start]
        travel = cdist(limits[:, start, :2], limits[:, end, :2])
        yield dict(lens=lens, sun=light, first=436, last=440, duration=4 * RATE,
                   travel=norm(delta[:2]), low=travel.min(), high=travel.max())


def pose_rays():
    """Hold the independent shirt and limb readings out of the orders."""
    with (ROOT / "reports/sky-poses.csv").open() as source:
        poses = list(csv.DictReader(source))
    if not poses or any((int(r["clip"]), int(r["pass"]), int(r["id"])) != (2, 4, 9)
                        for r in poses):
        raise ValueError("Expected the O9 sideline crops")
    points = np.array([[float(row[c]) for c in ("u", "v")] for row in poses])
    for lens in ("fixed", "radial"):
        camera, directions = bearings(points, lens == "radial")
        for row, d in zip(poses, directions, strict=True):
            yield dict(video=int(row["video"]), part=row["part"], model=row["model"],
                       offset=int(row["offset"]), lens=lens, x=camera[0], y=camera[1],
                       height=camera[2], dx=d[0], dy=d[1], dh=d[2])


if __name__ == "__main__":
    save("sky-camera", observations())
    save("sky-lines", pose_rays())
    save("sky-travel", during_jump())
