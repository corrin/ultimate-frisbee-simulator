"""Register the two five-pass UFA possessions against their right cameras."""

import csv
import json
import sys
from pathlib import Path

import cv2
import numpy as np

from camera_flight import FILM, ROOT, camera
from shadow_pass import sightings
from track_clock import runners

CAMERAS = json.loads((ROOT / "examples/pass-cameras.json").read_text())
WINDOWS = json.loads((ROOT / "examples/possession-windows.json").read_text())
MARKS = ROOT / "examples/short-passes.csv"


def clock_scores(film, radial=False):
    project, _ = camera(FILM, radial)
    squad = runners(film["clip"])
    for n, marks in film["feet"]:
        ids, u, v = np.array(marks).T
        track, part = divmod(n - film["offset"], 3)
        if part:
            raise ValueError("Clock checks require a tracking exposure")
        for shift in range(-4, 5):
            feet = squad[track + shift, ids - 1, :2]
            uv = project(np.column_stack((feet, np.zeros(len(feet)))))
            errors = uv - np.column_stack((u, v))
            for group, mask in [
                ("all", np.ones(len(ids), dtype=bool)),
                ("offDisc", ~np.isin(ids, film["handlers"])),
            ]:
                e = errors[mask]
                worst = np.argmax(np.linalg.norm(e, axis=1))
                yield {
                    "clip": film["clip"],
                    "lens": "radial" if radial else "fixed",
                    "video": n,
                    "track": track,
                    "group": group,
                    "shift": shift,
                    "players": int(mask.sum()),
                    "rmsU": float(np.sqrt(np.mean(e[:, 0] ** 2))),
                    "rmsV": float(np.sqrt(np.mean(e[:, 1] ** 2))),
                    "worstPlayer": int(ids[mask][worst]),
                    "worstPx": float(np.linalg.norm(e[worst])),
                }


def schedule(film):
    for attempt in film["passes"]:
        middle = round((attempt["release"][1] - film["offset"]) / 3)
        yield [middle - 1, middle, middle + 1]


def pass_marks(path, film):
    for seq, attempt in enumerate(film["passes"], 1):
        plates = attempt["plate"]
        if not plates:
            # The clip 5 opener has separate arc and reception series.
            continue
        checks = range(plates[0][0], plates[-1][0] + 1)
        for n, disc, shadow in sightings(
            path, film["sha256"], checks, plates, attempt["shadow"]
        ):
            if not disc or n in attempt["overlap"]:
                continue
            if not shadow or n in attempt["shadowOverlap"]:
                shadow = ("", "", "")
            yield [film["clip"], seq, n, *disc[:2], *shadow[:2], disc[2], shadow[2]]


def stadium(path4, path, film):
    # Compare stands and railings outside the live field with the exposure
    # used to project all fourteen players in camera 4.
    master = cv2.VideoCapture(str(path4))
    try:
        master.set(cv2.CAP_PROP_POS_FRAMES, FILM["calibration"]["frame"])
        reference = cv2.cvtColor(master.read()[1], cv2.COLOR_BGR2GRAY)
    finally:
        master.release()
    region = np.zeros_like(reference)
    region[190:354] = 255
    region[780:, 750:] = 255
    points = cv2.goodFeaturesToTrack(reference, 200, 0.006, 20, mask=region)
    probe = np.float32([[[1200, 460], [500, 460]]])
    stream = cv2.VideoCapture(str(path))
    try:
        for n, _ in film["feet"]:
            stream.set(cv2.CAP_PROP_POS_FRAMES, n)
            image = cv2.cvtColor(stream.read()[1], cv2.COLOR_BGR2GRAY)
            moved, status, _ = cv2.calcOpticalFlowPyrLK(reference, image, points, None)
            seen = status[:, 0] == 1
            alignment, inliers = cv2.estimateAffinePartial2D(
                points[seen], moved[seen], ransacReprojThreshold=1.2
            )
            drift = cv2.transform(probe, alignment) - probe
            yield film["clip"], n, inliers.sum(), *drift.ravel()
    finally:
        stream.release()


def check_films(paths):
    spots, stills = [], []
    for film, path in zip(CAMERAS, paths, strict=True):
        spots.extend(pass_marks(path, film))
        stills.extend(stadium(paths[0], path, film))
    with MARKS.open("w", newline="") as stream:
        out = csv.writer(stream, lineterminator="\n")
        out.writerow(
            [
                "clip",
                "pass",
                "frame",
                "u",
                "v",
                "shadowU",
                "shadowV",
                "area",
                "shadowArea",
            ]
        )
        out.writerows(spots)
    with (ROOT / "reports/pass-camera-stability.csv").open("w", newline="") as stream:
        out = csv.writer(stream, lineterminator="\n")
        out.writerow(["clip", "frame", "inliers", "dx1200", "dy1200", "dx500", "dy500"])
        out.writerows(stills)


def comparison():
    for film, window in zip(CAMERAS, WINDOWS, strict=True):
        if film["clip"] != window["clip"] or list(schedule(film)) != [
            p["release"] for p in window["passes"]
        ]:
            raise ValueError("Check the five release orders against the footage")
        for radial in [False, True]:
            yield from clock_scores(film, radial)


if __name__ == "__main__":
    if len(sys.argv) > 1:
        check_films([Path(arg) for arg in sys.argv[1:]])
    results = list(comparison())
    with (ROOT / "reports/pass-clock.csv").open("w", newline="") as stream:
        writer = csv.DictWriter(
            stream, fieldnames=results[0].keys(), lineterminator="\n"
        )
        writer.writeheader()
        writer.writerows(results)
