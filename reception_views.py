"""Observe three independent strides and O9 from both sides of the near stand."""

import csv
import hashlib
import json
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent
PAIR = json.loads((ROOT / "examples/pass-cameras.json").read_text())


def crops():
    play = json.loads((ROOT / "examples/reception-views.json").read_text())
    camera, = [c for c in PAIR if c["clip"] == play["clip"]]
    right = ROOT / "data/reference/video/uf3.mp4"
    if hashlib.sha256(right.read_bytes()).hexdigest() != camera["sha256"]:
        raise ValueError("Expected the right camera on O12's pass")
    shot = ROOT / "artifacts/high-camera/reception.mkv"
    for side, path, start in [("high", shot, play["first"]), ("right", right, 0)]:
        group = play["views"][side]
        first, last = group[0]["top"][0][0], group[0]["top"][-1][0]
        cap = cv2.VideoCapture(str(path))
        try:
            for _ in range(first - start):
                if not cap.grab():
                    raise ValueError("Missing approach")
            for n in range(first, last + 1):
                ok, image = cap.read()
                if not ok:
                    raise ValueError("Incomplete reception camera")
                for p in group:
                    t, u, v = np.array(p["top"]).T
                    if not t[0] <= n <= t[-1]:
                        raise ValueError("Incomplete player crops")
                    x = np.interp(n, t, u)
                    y = np.interp(n, t, v)
                    for offset in (0, -2, 2):
                        centre = x + offset * (2 if side == "high" else 1)
                        w = p["width"] / 2
                        box = np.array([centre - w, y, centre + w, y + p["height"]])
                        yield [side, n, p["id"], offset], box, image
        finally:
            cap.release()


if __name__ == "__main__":
    from release_views import arm_estimates

    samples = list(crops())
    rows = list(arm_estimates(samples))
    print(len(samples), "views,", len(rows), "joint sightings")
    with (ROOT / "reports/reception-poses.csv").open("w", newline="") as stream:
        writer = csv.writer(stream, lineterminator="\n")
        writer.writerow(["view", "video", "id", "offset", "model", "part", "u", "v"])
        writer.writerows(rows)
