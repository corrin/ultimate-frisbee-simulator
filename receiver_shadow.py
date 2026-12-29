"""Compare O10, D9 and the airborne disc on matching Q2 exposures."""

import csv
import hashlib
import json
import sys
from collections import deque
from itertools import product
from pathlib import Path

import cv2
import numpy as np
from numpy.linalg import norm
from scipy.stats import linregress

from camera_flight import FILM, PLAYERS, ROOT, camera
from shadow_pass import MARKS, observations, sites, sunlight

RUNNERS = json.loads((ROOT / "examples/clip5-runners.json").read_text())
FIRST = 297
TAG = 333


def track_frame(n):
    frame, remainder = divmod(n - RUNNERS["clock"]["video"], RUNNERS["clock"]["step"])
    if remainder:
        raise ValueError("No matching UFATrack frame")
    return int(frame)


def check_tips(path):
    with open(path, "rb") as f:
        if hashlib.file_digest(f, "sha256").hexdigest() != MARKS["sha256"]:
            raise ValueError("Expected right camera 4")
    tips = {(n, u, v) for rows in RUNNERS["clear"].values() for n, _, _, u, v in rows}
    tips.update((n, u, v) for n, _, _, pairs in RUNNERS["overlaps"] for u, v in pairs)
    stream = cv2.VideoCapture(str(path))
    recent = deque(maxlen=19)
    first, last = min(tips)[0], max(tips)[0]
    stream.set(cv2.CAP_PROP_POS_FRAMES, first - 18)
    try:
        for n in range(first - 18, last + 1):
            ok, frame = stream.read()
            if not ok:
                raise ValueError("Missing approach exposure")
            recent.append(cv2.cvtColor(frame[490:585, 710:1660], cv2.COLOR_BGR2GRAY))
            if n < first or n % 3:
                continue
            background = np.median(list(recent)[:-1:2], axis=0).astype(np.uint8)
            shadows = cv2.subtract(background, recent[-1])
            mask = cv2.threshold(shadows, 10, 255, cv2.THRESH_BINARY)[1]
            _, labels, stats, _ = cv2.connectedComponentsWithStats(mask)
            for i, (left, _, width, _, area) in enumerate(stats[1:], 1):
                if area < 8:
                    continue
                right = left + width - 1
                y, x = np.nonzero(labels == i)
                tips.discard((n, 710 + right, 490 + round(y[x >= right - 3].mean())))
    finally:
        stream.release()
    if tips:
        raise ValueError(f"Missing receiver shadow tips {sorted(tips)}")


def calibrations():
    for label in ["fixed", "radial", "field"]:
        film = dict(FILM, calibration={"feet": {}}) if label == "field" else FILM
        view, _ = camera(film, label == "radial")
        for n in [0, 240, 264]:
            marks = np.array(MARKS["players"])
            marks = marks[marks[:, 0] == n] if n else marks
            if marks[:, 0].max() >= FIRST:
                raise ValueError("Late sun calibration")
            yield label + ("-" + str(n) if n else ""), view, sunlight(view, marks)


def reception_pairs():
    late = np.loadtxt(ROOT / "examples/clip5-reception.csv", delimiter=",", skiprows=1)
    return np.vstack([observations(), late])


def match(view, sun):
    plate = reception_pairs()
    disc = {
        int(n): site[:3]
        for n, site in zip(plate[:, 0], sites(view, sun, plate), strict=True)
    }
    ground = {(n, i): (u, v) for n, i, u, v in RUNNERS["ground"]}
    for i in [10, 9]:
        clear = np.array(RUNNERS["clear"][str(i)])
        choices = np.array(
            [
                [n, *(o if i == 10 else d), *tip]
                for n, o, d, pairs in RUNNERS["overlaps"]
                for tip in pairs
            ]
        )
        marks = np.vstack([clear, choices])
        measured = sites(view, sun, marks)
        offsets = product([0], [-1, 1], [-1, 1], [-2, 2], [-2, 2])
        shifted = np.stack(
            [sites(view, sun, marks + delta)[:, :2] for delta in offsets]
        )
        for n0 in range(len(marks)):
            n, _, _, u, v = marks[n0]
            frame = track_frame(n)
            head = measured[n0, :3]
            site = head[:2]
            tracked = PLAYERS[frame, i]
            foot_uv, under = view([tracked, [*site, 0]])
            foot = ground.get((n, i))
            row = {
                "id": i,
                "frame": frame,
                "video": n,
                "clear": n0 < len(clear),
                "tipU": u,
                "tipV": v,
                "x": site[0],
                "y": site[1],
                "height": head[2],
                "fit_px": measured[n0, 3],
                "corner_m": norm(shifted[:, n0] - site, axis=1).max(),
                "trackX": tracked[0],
                "trackY": tracked[1],
                "track_m": norm(site - tracked[:2]),
                "headFootGap_px": norm(foot - under) if foot else None,
                "trackFootGap_px": norm(foot - foot_uv) if foot else None,
            }
            prev = np.flatnonzero(clear[:, 0] == n - 15)
            if len(prev):
                travel = site - measured[prev[0], :2]
                prior = PLAYERS[frame - 5, i]
                expected = np.subtract(tracked[:2], prior[:2])
                row.update(
                    headSpeed=2 * norm(travel),
                    trackSpeed=2 * norm(expected),
                    velocityMiss=2 * norm(travel - expected),
                )
            if n in disc:
                center = disc[n][:2]
                gap = norm(shifted[:, n0] - center, axis=1)
                row.update(
                    discX=center[0],
                    discY=center[1],
                    discHeight=disc[n][2],
                    toHeadXY=norm(site - center),
                    toTrackXY=norm(center - tracked[:2]),
                    minHeadXY=gap.min(),
                    maxHeadXY=gap.max(),
                )
            yield row


def camera_start(marks, view, sun):
    # The image labelled 297 can arrive after the opening at track frame 25.
    # Require the last five earlier marks under every release alignment.
    marks = np.array(marks)
    if marks.shape != (5, 5) or not np.array_equal(
        marks[:, 0], np.arange(FIRST - 15, FIRST, 3)
    ):
        raise ValueError("Expected O10's five earlier images from 282 through 294")
    elapsed = (track_frame(FIRST) - FILM["calibration"]["track"]) / 10
    dt = FILM["rate"][1] / FILM["rate"][0]
    if (marks[-1, 0] - min(FILM["release"])) * dt > elapsed:
        raise ValueError("O10's approach needs earlier images")
    times = (marks[:, 0] - FILM["calibration"]["frame"]) * dt - elapsed
    heads = sites(view, sun, marks)
    x, y = (linregress(times, heads[:, i]) for i in (0, 1))
    return {
        "x": x.intercept,
        "y": y.intercept,
        "vx": x.slope,
        "vy": y.slope,
    }


def export():
    shots = []
    starts = {}
    early = [r for r in RUNNERS["clear"]["10"] if r[0] < FIRST]
    for name, view, sun in calibrations():
        starts[name] = camera_start(early, view, sun)
        shots.extend({"camera": name, **r} for r in match(view, sun))
    (ROOT / "examples/o10-starts.json").write_text(
        json.dumps(starts, indent=2, allow_nan=False) + "\n"
    )
    with (ROOT / "reports/receiver-shadow.csv").open("w", newline="") as f:
        writer = csv.DictWriter(
            f,
            fieldnames=list(dict.fromkeys(k for r in shots for k in r)),
            lineterminator="\n",
        )
        writer.writeheader()
        writer.writerows(shots)


if __name__ == "__main__":
    if len(sys.argv) > 1:
        check_tips(Path(sys.argv[1]))
    export()
