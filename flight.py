"""Compare a flat Ultimate release against timed plane observations in SI units."""

import csv
import json
import subprocess
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / "upstream/FrisPy"
sys.path.insert(0, str(SOURCE))
import frispy

if Path(frispy.__file__).resolve() != (SOURCE / "frispy/__init__.py").resolve():
    raise ImportError("The original flight comparison requires upstream/FrisPy")
from frispy.disc import Disc

__all__ = ["ROOT", "Disc", "compare", "crossing"]


def crossing(speed, height, spin, plane, vacuum=False):
    # The TDisc and original FrisPy checkouts both export the frispy package.
    hit = json.loads(
        subprocess.check_output(
            [sys.executable, "tdisc_flight.py", "--flat"],
            cwd=ROOT,
            input=json.dumps([speed, height, spin, plane, vacuum], allow_nan=False),
            text=True,
        )
    )
    return None if hit is None else tuple(hit)


def compare(path):
    with Path(path).open(newline="", encoding="utf8") as stream:
        for row in csv.DictReader(stream):
            source = row.pop("source")
            if source not in {"synthetic-vacuum", "measured-flat"}:
                raise ValueError("Expected a measured flat throw or synthetic arc")
            r = {key: float(value) for key, value in row.items()}
            if (
                not np.isfinite(list(r.values())).all()
                or min(
                    r["speed"],
                    r["height"],
                    r["plane"],
                    r["time_uncertainty"],
                    r["height_uncertainty"],
                    r["crossing"] - r["release"],
                )
                <= 0
            ):
                raise ValueError("Invalid throw or uncertainty")
            hit = crossing(
                r["speed"],
                r["height"],
                r["spin"],
                r["plane"],
                source == "synthetic-vacuum",
            )
            if hit is None:
                yield source, "ground", False
                continue
            errors = np.array(
                [hit[0] - (r["crossing"] - r["release"]), hit[1] - r["cross_height"]]
            )
            bounds = [r["time_uncertainty"], r["height_uncertainty"]]
            yield source, errors.tolist(), bool(np.all(np.abs(errors) <= bounds))


if __name__ == "__main__":
    for result in compare(
        sys.argv[1] if len(sys.argv) > 1 else ROOT / "examples/throw.csv"
    ):
        print(result)
    with (ROOT / "reports/flight.csv").open() as stream:
        for row in csv.DictReader(stream):
            if (
                float(row["pitch"]) == 0
                and float(row["dt"]) == 1 / 120
                and row["result"] == "crossing"
            ):
                print(
                    row["speed"],
                    crossing(
                        *(float(row[k]) for k in ("speed", "height", "spin", "plane"))
                    ),
                )
