"""Check which player GEM-X follows with O12, O9 and the sideline all visible."""

import argparse
import json
from pathlib import Path

import numpy as np
from gem.common.detectors import YOLOXONNX, detect_track
from gem.inference.body_video import load_body_video_config
from gem.inference.video import VideoFrames

from sky_soma import VIEW, SOURCE


def automatic(config, output):
    camera = json.loads(VIEW.read_text())
    crops = np.array(camera["crop"])
    with VideoFrames(SOURCE) as frames:
        settings = dict(config["detector"])
        detector = YOLOXONNX(settings.pop("checkpoint"), **settings)
        tracking = detect_track(frames, detector, **config.get("tracking", {}))

    x, y = (crops[:, 2:] + crops[:, :2]).T / 2
    left, top, right, bottom = tracking.boxes_xyxy.T
    possible = (left <= x) & (x <= right) & (top <= y) & (y <= bottom)
    print("Contains O9's crop centre", possible.sum(), "of", len(possible))
    for n in (384, 397, 426, 432, 438, 452):
        i = camera["video"].index(n)
        print(n, "O9", crops[i].round(), "primary", tracking.boxes_xyxy[i].round(),
              tracking.selection_sources[i], possible[i])
    np.savez_compressed(output, video=camera["video"], tracked=tracking.boxes_xyxy,
                        present=tracking.observed_primary, selected=possible,
                        **{f"others_{n}": b for n, b in zip(camera["video"], tracking.other_person_boxes)})


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("config", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    automatic(load_body_video_config(args.config), args.output)
