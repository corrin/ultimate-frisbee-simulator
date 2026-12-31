"""O2 to O9 across midfield, UFA Q2 clip 1. Two cameras see the same disc."""

import argparse
import json
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np
from numpy.linalg import norm

from arc_fit import RATE
from camera_flight import FILM, ROOT, field_calibration
from pass_sightlines import bearings
from shadow_pass import sightings
from sun_flight import save

PASS = json.loads((ROOT / "examples/cross-field.json").read_text())
CENTRE = json.loads((ROOT / "examples/midfield.json").read_text())
LEFT = CENTRE["left"]
RIGHT = dict(FILM, calibration={"feet": {}})
FAR = dict(RIGHT, field=RIGHT["field"] + PASS["far"])
RIGS = {
    "field": ((LEFT, False), (RIGHT, False)),
    "pylons": ((LEFT, False), (FAR, False)),
    "radial": ((LEFT, True), (FAR, True)),
    "feet": ((LEFT, False), (FILM, False)),
}
SIDES = ("left", "right")
# Align the clocks at the display change just after this throw.
SHIFT = PASS["boards"][0][1] - 2 * PASS["boards"][0][0]
RELEASE = PASS["releaseRight"]
TICK = RATE / 2


def strip(path, box, change):
    """Compare light changes at the two midfield boards, independently of the pass."""
    cap = cv2.VideoCapture(str(path))
    x, y, right, bottom = box
    levels = []
    try:
        cap.set(cv2.CAP_PROP_POS_FRAMES, change - 3)
        for n in range(change - 3, change + 4):
            ok, image = cap.read()
            if not ok:
                raise ValueError("Missing exposure of the boards")
            levels.append(image[y:bottom, x:right].mean(axis=(0, 1)))
    finally:
        cap.release()
    steps = norm(np.diff(levels, axis=0), axis=1)
    if steps.argmax() != 2 or steps[2] <= 5:
        raise ValueError("Wrong frame for the UFA board change")
    return levels


def transcribe(folder):
    panels = []
    for side in SIDES:
        spec = PASS[side]
        path = folder / (spec["file"] + ".mp4")
        boxes = spec["windows"]
        frames = range(boxes[0][0], boxes[-1][0] + 1)
        rows = []
        for n, plate, _ in sightings(path, spec["sha256"], frames, boxes, [], spec["bounds"]):
            if plate is None:
                raise ValueError(f"Ambiguous disc in {side} frame {n}")
            rows.append([n, *plate])
        np.savetxt(ROOT / f"examples/cross-{side}.csv", rows, delimiter=",",
                   header="frame,u,v,area", comments="", fmt=["%d", "%.1f", "%.1f", "%d"])
        for right, left in PASS["boards"]:
            n = left if side == "left" else right
            for k, (b, g, r) in enumerate(strip(path, spec["board"], n), n - 3):
                panels.append(dict(view=side, frame=k, change=n, blue=b, green=g, red=r))
    save("cross-panels", panels)


def recorded(side):
    q = np.loadtxt(ROOT / f"examples/cross-{side}.csv", delimiter=",", skiprows=1, ndmin=2)
    windows = PASS[side]["windows"]
    if (q.shape[1] != 4 or not np.isfinite(q).all() or (q[:, 3] < 3).any() or
            not np.array_equal(q[:, 0], np.arange(windows[0][0], windows[-1][0] + 1))):
        raise ValueError("Incomplete cross-field throw")
    return q


def crossing(left, right, rig):
    """Triangulate simultaneous sightings on the two UFA halves. Heights are positive."""
    return camera_pair(left, right, RIGS[rig])


def camera_pair(left, right, views_at_exposure):
    """Simultaneous plate or body landmarks in two registered UFA views."""
    if left.shape != right.shape or left.ndim != 2 or left.shape[1] != 2 or not len(left):
        raise ValueError("Unpaired views of midfield")
    views, marks = [], []
    for q, (field, radial) in zip([left, right], views_at_exposure, strict=True):
        _, k, d, (r,), (t,) = field_calibration(field, radial)
        views.append(np.column_stack((cv2.Rodrigues(r)[0], t)))
        ray = cv2.undistortPoints(np.ascontiguousarray(q, dtype=float), k, d)
        marks.append(ray[:, 0].T)
    points = cv2.triangulatePoints(*views, *marks)
    if (not np.isfinite(points).all() or np.any(np.isclose(points[3], 0)) or
            any(np.any(p[2] @ points / points[3] <= 0) for p in views)):
        raise ValueError("Unresolved midfield depth")
    return cv2.convertPointsFromHomogeneous(points.T).reshape(-1, 3) * [1, 1, -1]


@dataclass(frozen=True)
class Cross:
    # The tick is a left-camera interval counted from release.
    tick: np.ndarray
    left: np.ndarray
    right: np.ndarray
    source: np.ndarray
    direction: np.ndarray
    site: np.ndarray
    paired: np.ndarray
    skew: np.ndarray

    def lines(self, end, side=None):
        use = (self.tick <= end) & (self.tick >= 0)
        if side is not None:
            if side not in SIDES:
                raise ValueError("Unknown camera")
            use &= (self.left if side == "left" else self.right) >= 0
        return self.tick[use] * TICK, self.source[use], self.direction[use]

    def distance(self, ticks, path):
        """Evaluate both rays at a shared shutter and each extra sighting on its own."""
        ticks = np.asarray(ticks)
        path = np.asarray(path)
        expected = np.unique(self.tick[self.tick >= 0])
        if (not len(ticks) or not np.array_equal(ticks, expected[:len(ticks)]) or
                path.shape != (len(ticks), 3) or not np.isfinite(path).all()):
            raise ValueError("Missing simulated disc samples")
        use = (self.tick >= 0) & (self.tick <= ticks[-1])
        delta = path[np.searchsorted(ticks, self.tick[use])] - self.source[use]
        if np.any((delta * self.direction[use]).sum(axis=1) <= 0):
            raise ValueError("Unseen launch")
        gaps = norm(np.cross(delta, self.direction[use]), axis=1)
        rows = {t: dict(tick=int(t), t=t * TICK) for t in ticks}
        for t, left, right, g in zip(self.tick[use], self.left[use], self.right[use], gaps, strict=True):
            side = "left" if left >= 0 else "right"
            rows[t].update({side: g, side + "Frame": int(max(left, right))})
        for t, site, skew in zip(self.paired, self.site, self.skew, strict=True):
            if t in rows:
                error = path[np.searchsorted(ticks, t)] - site
                rows[t].update(space=norm(error), dx=error[0], dy=error[1], dh=error[2], skew=skew)
        return list(rows.values())


@lru_cache
def evidence(rig="field", shift=SHIFT):
    left, right = map(recorded, SIDES)
    lt = left[:, 0].astype(int) - shift - 2 * RELEASE
    rt = 2 * (right[:, 0].astype(int) - RELEASE)
    shared, i, j = np.intersect1d(lt, rt, return_indices=True)
    xyz = crossing(left[i, 1:3], right[j, 1:3], rig)
    sources, directions, miss = [], [], []
    for q, sel, (film, radial) in zip([left, right], [i, j], RIGS[rig], strict=True):
        c, d = bearings(q[:, 1:3], radial, film)
        sources.append(np.broadcast_to(c, d.shape))
        directions.append(d)
        miss.append(norm(np.cross(xyz - c, d[sel]), axis=1))
    if np.any(xyz[:, 2] <= 0):
        raise ValueError("Plate below the turf")
    nadir = np.full(len(right), -1)
    return Cross(np.r_[lt, rt], np.r_[left[:, 0], nadir].astype(int),
                 np.r_[np.full(len(left), -1), right[:, 0]].astype(int),
                 np.vstack(sources), np.vstack(directions), xyz, shared, miss[0] + miss[1])


def geometry_trials():
    reference = evidence()
    for name in RIGS:
        for shift in range(SHIFT - 2, SHIFT + 3):
            view = evidence(name, shift)
            for t, xyz, skew in zip(view.paired, view.site, view.skew, strict=True):
                match = np.flatnonzero(reference.paired == t)
                delta = norm(xyz - reference.site[match[0]]) if len(match) else None
                yield dict(rig=name, shift=shift, left=int(2 * RELEASE + t + shift),
                           right=int(RELEASE + t // 2), t=t * TICK, x=xyz[0], y=xyz[1],
                           height=xyz[2], skew=skew, change=delta)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--video", type=Path, help="Folder with the original UFA camera files")
    args = parser.parse_args()
    if args.video:
        transcribe(args.video)
    save("cross-geometry", geometry_trials())
