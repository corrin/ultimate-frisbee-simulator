"""Cross-check the USO video cadence against all six players and the disc."""

import hashlib
import sys
from pathlib import Path

import cv2
import numpy as np
from numpy.linalg import norm
from scipy.ndimage import median_filter

from drone_pass import (
    CLIP,
    FOLDER,
    OFFSET,
    ROOT,
    SCALE,
    passes,
    save,
    sightings,
    source_ticks,
    status,
)


def actor_steps(path):
    with Path(path).open("rb") as src:
        if hashlib.file_digest(src, "sha256").hexdigest() != CLIP["sha256"]:
            raise ValueError("Expected the USO 1_1_00 example video")
    track = np.loadtxt(FOLDER / (CLIP["match"] + ".csv"), delimiter=",", skiprows=4)
    # Approximate centres for Lucas–Kanade. Use one track tick before the
    # nominal frame so the player windows include both tested alignments.
    video = cv2.VideoCapture(str(path))
    video.set(cv2.CAP_PROP_POS_FRAMES, 2)
    times = []
    steps = []
    prev = None
    players = None
    try:
        for n in range(2, 858):
            ok, frame = video.read()
            if not ok:
                raise ValueError("Missing 3-on-3 player view")
            mono = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
            if prev is not None:
                after, valid, _ = cv2.calcOpticalFlowPyrLK(prev, mono, players, None)
                steps.append(
                    np.where(valid[:, 0] > 0, norm(after - players, axis=1), np.nan)
                )
                times.append(video.get(cv2.CAP_PROP_POS_MSEC))
            pos = track[SCALE * n + OFFSET - 1 - 241, 1:-2].reshape(6, 2)
            players = np.float32(pos * [34.60, -35.93] + [16.76, 738.83])
            prev = mono
    finally:
        video.release()
    steps = np.array(steps)
    window = median_filter(steps, size=(9, 1))
    ratios = np.divide(
        steps, window, out=np.full_like(steps, np.nan), where=window > 1.25
    )
    for n, (ms, r) in enumerate(zip(times, ratios, strict=True), 3):
        yield [n, ms, np.isfinite(r).sum(), np.nanmedian(r), *r]


def clock_residuals():
    track = passes()
    rows = np.loadtxt(ROOT / "reports/drone-clock.csv", delimiter=",", skiprows=1)
    best = rows[np.argmin(rows[:, 2])]
    for k in range(1, 7):
        pairs = [row for row in sightings(k) if status(row) == "pair"]
        for r in pairs:
            n = int(r[1])
            raw = SCALE * n + OFFSET
            corrected = int(source_ticks(n))
            errors = []
            for tick in [raw - 1, raw, raw + 1, corrected]:
                xy = track[tick] * best[[4, 6]] + best[[3, 5]]
                errors.append(norm(r[3:5] - xy))
            yield [k, n, raw, corrected, *errors]


def check(path):
    rows = list(actor_steps(path))
    flags = {
        str(n): round(SCALE * (ratio - 1))
        for n, _, count, ratio, *players in rows
        if count == 6 and (max(players) < 0.75 or min(players) > 1.25)
    }
    if flags != CLIP["cadence"]:
        raise ValueError(f"Review common player timing changes at {flags}")
    save(
        ROOT / "reports/drone-steps.csv",
        [
            "frame",
            "presentationMs",
            "moving",
            "median",
            "home0",
            "home1",
            "home2",
            "away0",
            "away1",
            "away2",
        ],
        rows,
    )
    save(
        ROOT / "reports/drone-sync.csv",
        [
            "pass",
            "frame",
            "nominal",
            "source",
            "previousPx",
            "nominalPx",
            "nextPx",
            "sourcePx",
        ],
        clock_residuals(),
    )


if __name__ == "__main__":
    check(sys.argv[1])
