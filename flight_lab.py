"""Prepare the measured throw with alternative disc centres for Play."""

import json
from itertools import product

import numpy as np
from scipy.spatial.transform import Rotation

from marker_origin import as_centre, disc_offset
from optitrack import CHECK, ROOT, TAKE, capture, launch, plate_frame, predict


def recorded_throw(take):
    plate = plate_frame(take, "markers")
    poses = Rotation.from_quat(take[CHECK, 2:6]) * plate
    observed = np.column_stack((take[CHECK, 6:9], poses.as_quat()))
    isolated = Rotation.from_quat(take[197, 2:6]) * plate
    runs = []
    for start, degree in product((165, 169), (2, 1)):
        state = launch(take, start, degree, plate)
        frames = np.arange(start, CHECK[-1] + 1)
        samples = {}
        for name, positions, attitudes in predict(state, (frames - start) / 100):
            if name == "gravity":
                samples[name] = positions.tolist()
            elif name == "TDisc":
                samples[name] = np.column_stack(
                    (positions, attitudes.as_quat())
                ).tolist()
        runs.append(
            {
                "start": start,
                "degree": degree,
                "opening": {
                    "position": state[0].tolist(),
                    "velocity": state[1].tolist(),
                    "orient": state[2].as_quat().tolist(),
                    "omega": state[3].tolist(),
                },
                "samples": samples,
            }
        )
    return {
        "frames": CHECK.tolist(),
        "measured": observed.tolist(),
        "check197": [*take[197, 6:9], *isolated.as_quat()],
        "runs": runs,
    }


def centre_trials(take):
    offset = disc_offset(take)
    return {
        "source": "https://github.com/woroko/UTAFrisbee/blob/3b5ea0a9b27f43a9d49da8951b2140e2470e9a4f/Assets/FrisbeeAssets/HyvaHeitto.csv",
        "license": (TAKE.parents[2] / "LICENSE").read_text(encoding="utf-8-sig"),
        **recorded_throw(take),
        "offsetMetres": float(np.linalg.norm(offset)),
        "ring": recorded_throw(as_centre(take, offset)),
        "opposite": recorded_throw(as_centre(take, -offset)),
    }


if __name__ == "__main__":
    path = ROOT / "examples" / "observed-throw.json"
    path.write_text(
        json.dumps(centre_trials(capture()), allow_nan=False, indent=2) + "\n",
        encoding="utf-8",
        newline="\n",
    )
