"""Compare the broadcast checkpoints on UFA marks, cuts and returns."""

import csv
import hashlib
import json
import sys
from pathlib import Path

import cv2
import numpy as np
from football_orient_pose.pipeline import crop_and_pose

from camera_flight import FILM, camera
from d10_pose import ROOT, checkpoints
from track_clock import runners

PAIR = json.loads((ROOT / "examples/pass-cameras.json").read_text())
JOINTS = ("head", "shoulders", "hips", "leftAnkle", "rightAnkle")


def team_crops(video, view):
    """Use the marked feet and projected height of the default Ultimate rig."""
    if hashlib.sha256(Path(video).read_bytes()).hexdigest() != view["sha256"]:
        raise ValueError("Wrong right view")
    points = runners(view["clip"]) if "cropSites" not in view else None
    project, _ = camera(FILM)
    capture = cv2.VideoCapture(str(video))
    try:
        for n, marks in view["feet"]:
            sample, rest = divmod(n - view["offset"], 3)
            if rest:
                raise ValueError("Feet between lineups")
            capture.set(cv2.CAP_PROP_POS_FRAMES, n)
            ok, image = capture.read()
            if not ok:
                raise ValueError("Missing UFA view")
            for player, u, v in marks:
                if points is None:
                    x, y = view["cropSites"][n, player]
                else:
                    x, y = points[sample, player - 1, :2]
                soles, top = project([[x, y, 0], [x, y, -1.83]])
                h = soles[1] - top[1]
                box = [u - h / 3, v - 1.1 * h, u + h / 3, v + h / 10]
                yield [view["clip"], n, sample, player], box, image
    finally:
        capture.release()


def team_estimates(videos, views):
    views = [trial for video, view in zip(videos, views, strict=True)
             for trial in team_crops(video, view)]
    for name, model in checkpoints():
        for key, box, image in views:
            pose = crop_and_pose(image, box, model)
            yield [name, *key, *np.round(pose.keypoints_frame[[10, 8, 0, 3, 6]], 2).ravel()]


def estimates(video, duel=False):
    view = next(c for c in PAIR if c["clip"] == 5)
    if hashlib.sha256(Path(video).read_bytes()).hexdigest() != view["sha256"]:
        raise ValueError("Expected clip 5 right view")
    if duel:
        heads = np.loadtxt(ROOT / "examples/pivot-pair-heads.csv", delimiter=",", skiprows=1, dtype=int)
        if not np.array_equal(heads[:, 0], np.repeat(np.arange(390, 415, 3), 2)):
            raise ValueError("Missing approach view")
        boxes = np.array([[n, x-15, y-5, x+15, y+47] for n, _, x, y in heads])
    else:
        boxes = np.loadtxt(ROOT / "examples/d8-sprint.csv", delimiter=",", skiprows=1, dtype=int)
        if not np.array_equal(boxes[:, 0], view["offset"] + 3 * np.arange(62, 72)):
            raise ValueError("Missing D8 view")
    images = {}
    capture = cv2.VideoCapture(str(video))
    try:
        capture.set(cv2.CAP_PROP_POS_FRAMES, int(boxes[0, 0]))
        for n in range(boxes[0, 0], boxes[-1, 0] + 1):
            ok, frame = capture.read()
            if not ok:
                raise ValueError("No film for the D8 turn")
            if n in boxes[:, 0]:
                images[n] = frame
    finally:
        capture.release()
    for name, model in checkpoints():
        for i, (n, *box) in enumerate(boxes):
            for offset in (0, -2, 2):
                crop = np.asarray(box) + [offset, 0, offset, 0]
                pose = crop_and_pose(images[n], crop, model)
                joints = [10, 8, 0, 3, 6]
                key = [name, n, offset]
                if duel:
                    key.append(heads[i, 1])
                    joints.extend([14, 11, 1, 4])
                yield [*key, *np.round(pose.keypoints_frame[joints], 2).ravel()]


if __name__ == "__main__":
    team = len(sys.argv) > 2
    separate = sys.argv[1] == "--check"
    duel = sys.argv[1] == "--pivot"
    if duel:
        rows = list(estimates(sys.argv[2], True))
        path = "reports/pivot-poses.csv"
    elif sys.argv[1] == "--pursuit-check":
        from jersey_check import pursuit_views
        from pass_sightlines import bearings

        marks = pursuit_views()
        feet = {(n, pid): (u, v) for n, group in marks for pid, u, v in group}
        origin, ray = bearings(list(feet.values()))
        grass = origin[:2] - ray[:, :2] * origin[2] / ray[:, 2:]
        camera_view = next(c for c in PAIR if c["clip"] == 2)
        view = dict(camera_view, feet=marks, cropSites=dict(zip(feet, grass, strict=True)))
        rows = list(team_estimates(sys.argv[2:], [view]))
        path = "reports/pursuit-check-poses.csv"
    elif sys.argv[1] == "--pursuit":
        marks = json.loads((ROOT / "examples/pursuit-crops.json").read_text())
        camera_view = next(c for c in PAIR if c["clip"] == 2)
        rows = list(team_estimates(sys.argv[2:], [dict(camera_view, feet=marks)]))
        path = "reports/pursuit-poses.csv"
    elif separate:
        checks = json.loads((ROOT / "examples/whole-view.json").read_text())
        if any(c["clip"] != view["clip"] for c, view in zip(checks, PAIR, strict=True)):
            raise ValueError("Wrong held-out views")
        views = [dict(view, feet=c["feet"]) for c, view in zip(checks, PAIR, strict=True)]
        rows = list(team_estimates(sys.argv[2:], views))
        path = "reports/check-poses.csv"
    elif team:
        rows = list(team_estimates(sys.argv[1:], PAIR))
        path = "reports/team-poses.csv"
    else:
        rows = list(estimates(sys.argv[1]))
        path = "reports/d8-poses.csv"
    keys = ["clip", "video", "frame", "id"] if team else ["video", "offset"]
    if duel:
        keys = ["video", "offset", "id"]
        JOINTS += ("leftShoulder", "rightShoulder", "leftHip", "rightHip")
    with (ROOT / path).open("w", newline="") as stream:
        output = csv.writer(stream, lineterminator="\n")
        output.writerow([
            "model", *keys, *[joint + dim for joint in JOINTS for dim in ("U", "V")],
        ])
        output.writerows(rows)
