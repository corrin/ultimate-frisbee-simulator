"""Compare D10's far-side pose estimates using the soccer authors' crop."""

import csv
import hashlib
from pathlib import Path

import numpy as np
from football_orient_pose.estimators.rtmpose import RTMPoseEstimator
from football_orient_pose.pipeline import crop_and_pose

from d10_camera import ROOT, d10_images


def estimates(kind, model, video):
    for n, u, image in d10_images(video):
        box = [u - 17, 412, u + 12, 461]
        kp = crop_and_pose(image, box, model).keypoints_frame
        yield [kind, n, *np.round(kp[[10, 8, 0, 3, 6]], 1).ravel()]


def checkpoints(device="cuda"):
    folder = ROOT / "data/weights"
    soccer = folder / "d_full_rtmpose-x.pth"
    body7 = next((folder / "20230831").rglob("end2end.onnx"))
    for path, digest in [
        (soccer, "bd2e5baf4339541fbda3197a879fe5470cf5fa4901f3a4d460fc019bb80b9bfe"),
        (body7, "df0c0fa91e9870b1515dcaff741fd76cc753dcfb12786862f61b243bae81cd52"),
    ]:
        if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
            raise ValueError(f"Check model weights for {path}")
    config = ROOT / "upstream/soccer-broadcast-pose/configs/cenario_d.py"
    yield "soccer", RTMPoseEstimator.from_checkpoint(str(soccer), str(config), device=device)
    yield "body7", RTMPoseEstimator(str(body7), device="cpu")


if __name__ == "__main__":
    import sys

    video = Path(sys.argv[1])
    rows = [p for name, pose in checkpoints() for p in estimates(name, pose, video)]
    with (ROOT / "reports/d10-poses.csv").open("w", newline="") as stream:
        output = csv.writer(stream, lineterminator="\n")
        output.writerow(
            [
                "model",
                "video",
                "headU",
                "headV",
                "shouldersU",
                "shouldersV",
                "hipsU",
                "hipsV",
                "leftAnkleU",
                "leftAnkleV",
                "rightAnkleU",
                "rightAnkleV",
            ]
        )
        output.writerows(rows)
