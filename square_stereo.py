"""Measure U9's moving cap and O6's pass in the overlap at midfield."""

import csv
import hashlib
import json
import subprocess
import sys
from itertools import product
from pathlib import Path

import cv2
import numpy as np
from scipy import signal
from scipy.stats import linregress

from camera_flight import FILM as RIGHT
from camera_flight import field_calibration
from cap_entry import DT, REPORT, ROOT, write_table
from cap_entry import FILM as LEFT

MARKS = json.loads((ROOT / "examples/square-overlap.json").read_text())
SAMPLES = ROOT / "examples/square-pixels.csv"
OFFSETS = (-2, -1, 0, 1, 2)


def u9_images(path, side):
    film = MARKS["movie"][side]
    with path.open("rb") as stream:
        if hashlib.file_digest(stream, "sha256").hexdigest() != film["sha256"]:
            raise ValueError("Expected the UFATrack clip 1 " + side + " camera")
    cuts, xs, ys = np.array(film["cap"]).T
    first, last, x0, y0, x1, y1 = film["disc"]
    movie = cv2.VideoCapture(str(path))
    try:
        if abs(1 / movie.get(cv2.CAP_PROP_FPS) - 2 * DT / film["step"]) > 0.0001:
            raise ValueError("Unexpected frame rate")
        movie.set(cv2.CAP_PROP_POS_FRAMES, int(cuts[0]))
        for n in range(cuts[0], last + 1):
            ok, image = movie.read()
            if not ok or movie.get(cv2.CAP_PROP_POS_FRAMES) != n + 1:
                raise ValueError("Incomplete midfield sequence")
            if (
                abs(movie.get(cv2.CAP_PROP_POS_MSEC) / 1000 - n * DT * 2 / film["step"])
                > 0.001
            ):
                raise ValueError("Discontinuous midfield clock")
            if n <= cuts[-1]:
                x = round(np.interp(n, cuts, xs))
                y = round(np.interp(n, cuts, ys))
                cap = plate_or_cap(
                    image, side, "cap", n, (x - 9, y - 7, x + 10, y + 8), 128
                )
                if n in film.get("line", []):
                    cap["status"] = "line"
                yield cap
            if first <= n <= last:
                yield plate_or_cap(image, side, "disc", n, (x0, y0, x1, y1), 155)
    finally:
        movie.release()


def plate_or_cap(frame, side, subject, n, box, threshold):
    x0, y0, x1, y1 = box
    gray = cv2.cvtColor(frame[y0:y1, x0:x1], cv2.COLOR_BGR2GRAY)
    mask = cv2.threshold(gray, threshold, 255, cv2.THRESH_BINARY)[1]
    _, _, stats, uv = cv2.connectedComponentsWithStats(mask)
    valid = [
        i
        for i, (_, _, w, _, area) in enumerate(stats)
        if i and (area >= 4 if subject == "cap" else area >= 12 and w >= 6)
    ]
    result = {"side": side, "subject": subject, "frame": n, "candidates": len(valid)}
    if len(valid) != 1:
        return {**result, "status": "missing" if not valid else "ambiguous"}
    i = valid[0]
    x, y, w, h, area = stats[i]
    clipped = x == 0 or y == 0 or x + w == x1 - x0 or y + h == y1 - y0
    return {
        **result,
        "status": "edge" if clipped else "visible",
        "u": x0 + uv[i, 0],
        "v": y0 + uv[i, 1],
        "area": area,
        "width": w,
        "height": h,
    }


def field_view(film):
    residual, k, distortion, (rotation,), (offset,) = field_calibration(film)
    if distortion.any():
        raise ValueError("The two-view comparison requires undistorted field cameras")
    axes = cv2.Rodrigues(rotation)[0]
    return k @ np.column_stack((axes, offset)), (-axes.T @ offset).ravel(), residual


def fields(assisted=False):
    right = RIGHT if assisted else dict(RIGHT, calibration={"feet": {}})
    return field_view(LEFT), field_view(right)


def cross_field(marks, cameras):
    left, right = (camera[0] for camera in cameras)
    xy = np.array(marks, dtype=float)
    ph = cv2.triangulatePoints(left, right, xy[:, :2].T, xy[:, 2:].T)
    if not np.isfinite(ph).all() or np.any(ph[3] == 0):
        raise ValueError("No finite intersection in the overlap")
    xyz = cv2.convertPointsFromHomogeneous(ph.T).reshape(-1, 3)
    if any(
        (cv2.transform(xyz[:, None, :], cam[2:3]) <= 0).any() for cam in [left, right]
    ):
        raise ValueError("Intersection behind a field camera")
    predictions = np.column_stack(
        [
            cv2.perspectiveTransform(xyz[:, None, :], cam).reshape(-1, 2)
            for cam in (left, right)
        ]
    )
    return xyz * [1, 1, -1], np.linalg.norm(xy - predictions, axis=1) / np.sqrt(2)


# The audio windows straddle the cut and the pass to O14.
HZ = 24000
SOUND = REPORT / "overlap-audio.csv"


def soundtrack(path):
    streams = json.loads(
        subprocess.check_output(
            [
                "ffprobe",
                "-v",
                "error",
                "-show_entries",
                "stream=codec_type,start_time",
                "-of",
                "json",
                path,
            ]
        )
    )["streams"]
    zero = {s["codec_type"]: float(s["start_time"]) for s in streams}
    raw = subprocess.check_output(
        [
            "ffmpeg",
            "-v",
            "error",
            "-i",
            path,
            "-ac",
            "1",
            "-ar",
            str(HZ),
            "-f",
            "f32le",
            "-",
        ]
    )
    return zero["video"] - zero["audio"], np.frombuffer(raw, np.float32)


def sound_cues(left, right):
    a0, a = soundtrack(left)
    b0, b = soundtrack(right)
    for t in range(10, 15):
        x, y = [z[t * HZ : (t + 2) * HZ].astype(float) for z in (a, b)]
        if len(x) != len(y) or len(x) != 2 * HZ:
            raise ValueError("Missing sound near U9's cut")
        lags = signal.correlation_lags(len(x), len(y))
        score = signal.correlate(x, y, method="fft") / np.sqrt((x @ x) * (y @ y))
        best = score.argmax()
        delay = lags[best] / HZ
        yield {
            "start": t,
            "leftStart": a0,
            "rightStart": b0,
            "lag": delay,
            "correlation": score[best],
            "leftFrames": (delay - a0 + b0) / DT,
        }


def recordings(left, right):
    write_table(SAMPLES, [*u9_images(left, "left"), *u9_images(right, "right")])
    write_table(SOUND, sound_cues(left, right))


def reviewed():
    with SAMPLES.open() as stream:
        marks = list(csv.DictReader(stream))
    for side, film in MARKS["movie"].items():
        for subject, (a, b) in {
            "cap": (film["cap"][0][0], film["cap"][-1][0]),
            "disc": film["disc"][:2],
        }.items():
            observed = [
                int(m["frame"])
                for m in marks
                if m["side"] == side and m["subject"] == subject
            ]
            if observed != list(range(a, b + 1)):
                raise ValueError("Missing or duplicated midfield exposure")
    return {(m["side"], m["subject"], int(m["frame"])): m for m in marks}


def pairs(marks, subject, shift):
    for side, name, n in marks:
        if side != "right" or name != subject:
            continue
        choices = {k: marks.get(("left", name, 2 * n + k)) for k in OFFSETS}
        if not any(choices.values()):
            continue
        left, right = choices[shift], marks[side, name, n]
        if not left or left["status"] != "visible" or right["status"] != "visible":
            continue
        common = all(m and m["status"] == "visible" for m in choices.values())
        yield (n, common, [float(r[k]) for r in (left, right) for k in ("u", "v")])


def tracks():
    with (ROOT / "data/2_1.csv").open() as stream:
        rows = list(csv.DictReader(stream))
    return {
        subject: np.array(
            [
                [float(row[k]) for k in ("frame", "x", "y")]
                for row in rows
                if row["id"] == i
            ]
        )
        for subject, i in (("cap", "9"), ("disc", "15"))
    }


def locate(marks, reference, subject, cameras, registration, shift):
    if subject == "shoe":
        marks = [(n, pid, xy) for n, pid, *xy in MARKS["shoes"]]
    else:
        marks = list(pairs(marks, subject, shift))
    xy = np.array([r[2] for r in marks])
    if not len(xy):
        return
    xyz, error = cross_field(xy, cameras)
    corners = np.array(list(product([-1, 1], repeat=4)))
    variants, _ = cross_field((xy[:, None, :] + corners).reshape(-1, 4), cameras)
    perturbations = variants.reshape(len(xy), -1, 3)
    for (n, tag, _), pos, gap, bounds in zip(
        marks, xyz, error, perturbations, strict=True
    ):
        frame = 2 * n + shift
        t = LEFT["clock"]["track"] / 10 + (frame - LEFT["clock"]["frame"]) * DT
        row = {
            "subject": subject,
            "registration": registration,
            "shift": shift,
            "left": frame,
            "right": n,
            "s": t,
            "common": tag if subject != "shoe" else "",
            "player": tag if subject == "shoe" else "",
            "status": "check"
            if subject == "shoe"
            else ("above" if pos[2] > 0 else "ground"),
            "x": pos[0],
            "y": pos[1],
            "h": pos[2],
            "rmsPx": gap,
        }
        for axis, (low, high) in zip("XYH", zip(bounds.min(0), bounds.max(0))):
            row["low" + axis] = low
            row["high" + axis] = high
        if subject != "shoe" and pos[2] > 0:
            index, x, y = reference[subject].T
            rx, ry = (np.interp(t * 10, index, z) for z in (x, y))
            row.update(
                trackX=rx, trackY=ry, distance=np.hypot(pos[0] - rx, pos[1] - ry)
            )
        yield row


def overlap():
    marks, reference = reviewed(), tracks()
    for registration in ("field", "feet"):
        cameras = fields(registration == "feet")
        yield from locate(marks, reference, "shoe", cameras, registration, 0)
        for subject, shift in product(("cap", "disc"), OFFSETS):
            yield from locate(marks, reference, subject, cameras, registration, shift)


def square_turn(rows):
    # Use the same right exposures at each shift. The change of aim is at 13 s.
    for view, offset in product(("field", "feet"), OFFSETS):
        observed = [
            r
            for r in rows
            if r["subject"] == "cap"
            and r["registration"] == view
            and r["shift"] == offset
            and r["common"]
            and r["status"] == "above"
        ]
        if not observed or observed[0]["right"] != 336:
            raise ValueError("U9 entry to the overlap is unavailable")
        peak = max(observed, key=lambda r: r["x"])
        for label, window in [
            ("approach", [r for r in observed if r["s"] < 12.8]),
            ("departure", [r for r in observed if r["s"] > 13.1]),
        ]:
            times = np.array([r["s"] for r in window])
            positions = np.array(
                [[r[k] for k in ("x", "y", "trackX", "trackY")] for r in window]
            )
            vx, vy, tx, ty = linregress(times[:, None], positions, axis=0).slope
            yield {
                "registration": view,
                "shift": offset,
                "period": label,
                "first": times[0],
                "last": times[-1],
                "n": len(times),
                "capVx": vx,
                "capVy": vy,
                "trackVx": tx,
                "trackVy": ty,
                "peak": peak["s"],
                "peakX": peak["x"],
                "entryDistance": observed[0]["distance"],
                "medianDistance": np.median([r["distance"] for r in observed]),
                "pixelRmsMedian": np.median([r["rmsPx"] for r in observed]),
            }


if __name__ == "__main__":
    if len(sys.argv) > 1:
        left, right = sys.argv[1:]
        recordings(Path(left), Path(right))
    samples = list(overlap())
    write_table(REPORT / "overlap.csv", samples)
    write_table(REPORT / "overlap-turn.csv", square_turn(samples))
