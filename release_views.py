"""Observe the filmed UFA handlers, marks and O9's high reception."""

import csv
import hashlib
import json
import sys
from pathlib import Path

import cv2
import numpy as np
from football_orient_pose.pipeline import crop_and_pose
from football_orient_pose.utils.keypoint_mapping import H3WB17_NAMES

from d10_pose import ROOT, checkpoints
from d8_pose import PAIR


def release_views(folder, sky=False, *, approach=False, device="cuda"):
    if sky and approach:
        raise ValueError("Select the catch or the thrower's approach")
    if approach:
        boxes = [json.loads((ROOT / "examples/handler-steps.json").read_text())["approach"]]
    elif sky:
        player = json.loads((ROOT / "examples/sky-sights.json").read_text())
        heads = [p[:3] for p in player["head"]] + player["lastHeadOnly"]
        boxes = [dict(player, top=[[n, u, v - 10] for n, u, v in heads],
                      height=player["height"] + 10)]
    else:
        boxes = json.loads((ROOT / "examples/release-crops.json").read_text())
    crops = []
    for clip, name in [(2, "uf3.mp4"), (5, "q4r.mp4")]:
        if not any(p["clip"] == clip for p in boxes):
            continue
        video = folder / name
        right = next(c for c in PAIR if c["clip"] == clip)
        if hashlib.sha256(video.read_bytes()).hexdigest() != right["sha256"]:
            raise ValueError("Expected right UFA camera")
        camera = cv2.VideoCapture(str(video))
        try:
            for player in boxes:
                if player["clip"] != clip:
                    continue
                times, head, top = np.asarray(player["top"]).T
                height, half = player["height"], player["width"] / 2
                camera.set(cv2.CAP_PROP_POS_FRAMES, int(times[0]))
                for video_frame in range(times[0], times[-1] + 1):
                    ok, frame = camera.read()
                    if not ok:
                        raise ValueError("Missing release view")
                    x = np.interp(video_frame, times, head)
                    y = np.interp(video_frame, times, top)
                    for offset in (0, -2, 2):
                        crop = np.array([x - half + offset, y - 5, x + half + offset, y + height + 5])
                        key = [clip, player["pass"], video_frame, player["id"], offset]
                        crops.append((key, crop, frame))
        finally:
            camera.release()
    yield from arm_estimates(crops, device=device)


def arm_estimates(crops, device="cuda"):
    for name, model in checkpoints(device):
        for key, box, image in crops:
            points = crop_and_pose(image, box, model).keypoints_frame
            for part, (u, v) in zip(H3WB17_NAMES, points, strict=True):
                yield [*key, name, part, round(u, 2), round(v, 2)]


if __name__ == "__main__":
    sky = "--sky" in sys.argv[2:]
    approach = "--approach" in sys.argv[2:]
    device = "cpu" if "--cpu" in sys.argv[2:] else "cuda"
    data = list(release_views(Path(sys.argv[1]), sky, approach=approach, device=device))
    target = "carry-poses" if approach else ("sky-poses" if sky else "release-poses")
    with (ROOT / f"reports/{target}.csv").open("w", newline="") as stream:
        table = csv.writer(stream, lineterminator="\n")
        table.writerow(["clip", "pass", "video", "id", "offset", "model", "part", "u", "v"])
        table.writerows(data)
    print(len(data), "joint observations")
