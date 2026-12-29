"""Score candidate opening velocities for U9 against the left midfield camera."""

import csv
import json

import numpy as np
from scipy.stats import linregress

from camera_flight import ROOT, camera

FILM = json.loads((ROOT / "examples/square-camera.json").read_text())


def compare(film=FILM):
    project, rms = camera(film)
    locked = json.loads((ROOT / "examples/square.json").read_text())
    start = round(locked["start_s"] * 10)
    with (ROOT / "data" / "2_1.csv").open() as stream:
        rows = {
            (int(r["frame"]), int(r["id"])): r
            for r in csv.DictReader(stream)
            if r["class"] != "disc"
        }

    def location(i, player=9):
        r = rows[i, player]
        return np.array([float(r["x"]), float(r["y"])])

    check = film["checks"]
    feet = check["feet"]
    ground = project([[*location(check["track"], int(pid)), 0] for pid in feet])
    held_out = np.sqrt(
        np.mean(np.sum((ground - np.array(list(feet.values()))) ** 2, axis=1))
    )

    clock = film["clock"]
    if rows[clock["track"], clock["receiver"]]["holder"] != "True":
        raise ValueError("Missing O14 catch tag")
    seconds = film["rate"][1] / film["rate"][0]
    frame, u, v = np.array(film["cap"]).T
    source = rows[start, 9]
    vectors = {
        "locked": locked["players"]["U9"]["velocity_m_s"],
        "source": [float(source["vx"]), float(source["vy"])],
        "adjacent": (location(start + 1) - location(start - 1)) * 5,
    }
    for delay in (-3, 0, 3):
        offset = (frame - clock["frame"] - delay) * seconds + (
            clock["track"] - start
        ) / 10
        for window in (0.2, 0.3, 0.4):
            use = np.abs(offset) <= window
            t = offset[use]
            # Rate comparisons do not require registering the cap to a foot.
            measured = np.array([linregress(t, c[use]).slope for c in (u, v)])
            for height in (1.4, 1.7, 2.0):
                for name, vel in vectors.items():
                    pos = location(start) + t[:, None] * vel
                    pixels = project(np.column_stack((pos, np.full(len(t), -height))))
                    rate = np.array([linregress(t, c).slope for c in pixels.T])
                    yield {
                        "clockShift": delay,
                        "halfWindow": window,
                        "samples": len(t),
                        "height": height,
                        "method": name,
                        "fieldRMS": rms,
                        "footRMS": held_out,
                        "vx": vel[0],
                        "vy": vel[1],
                        "measuredU": measured[0],
                        "measuredV": measured[1],
                        "predictedU": rate[0],
                        "predictedV": rate[1],
                        "error": np.linalg.norm(rate - measured),
                    }


if __name__ == "__main__":
    rows = list(compare())
    with (ROOT / "reports/m03/square-camera.csv").open("w", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=rows[0].keys(), lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)
