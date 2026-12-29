"""Check the opening O10 vector against cap motion in the clip 5 camera."""

import csv
import json

import numpy as np
from scipy.signal import savgol_filter
from scipy.stats import linregress

from camera_flight import FILM, ROOT, camera

ENTRY = json.loads((ROOT / "examples/clip5-entry.json").read_text())


def comparison(entry=ENTRY):
    with (ROOT / "data" / "2_5.csv").open() as source:
        runner = np.array(
            [
                [float(r[k]) for k in ("x", "y", "vx", "vy")]
                for r in csv.DictReader(source)
                if int(r["id"]) == entry["player"]
            ]
        )
    frames, u = np.array(entry["cap"]).T
    rate = FILM["rate"][1] / FILM["rate"][0]
    initial = entry["firstFrame"]
    approaches = {
        "source": runner[:, 2:],
        "position": np.gradient(runner[:, :2], 0.1, axis=0),
        "seven": savgol_filter(runner[:, :2], 7, 1, deriv=1, delta=0.1, axis=0),
    }
    # A horizontal pixel rate avoids estimating depth from a moving head.
    for radial in (False, True):
        project, _ = camera(FILM, radial)
        for phase, start, mask in [
            ("before", 0, frames <= initial),
            ("opening", 0, frames <= initial + 12),
            ("running", 8, frames > initial + 12),
        ]:
            at = (frames[mask] - initial - 3 * start) * rate
            observed = linregress(at, u[mask]).slope
            for name, vectors in approaches.items():
                velocity = vectors[start]
                for height in [1.4, 1.7, 2.0]:
                    point = runner[start, :2] + at[:, None] * velocity
                    projected = project(
                        np.column_stack((point, np.full(len(at), -height)))
                    )
                    predicted = linregress(at, projected[:, 0]).slope
                    yield {
                        "phase": phase,
                        "track": start,
                        "radial": radial,
                        "height": height,
                        "method": name,
                        "vx": velocity[0],
                        "vy": velocity[1],
                        "speed": np.linalg.norm(velocity),
                        "observed": observed,
                        "predicted": predicted,
                        "difference": predicted - observed,
                    }


if __name__ == "__main__":
    rows = list(comparison())
    with (ROOT / "reports" / "camera-entry.csv").open("w", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=rows[0].keys(), lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)
