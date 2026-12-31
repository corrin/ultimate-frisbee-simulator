"""Run JointBDOE on the same UFA group on film and in the simulated replay."""

import csv
import hashlib
from itertools import groupby
from pathlib import Path
from tempfile import TemporaryDirectory

import cv2
import numpy as np
import torch
from scipy.optimize import linear_sum_assignment
from scipy.spatial.distance import cdist

from models.experimental import attempt_load
from utils.datasets import LoadImages
from utils.general import non_max_suppression, scale_coords
from utils.torch_utils import select_device
from jersey_check import facing_group

ROOT = Path(__file__).resolve().parent
FILM = ROOT / "artifacts/facing"
WEIGHTS = {
    "l": "d7404bff85ca0d7723a81c8f2423e4401d5810f705387b2b714b3d80b0b03e12",
    "s": "bc6d63ee0f685a888e5ff94a84d8244ce23a817223010e100459137bacae3e27",
}


def lineup_frames(directory, batch):
    with (ROOT / f"reports/{batch}-frames.csv").open() as stream:
        for (clip, n), group in groupby(csv.DictReader(stream), lambda r: (r["clip"], r["video"])):
            roster = list(group)
            if len(roster) != 14 or len({p["id"] for p in roster}) != 14:
                raise ValueError("Missing player in simulation")
            marked = [p for p in roster if p["footU"]]
            feet = np.array([[int(p["footU"]), int(p["footV"])] for p in marked])
            simulated = np.array([[float(p["u"]), float(p["v"])] for p in roster])
            # Use the same crop for both sides. The coach knows the marked
            # region of the field independently of simulated body locations.
            x, y = np.maximum(feet.min(axis=0) - [90, 110], 0)
            right, bottom = feet.max(axis=0) + [90, 60]
            for source, players, sites in [("film", marked, feet), ("sim", roster, simulated)]:
                full = FILM / f"{source}-{clip}-{n}.png"
                photo = cv2.imread(str(full))
                if photo.shape[:2] != (1080, 1920):
                    raise ValueError("Expected the full Q2 camera")
                crop = directory / full.name
                if not cv2.imwrite(str(crop), photo[y:bottom, x:right]):
                    raise ValueError("Failed to cache the lineup")
                for window, path, offset in [("full", full, [0, 0]), ("group", crop, [x, y])]:
                    for resolution in ([1024] if window == "full" else [1024, 1536]):
                        yield path, resolution, offset, players, sites, dict(
                            clip=clip, video=n, source=source, window=window, size=resolution
                        )


@torch.no_grad()
def estimate(directory, group):
    device = select_device("0", batch_size=1)
    views = list(lineup_frames(directory, group))
    for name, digest in WEIGHTS.items():
        weights = ROOT / f"data/weights/coco_{name}_1024_e500_t010_w005_best.pt"
        if hashlib.sha256(weights.read_bytes()).hexdigest() != digest:
            raise ValueError("Wrong JointBDOE weights")
        model = attempt_load(str(weights), map_location=device)
        for filename, size, offset, players, sites, stamp in views:
            shots = LoadImages(str(filename), img_size=size, stride=int(model.stride.max()), auto=True)
            _, image, frame, _ = next(iter(shots))
            batch = torch.from_numpy(image).to(device)[None].float() / 255.0
            result = model(batch, augment=True, scales=[1])[0]
            found = non_max_suppression(result, 0.3, 0.5, num_angles=1)[0]
            boxes = scale_coords(batch.shape[2:], found[:, :4], frame.shape[:2]).cpu().numpy()
            soles = np.column_stack((boxes[:, [0, 2]].mean(axis=1), boxes[:, 3])) + offset
            distance = cdist(sites, soles)
            matches = dict(zip(*linear_sum_assignment(distance), strict=True))
            for i, p in enumerate(players):
                row = dict(**stamp, model=name, id=p["id"], candidates=len(boxes))
                if i in matches:
                    j = matches[i]
                    height = boxes[j, 3] - boxes[j, 1]
                    row.update(
                        score=float(found[j, 4]), angle=float(found[j, 6]) * 360,
                        gapFraction=distance[i, j] / height if height > 0 else None,
                        mutual=i == distance[:, j].argmin() and j == distance[i].argmin(),
                        soleU=soles[j, 0], soleV=soles[j, 1],
                    )
                yield row


if __name__ == "__main__":
    group = facing_group()
    with TemporaryDirectory() as folder:
        rows = list(estimate(Path(folder), group))
    with (ROOT / f"reports/{group}-detections.csv").open("w", newline="") as out:
        writer = csv.DictWriter(out, fieldnames=list(max(rows, key=len)), lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)
