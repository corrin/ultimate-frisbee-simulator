"""Compare jersey and shorts orientation in the measured UFA exposures."""

import csv
import json
from itertools import groupby

import cv2
import numpy as np
from football_orient_pose.pipeline import pose_all
from football_orient_pose.utils.keypoint_mapping import ORIENTATION_KP_IDS

from camera_flight import FILM, camera
from d10_pose import ROOT, checkpoints
from jersey_check import facing_group
from track_clock import runners

IMAGES = ROOT / "artifacts/facing"
PARTS = ("left_shoulder", "right_shoulder", "left_hip", "right_hip")


def estimates(batch):
    project, _ = camera(FILM)
    views = {}
    with (ROOT / f"reports/{batch}-frames.csv").open() as f:
        for index, group in groupby(csv.DictReader(f), lambda r: (int(r["clip"]), int(r["video"]))):
            views[index] = list(group)
    offsets = {r["clip"]: r["offset"] for r in json.loads(
        (ROOT / "examples/pass-cameras.json").read_text()
    )}
    field = {clip: runners(clip) for clip in offsets}
    for name, model in checkpoints():
        for (clip, n), players in views.items():
            print(name, clip, n, flush=True)
            i, fraction = divmod(n - offsets[clip], 3)
            if fraction:
                raise ValueError("Expected line-up exposure")
            for source in ("sim", "film"):
                frame = cv2.imread(str(IMAGES / f"{source}-{clip}-{n}.png"))
                group = [p for p in players if source == "sim" or p["footU"]]
                boxes = []
                for p in group:
                    if source == "sim":
                        u, v, x, y = (float(p[k]) for k in ("u", "v", "x", "y"))
                    else:
                        u, v = float(p["footU"]), float(p["footV"])
                        x, y = field[clip][i, int(p["id"]) - 1, :2]
                    soles, top = project([[x, y, 0], [x, y, -1.83]])
                    height = soles[1] - top[1]
                    boxes.append([u - height / 3, v - 1.1 * height, u + height / 3, v + height / 10])
                poses = pose_all(frame, np.asarray(boxes), model)
                for p, pose, box in zip(group, poses, boxes, strict=True):
                    points = pose.keypoints_frame
                    row = dict(clip=clip, video=n, source=source, model=name, id=p["id"],
                               projectedHeight=(box[3] - box[1]) / 1.2)
                    for joint in PARTS:
                        u, v = points[ORIENTATION_KP_IDS[joint]]
                        row[joint + "U"] = u
                        row[joint + "V"] = v
                    yield row


if __name__ == "__main__":
    batch = facing_group()
    results = list(estimates(batch))
    with (ROOT / f"reports/{batch}-poses.csv").open("w", newline="") as out:
        writer = csv.DictWriter(out, fieldnames=list(results[0]), lineterminator="\n")
        writer.writeheader()
        writer.writerows(results)
