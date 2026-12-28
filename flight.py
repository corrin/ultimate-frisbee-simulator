"""Compare a flat Ultimate release against timed plane observations in SI units."""
import csv
from pathlib import Path
import sys

import numpy as np

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "upstream/FrisPy"))
from frispy.disc import Disc


def crossing(speed, height, spin, plane, vacuum=False):
    disc = Disc(vx=speed, z=height, dgamma=spin)
    if vacuum:
        disc.air_density = 0

    def arrival(t, state):
        return state[0] - plane

    def landing(t, state):
        return state[2]

    arrival.terminal = landing.terminal = True
    _, sol = disc.compute_trajectory(
        flight_time=5, events=(arrival, landing), rtol=1e-9, atol=1e-11
    )
    if not sol.success or not any(map(len, sol.t_events)):
        raise ValueError("No resolved crossing or landing")
    if not len(sol.t_events[0]):
        return None
    velocity = np.array([speed, 0., 0.])
    forces = disc.eom.compute_forces(0., 0., velocity, np.array([0., 0., spin]))
    if not vacuum and forces["F_drag"] @ velocity >= 0:
        raise ValueError("Drag fails the still-air check")
    return sol.t_events[0][0], sol.y_events[0][0][2]


def compare(path):
    with Path(path).open(newline="", encoding="utf8") as stream:
        for row in csv.DictReader(stream):
            source = row.pop("source")
            if source not in {"synthetic-vacuum", "measured-flat"}:
                raise ValueError("Expected a measured flat throw or synthetic arc")
            r = {key: float(value) for key, value in row.items()}
            if not np.isfinite(list(r.values())).all() or min(
                r["speed"], r["height"], r["plane"], r["time_uncertainty"],
                r["height_uncertainty"], r["crossing"] - r["release"]
            ) <= 0:
                raise ValueError("Invalid throw or uncertainty")
            hit = crossing(r["speed"], r["height"], r["spin"], r["plane"],
                           source == "synthetic-vacuum")
            if hit is None:
                yield source, "ground", False
                continue
            errors = np.array([hit[0] - (r["crossing"] - r["release"]),
                               hit[1] - r["cross_height"]])
            bounds = [r["time_uncertainty"], r["height_uncertainty"]]
            yield source, errors.tolist(), bool(np.all(np.abs(errors) <= bounds))


if __name__ == "__main__":
    for result in compare(sys.argv[1] if len(sys.argv) > 1 else ROOT / "examples/throw.csv"):
        print(result)
    with (ROOT / "reports/flight.csv").open() as stream:
        for row in csv.DictReader(stream):
            if float(row["pitch"]) == 0 and float(row["dt"]) == 1 / 120 and row["result"] == "crossing":
                print(row["speed"], crossing(*(float(row[k]) for k in ("speed","height","spin","plane"))))
