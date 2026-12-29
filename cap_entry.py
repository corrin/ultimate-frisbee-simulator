"""Does U9’s opening velocity explain the white cap in the left camera?"""

import csv
import hashlib
import json
import subprocess
import sys
from itertools import product
from pathlib import Path

import cv2
import numpy as np
from scipy.stats import linregress

from shadow_pass import sites, sunlight
from square_entry import FILM, ROOT, camera

MOVIE = "85077c3465082192d564a295a2f6f1926763c0b69f0d41e2392b257d1f7107e3"
STRIP = ROOT / "examples/u9-cap.csv"
REPORT = ROOT / "reports/m03"
THRESHOLDS = (106, 96, 116)
FRAMES = range(600, 661)
DT = FILM["rate"][1] / FILM["rate"][0]


def write_table(path, records):
    rows = list(records)
    with path.open("w", newline="") as stream:
        table = csv.DictWriter(
            stream,
            fieldnames=list(dict.fromkeys(k for r in rows for k in r)),
            lineterminator="\n",
        )
        table.writeheader()
        table.writerows(rows)


def read_caps(path):
    with path.open("rb") as stream:
        if hashlib.file_digest(stream, "sha256").hexdigest() != MOVIE:
            raise ValueError("Expected the left recording of O14’s reception")
    cap = cv2.VideoCapture(str(path))
    try:
        cap.set(cv2.CAP_PROP_POS_FRAMES, FRAMES.start)
        for n in FRAMES:
            ok, frame = cap.read()
            if not ok or cap.get(cv2.CAP_PROP_POS_FRAMES) != n + 1:
                raise ValueError(f"Missing U9 image at {n}")
            # The stand and other white caps lie outside U9’s approach strip.
            gray = cv2.cvtColor(frame[523:535, 1470:1661], cv2.COLOR_BGR2GRAY)
            for threshold in THRESHOLDS:
                mask = cv2.threshold(gray, threshold, 255, cv2.THRESH_BINARY)[1]
                _, _, stats, centres = cv2.connectedComponentsWithStats(mask)
                accepted = np.flatnonzero(stats[1:, cv2.CC_STAT_AREA] >= 4) + 1
                row = {"frame": n, "threshold": threshold, "candidates": len(accepted)}
                if len(accepted) == 1:
                    i = accepted[0]
                    u, v = centres[i]
                    row.update(u=1470 + u, v=523 + v, area=stats[i, cv2.CC_STAT_AREA])
                yield row
    finally:
        cap.release()


def opening():
    requested = json.loads(
        subprocess.check_output(["node", "play/check-cap-entry.js"], cwd=ROOT)
    )
    return (
        requested["frame"],
        np.asarray(requested["positions"]),
        requested["velocities"],
    )


def caps(threshold):
    with STRIP.open() as stream:
        rows = [r for r in csv.DictReader(stream) if int(r["threshold"]) == threshold]
    if [int(r["frame"]) for r in rows] != list(FRAMES):
        raise ValueError("Incomplete review of the approach")
    return np.array(
        [
            [int(r["frame"]), float(r["u"]), float(r["v"])]
            for r in rows
            if int(r["candidates"]) == 1
        ]
    )


def approach_times(frames, start, shift):
    clock = FILM["clock"]
    base = (clock["track"] - start) / 10
    t = (frames - clock["frame"] - shift) * DT + base
    if (t > 0).any():
        raise ValueError("Cap observed after the cut starts")
    return t


def retrospective(start):
    with (ROOT / "data/2_1.csv").open() as stream:
        rows = {int(r["frame"]): r for r in csv.DictReader(stream) if r["id"] == "9"}
    measured = [float(rows[start][k]) for k in ["vx", "vy"]]
    adjacent = [
        5 * (float(rows[start + 1][k]) - float(rows[start - 1][k])) for k in ["x", "y"]
    ]
    return {"export": measured, "adjacent": adjacent}


def rate(t, positions):
    return linregress(t[:, None], positions, axis=0).slope


def compare():
    start, points, vectors = opening()
    controls = retrospective(start)
    project, _ = camera(FILM)
    images = {k: caps(k) for k in THRESHOLDS}
    for threshold, shift, height in product(THRESHOLDS, (-3, 0, 3), (1.4, 1.7, 2.0)):
        frames = images[threshold]
        clock = approach_times(frames[:, 0], start, shift)
        for window in (0.2, 0.3, 0.4, 0.5, 1.0):
            use = clock >= -window
            t = clock[use]
            measured = frames[use, 1:]
            info = {
                "threshold": threshold,
                "shift": shift,
                "height": height,
                "window": window,
                "samples": len(t),
            }
            candidates = {"positions": None} if window == 1 else {**vectors, **controls}
            if len(t) < 6:
                for name in candidates:
                    yield {**info, "method": name, "status": "few images"}
                continue
            observed = rate(t, measured)
            for name, v in candidates.items():
                if name == "positions":
                    # Only interpolate over the ten intervals ending at U9’s start.
                    track = np.arange(-10, 1) / 10
                    positions = np.column_stack(
                        [np.interp(t, track, axis) for axis in points.T]
                    )
                else:
                    positions = points[-1] + t[:, None] * v
                projected = project(
                    np.column_stack([positions, np.full_like(t, -height)])
                )
                predicted = rate(t, projected)
                yield {
                    **info,
                    "method": name,
                    "status": "scored",
                    "measuredU": observed[0],
                    "measuredV": observed[1],
                    "predictedU": predicted[0],
                    "predictedV": predicted[1],
                    "error": np.linalg.norm(predicted - observed),
                    "meanGap": np.linalg.norm(np.mean(projected - measured, axis=0)),
                }


def neighbours():
    marks = json.loads((ROOT / "examples/u9-neighbours.json").read_text())["players"]
    project, _ = camera(FILM)
    with (ROOT / "data/2_1.csv").open() as stream:
        field = {
            (int(r["id"]), int(r["frame"])): np.array([float(r["x"]), float(r["y"])])
            for r in csv.DictReader(stream)
            if r["class"] != "disc" and 107 <= int(r["frame"]) <= 118
        }
    series = {int(n): [u, v] for n, u, v in caps(106)}
    for frame, nearby in marks.items():
        n = int(frame)
        for shift, height in product((-3, 0, 3), (1.4, 1.7, 2.0)):
            match = 118 + 10 * approach_times(np.array([n]), 118, shift)[0]
            lo, hi = int(np.floor(match)), int(np.ceil(match))
            for pid, point in {**nearby, "9": series[n]}.items():
                player = int(pid)
                before, after = field[player, lo], field[player, hi]
                xy = before + (match - lo) * (after - before)
                u, v = project([[*xy, -height]])[0]
                yield {
                    "frame": n,
                    "shift": shift,
                    "height": height,
                    "id": player,
                    "time": match / 10,
                    "u": point[0],
                    "v": point[1],
                    "missU": u - point[0],
                    "missV": v - point[1],
                    "gap": np.linalg.norm([u, v] - np.array(point)),
                }


def shadows():
    project, _ = camera(FILM)
    record = json.loads((ROOT / "examples/u9-approach.json").read_text())
    people = np.array(record["people"])
    runner = np.array(record["cap"])
    if people[:, 0].max() >= FRAMES.start or runner[:, 0].max() > 612:
        raise ValueError("The moving cap needs an isolated shadow")
    with (ROOT / "data/2_1.csv").open() as stream:
        rows = [
            r
            for r in csv.DictReader(stream)
            if r["id"] == "9" and 81 <= int(r["frame"]) <= 111
        ]
    ticks = [int(r["frame"]) for r in rows]
    np.testing.assert_array_equal(ticks, np.arange(81, 112))
    for drop in (0, 360, 450, 540):
        sun = sunlight(project, people[people[:, 0] != drop])
        placed = sites(project, sun, runner)
        corners = np.stack(
            [
                sites(project, sun, runner + shift)
                for shift in product([0], [-1, 1], [-1, 1], [-2, 2], [-2, 2])
            ]
        )
        for delay in (-3, 0, 3):
            track = 118 + 10 * approach_times(runner[:, 0], 118, delay)
            xy = np.column_stack(
                [
                    np.interp(track, ticks, [float(r[k]) for r in rows])
                    for k in ("x", "y")
                ]
            )
            for j, (n, *_) in enumerate(runner):
                yield {
                    "frame": n,
                    "omit": drop,
                    "shift": delay,
                    "sunX": sun[0],
                    "sunY": sun[1],
                    "x": placed[j, 0],
                    "y": placed[j, 1],
                    "height": placed[j, 2],
                    "fitPx": placed[j, 3],
                    "minX": corners[:, j, 0].min(),
                    "maxX": corners[:, j, 0].max(),
                    "trackX": xy[j, 0],
                    "trackY": xy[j, 1],
                }


if __name__ == "__main__":
    if len(sys.argv) > 1:
        write_table(STRIP, read_caps(Path(sys.argv[1])))
    write_table(REPORT / "cap-entry.csv", compare())
    write_table(REPORT / "cap-neighbours.csv", neighbours())
    write_table(REPORT / "cap-approach.csv", shadows())
