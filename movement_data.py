"""Load Metrica Sports tracking in metres and DataverseNO's 40 m split times."""
import csv
from pathlib import Path
import numpy as np
from kloppy import metrica

ROOT = Path("data/reference")


def football(game=1, sample_rate=1.0, limit=None):
    return metrica.load_tracking_csv(
        home_data=ROOT / f"game{game}-home.csv",
        away_data=ROOT / f"game{game}-away.csv",
        coordinates="secondspectrum", sample_rate=sample_rate, limit=limit,
    )


def splits():
    with (ROOT / "sprints.tab").open() as src:
        reader = csv.DictReader(src, delimiter="\t")
        next(reader)  # Units row
        return np.array([[float(row[f"{m}m"]) for m in (10, 20, 30, 40)] for row in reader])


if __name__ == "__main__":
    tests = splits()
    valid = (np.diff(tests, axis=1) > 0).all(axis=1) & (tests[:, 0] > 0)
    print("Excluded inconsistent splits:", tests[~valid])
    tests = tests[valid]
    print(len(tests), "sprint tests, median seconds at 10/20/30/40 m", np.median(tests, axis=0))
    for game in (1, 2):
        match = football(game, sample_rate=0.2)
        print(game, len(match.records), match.metadata.pitch_dimensions, len(match.records[0].players_data))
        del match
