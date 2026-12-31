"""Check O9's reaching hands and three separate runners with published COCO heads."""

import argparse
import csv
import hashlib
from itertools import groupby
from pathlib import Path

import cv2
import numpy as np

from reception_views import ROOT, crops

WEIGHTS = {
    "rtmw": ("end2end.onnx", "bd033156e5104c4f5d2edfe0453e02661e30a2f3da453ec93c8764d561b83054"),
    "vitpose": ("model.safetensors", "0ecb49f1ab0b18cc2f18446b8100442cec88bd99dd53779ad5a7f8c71aa08506"),
}
PAIRS = ("Shoulder", "Elbow", "Wrist", "Hip", "Knee", "Ankle")


def frames():
    for _, group in groupby(crops(), key=lambda c: c[0][:2]):
        keys, boxes, images = zip(*group)
        yield keys, np.array(boxes), images[0]


def rtmw(weights, views):
    from rtmlib import RTMPose

    observe = RTMPose(str(weights / "end2end.onnx"), model_input_size=(288, 384),
                      backend="onnxruntime", device="cpu")
    for keys, boxes, image in views:
        sites, scores = observe(image, boxes.tolist())
        yield from zip(keys, sites, scores, strict=True)


def vitpose(weights, views):
    import torch
    from transformers import AutoProcessor, VitPoseForPoseEstimation

    processor = AutoProcessor.from_pretrained(weights, local_files_only=True)
    observer = VitPoseForPoseEstimation.from_pretrained(weights, local_files_only=True).to("cuda")
    observer.eval()
    with torch.inference_mode():
        for keys, boxes, image in views:
            boxes[:, 2:] -= boxes[:, :2]
            rgb = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
            package = processor(images=rgb, boxes=[boxes], return_tensors="pt").to("cuda")
            coco = torch.zeros(len(keys), dtype=torch.long, device="cuda")
            out = observer(**package, dataset_index=coco)
            results, = processor.post_process_pose_estimation(out, boxes=[boxes])
            for key, pose in zip(keys, results, strict=True):
                yield key, pose["keypoints"].cpu().numpy(), pose["scores"].cpu().numpy()


def sightings(name, weights, views=None):
    file, digest = WEIGHTS[name]
    with (weights / file).open("rb") as stream:
        if hashlib.sha256(stream.read()).hexdigest() != digest:
            raise ValueError("Check receiver observer weights")
    observe = {"rtmw": rtmw, "vitpose": vitpose}[name]
    for key, sites, scores in observe(weights, frames() if views is None else views):
        if len(sites) < 17 or not np.isfinite(sites[:17]).all():
            raise ValueError(f"Missing player in {key}")
        for j, part in enumerate(PAIRS):
            for i, side in enumerate(("Left", "Right")):
                index = 5 + 2 * j + i
                yield [*key, name, side + " " + part, *np.round(sites[index], 2),
                       round(float(scores[index]), 4)]
        yield [*key, name, "Center of Hips", *np.round(sites[11:13].mean(axis=0), 2),
               round(float(min(scores[11:13])), 4)]


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("name", choices=list(WEIGHTS))
    parser.add_argument("weights", type=Path)
    args = parser.parse_args()
    cv2.setNumThreads(2)
    data = list(sightings(args.name, args.weights))
    print(args.name, len(data))
    with (ROOT / f"reports/reception-{args.name}.csv").open("w", newline="") as output:
        writer = csv.writer(output, lineterminator="\n")
        writer.writerow(["view", "video", "id", "offset", "model", "part", "u", "v", "score"])
        writer.writerows(data)
