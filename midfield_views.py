"""The D3 and O5 hand check at midfield is visible from both UFA cameras."""

import csv
import hashlib
import json
import sys
from pathlib import Path

import cv2
import numpy as np

from chase_camera import PLAY, RIGHT, ROOT, camera_offset


MIDFIELD = json.loads((ROOT / "examples/midfield.json").read_text())


def left_view(video):
    return 2 * (video - RIGHT["offset"]) + camera_offset()


def midfield_crops(folder):
    for side, file, digest in [
        ("right", "uf3.mp4", RIGHT["sha256"]), ("left", PLAY["left"], PLAY["sha256"])
    ]:
        video = folder / file
        if hashlib.sha256(video.read_bytes()).hexdigest() != digest:
            raise ValueError("Wrong UFA game recording")
        right = side == "right"
        width, above, below = MIDFIELD["crops"][side]
        camera = cv2.VideoCapture(str(video))
        try:
            anchors = np.array(MIDFIELD["heads"])
            number = anchors[:, 0] if right else left_view(anchors[:, 0])
            centres = anchors[:, 1:5] if right else anchors[:, 5:]
            radius = 0 if right else 2
            camera.set(cv2.CAP_PROP_POS_FRAMES, int(number[0] - radius))
            for n in range(number[0] - radius, number[-1] + radius + 1):
                if not camera.grab():
                    raise ValueError("Missing view of D3 and O5")
                if min(abs(n - number)) > radius:
                    continue
                ok, field = camera.retrieve()
                if not ok:
                    raise ValueError("Missing UFA frame")
                for i, player in enumerate(MIDFIELD["players"]):
                    x = np.interp(n, number, centres[:, 2*i])
                    y = np.interp(n, number, centres[:, 2*i+1])
                    for offset in (0, -2, 2):
                        box = np.array([x - width/2 + offset, y - above,
                                        x + width/2 + offset, y + below])
                        yield [side, n, player, offset], box, field
        finally:
            camera.release()


if __name__ == "__main__":
    from release_views import arm_estimates

    data = list(arm_estimates(list(midfield_crops(Path(sys.argv[1])))))
    with (ROOT / "reports/midfield-poses.csv").open("w", newline="") as f:
        rows = csv.writer(f, lineterminator="\n")
        rows.writerow(["side", "video", "id", "offset", "model", "part", "u", "v"])
        rows.writerows(data)
    print(len(data), "midfield joint observations")
