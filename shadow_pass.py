"""Test the early arc of O6's pass against its shadow on the UFA field."""

import csv
import hashlib
import json
import sys
from collections import deque
from itertools import product
from pathlib import Path

import cv2
import numpy as np
from scipy.optimize import least_squares

from camera_flight import FILM, ROOT, camera

MARKS = json.loads((ROOT / "examples/clip5-sun.json").read_text())
PAIRS = ROOT / "examples/clip5-shadow.csv"
SAMPLES = np.r_[268:282, 285:325]
FIT_THROUGH = FILM["fitThrough"]


def centres(image, window, shadow, origin=(400, 350)):
    # A search window selects one connected region. A manual overlap check
    # also excludes the plate crossing a player's shadow at frame 272.
    threshold, min_area, dx, dy = (10, 10, 10, 5) if shadow else (28, 3, 5, 4)
    mask = cv2.threshold(image, threshold, 255, cv2.THRESH_BINARY)[1]
    _, _, stats, locations = cv2.connectedComponentsWithStats(mask)
    use = (stats[1:, cv2.CC_STAT_AREA] >= min_area) & (
        np.abs(locations[1:] + origin - window) < [dx, dy]
    ).all(axis=1)
    if use.sum() != 1:
        return None
    u, v = locations[1:][use][0] + origin
    return (
        round(float(u), 1),
        round(float(v), 1),
        int(stats[1:][use][0, cv2.CC_STAT_AREA]),
    )


def measure_pass(path, reception=False):
    if reception:
        pairs = np.array(MARKS["reception"])
        checks = pairs[:, 0]
        plate_boxes, shadow_boxes = pairs[:, :3], pairs[:, [0, 3, 4]]
    else:
        checks = range(265, 325)
        plate_boxes, shadow_boxes = FILM["disc"], MARKS["shadowWindows"]
    return np.array(
        [
            [n, *lit[:2], *dim[:2], lit[2], dim[2]]
            for n, lit, dim in sightings(
                path, MARKS["sha256"], checks, plate_boxes, shadow_boxes
            )
            if lit and dim
        ]
    )


def sightings(path, digest, checks, plate_boxes, shadow_boxes, bounds=(400, 350, 1760, 700)):
    left, top, right, bottom = bounds
    with Path(path).open("rb") as f:
        if hashlib.file_digest(f, "sha256").hexdigest() != digest:
            raise ValueError("Expected the matching original camera file")
    stream = cv2.VideoCapture(str(path))
    first = int(checks[0]) - 18
    stream.set(cv2.CAP_PROP_POS_FRAMES, first)
    recent = deque(maxlen=19)
    try:
        for n in range(first, int(checks[-1]) + 1):
            ok, img = stream.read()
            if not ok or img.shape[:2] != (1080, 1920):
                raise ValueError("Missing UFA camera frame")
            recent.append(cv2.cvtColor(img[top:bottom, left:right], cv2.COLOR_BGR2GRAY))
            if n not in checks:
                continue
            background = np.median(list(recent)[:-1:2], axis=0).astype(np.uint8)
            plate = cv2.subtract(recent[-1], background)
            shadow = cv2.subtract(background, recent[-1])
            measurements = []
            for points, pixels, dark in [
                (plate_boxes, plate, False),
                (shadow_boxes, shadow, True),
            ]:
                if not len(points) or not points[0][0] <= n <= points[-1][0]:
                    measurements.append(None)
                    continue
                times, u, v = np.asarray(points).T
                location = [np.interp(n, times, a) for a in (u, v)]
                measurements.append(centres(pixels, location, dark, (left, top)))
            yield n, *measurements
    finally:
        stream.release()


def raw_pairs():
    points = np.loadtxt(PAIRS, delimiter=",", skiprows=1)
    if not np.isfinite(points).all() or not np.array_equal(points[:, 0], SAMPLES):
        raise ValueError("Incomplete pass marks")
    return points


def observations():
    points = raw_pairs()
    return points[~np.isin(points[:, 0], MARKS["overlap"])]


def opening_guess(project, heads):
    # A plane at head height seeds the OpenCV fit. Height remains free.
    ground = np.float32([[50, 10], [50, 60], [110, 10], [110, 60]])
    top = np.column_stack((ground, np.full(4, -1.7)))
    h, _ = cv2.findHomography(project(top), ground)
    xy = cv2.perspectiveTransform(heads.reshape(-1, 1, 2).astype(float), h)
    return np.column_stack((xy.reshape(-1, 2), np.full(len(xy), 1.7)))


def pass_pixels(project, sun, xyh):
    # The field is z=0 with +z down. Sun is shadow displacement along
    # the two field axes per metre above the turf.
    turf = xyh[:, :2] + sun * xyh[:, 2:3]
    return np.column_stack(
        (
            project(xyh * [1, 1, -1]),
            project(np.column_stack((turf, np.zeros(len(turf))))),
        )
    )


def sunlight(project, players):
    # Each head and shadow pair shares the same sunlight direction.
    # The approximate foot positions are independent of the calculation.
    def error(w):
        pred = pass_pixels(project, w[:2], w[2:].reshape(-1, 3))
        return (pred - players[:, 1:5]).ravel()

    start = opening_guess(project, players[:, 1:3])
    fit = least_squares(error, np.r_[[1, 3], start.ravel()], loss="soft_l1")
    if not fit.success or (fit.x[4::3] <= 0).any():
        raise ValueError("Unresolved player shadows")
    return fit.x[:2]


def sites(project, sun, marks):
    # Frames are independent so changing the reception cannot move an
    # earlier disc observation or provide a missing contact point.
    def error(p, point):
        return pass_pixels(project, sun, p[None, :])[0] - point

    rows = []
    for row, initial in zip(marks, opening_guess(project, marks[:, 1:3]), strict=True):
        fit = least_squares(error, initial, args=(row[1:5],))
        if not fit.success or fit.x[2] <= 0:
            raise ValueError(f"Unresolved pair at {row[0]}")
        rows.append([*fit.x, np.linalg.norm(fit.fun)])
    return np.array(rows)


def geometry(radial=False, calibration=0):
    camera_view, _ = camera(FILM, radial)
    players = np.array(MARKS["players"], dtype=float)
    if calibration:
        players = players[players[:, 0] == calibration]
    return camera_view, sunlight(camera_view, players)


def compare():
    observations_xy = observations()
    checks = np.array(MARKS["checks"], dtype=float)
    paths = []
    controls = []
    for radial, calibration in product([False, True], [0, 240, 264]):
        project, sun = geometry(radial, calibration)
        setup = ["radial" if radial else "fixed", calibration or "both", *sun]
        projected = sites(project, sun, observations_xy)
        for frame, point in zip(observations_xy, projected, strict=True):
            paths.append([*setup, int(frame[0]), *point])
        test = sites(project, sun, checks)
        feet = project(test[:, :3] * [1, 1, 0])
        for row, point, foot in zip(checks, test, feet, strict=True):
            controls.append(
                [
                    *setup,
                    int(row[0]),
                    int(row[1]),
                    *point,
                    np.linalg.norm(foot - row[5:7]),
                ]
            )
    columns = ["lens", "players", "shadowX", "shadowY", "frame"]
    result = ["x", "y", "height", "reprojection"]
    for name, header, data in [
        ("clip5-arc", columns + result, paths),
        ("clip5-shadows", columns + ["u"] + result + ["footMiss"], controls),
    ]:
        with (ROOT / "reports" / f"{name}.csv").open("w", newline="") as f:
            out = csv.writer(f, lineterminator="\n")
            out.writerow(header)
            out.writerows(data)


if __name__ == "__main__":
    if len(sys.argv) > 1:
        np.testing.assert_array_equal(measure_pass(sys.argv[1]), raw_pairs())
    compare()
