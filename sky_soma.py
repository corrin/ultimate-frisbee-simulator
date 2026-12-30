"""Run the marked O9 approach through the released GEM-X feature models."""

import argparse
import json
from pathlib import Path

import numpy as np
import torch
from gem.common.detectors.tracks import smooth_boxes, square_crops
from scipy.interpolate import make_interp_spline
from gem.common.pose2d import load_native77_detector
from gem.inference.body_video import (
    body_release, extract_body_features, load_body_video_config, motion_intrinsics,
)
from gem.inference.camera_motion import camera_motion
from gem.inference.video import VideoFrames
from gem.pose.api import load_pose_checkpoint

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / "artifacts/high-camera/o9.mkv"
VIEW = ROOT / "artifacts/high-camera/camera.json"


def o9_boxes(camera, offset=0):
    boxes = np.array(camera["crop"], dtype=np.float32)
    boxes[:, [0, 2]] += offset
    return boxes


def detected_o9(camera, primary):
    # The dominant track belongs to the crowd. Use a single on-field
    # detection containing O9's marked crop centre for each usable exposure.
    numbers = np.array(camera["video"])
    np.testing.assert_array_equal(primary["video"], numbers)
    seen = []
    boxes = []
    for n, (u, v, w, h) in zip(numbers, camera["crop"], strict=True):
        x, y = (u + w) / 2, (v + h) / 2
        candidates = [box for box in primary[f"others_{n}"]
                      if box[0] <= x <= box[2] and box[1] <= y <= box[3]]
        if len(candidates) > 1:
            raise ValueError(f"Ambiguous identity at exposure {n}")
        if candidates:
            seen.append(n)
            boxes.append(candidates[0])
    missing = np.setdiff1d(numbers, seen)
    if not np.array_equal(missing, [434, 449]):
        raise ValueError(f"Review O9's detection gaps {missing}")
    # Only the framing is interpolated. Both original images still enter GEM.
    return make_interp_spline(seen, boxes, k=1)(numbers).astype(np.float32)


def high_pass(config, target, offset=0, device="cuda", primary=None):
    camera = json.loads(VIEW.read_text())
    numbers = camera["video"]
    if numbers != list(range(numbers[0], numbers[-1]+1)):
        raise ValueError("Missing exposures on O9's run")
    if primary is None:
        boxes = o9_boxes(camera, offset)
        crops = square_crops(boxes)
    else:
        if offset:
            raise ValueError("Do not shift detected O9 boxes")
        with np.load(primary) as records:
            boxes = detected_o9(camera, records)
        crops = square_crops(smooth_boxes(boxes))
    annotations = dict(intrinsics=camera["intrinsics"], frames={
        i: dict(instances=[dict(track_id="O9", bbox=b.tolist())]) for i, b in enumerate(crops)})
    (target / "boxes.json").write_text(json.dumps(annotations))
    with VideoFrames(SOURCE) as frames:
        n = len(frames)
        if n != len(numbers) or frames.fps != 30:
            raise ValueError("The O9 study requires one observation per exposure")
        k = motion_intrinsics(frames.width, frames.height, camera["intrinsics"])
        fixed = camera_motion(frames, k.numpy(), boxes, mode="static")
        print("GEM-X native77 on O9", n)
        obs = config["observations"]
        detector = load_native77_detector(obs["checkpoint"], release_id=obs["release_id"],
                                          device=device, batch_size=obs["batch_size"])
        keypoints = detector.predict(frames, crops)
        del detector
        pose = config["pose"]
        print("Body features")
        model = load_pose_checkpoint(pose["checkpoint"], body_release(config), device=device)
        tokens, version = extract_body_features(frames, crops, k, model,
                                                 batch_size=pose["batch_size"], device=device)
        expected = config["motion"]["condition_spec"]
        if expected["pose_release_id"] != version or expected["observation_source"] != obs["release_id"]:
            raise ValueError("The high-pass features use incompatible releases")
        inputs = dict(condition_spec=expected, length=torch.tensor([n]), f_imgseq=tokens[None],
                      kp2d_native77=keypoints[None], bbx_xys=torch.from_numpy(crops)[None],
                      K_fullimg=k.expand(n, 3, 3)[None].clone(), cam_angvel=fixed["cam_angvel"][None],
                      frame_times=(torch.arange(n, dtype=torch.float64) / frames.fps)[None],
                      sampling_fps=frames.fps)
    torch.save(dict(conditions=inputs, camera=fixed), target / "observations.pt")
    print("Saved O9's motion conditions")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("config", type=Path)
    parser.add_argument("target", type=Path)
    parser.add_argument("--device", default="cuda")
    parser.add_argument("--offset", type=int, default=0)
    parser.add_argument("--primary", type=Path)
    args = parser.parse_args()
    args.target.mkdir(parents=True, exist_ok=True)
    high_pass(load_body_video_config(args.config), args.target, args.offset, args.device, args.primary)
