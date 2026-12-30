"""The recorded U9 opening and D5's three aims in the MyoSuite run."""

import csv
import json
from collections import defaultdict
from pathlib import Path

import numpy as np
import pytest


def test_directional_cut_keeps_the_approach_and_field_clocks_together():
    folder = Path("reports/m03")
    with (folder / "directional.csv").open(newline="") as f:
        entries = list(csv.DictReader(f))
    assert len(entries) == 20
    assert {(e["case"], int(e["seed"])) for e in entries} == {
        (case, seed) for case in ("cut", "square") for seed in range(10)
    }
    paths = defaultdict(list)
    with (folder / "directional-paths.csv").open(newline="") as f:
        for sample in csv.DictReader(f):
            paths[sample["case"], sample["seed"]].append(sample)
    assert set(paths) == {("cut", str(i)) for i in (0, 1, 4, 5, 6, 7, 8, 9)}
    with Path("data/2_10.csv").open(newline="") as f:
        d5 = np.array(
            [
                [float(row["x"]), float(row["y"])]
                for row in csv.DictReader(f)
                if int(row["id"]) == 5 and 135 <= int(row["frame"]) <= 190
            ]
        )
    assert d5.shape == (56, 2)
    for entry in entries:
        case = entry["case"]
        play = json.loads(Path(f"examples/{case}.json").read_text())
        (player,) = play["players"].values()
        key = case, entry["seed"]
        assert 0.5 <= float(entry["start"]) <= 3
        assert int(entry["attempts"]) > 0
        if entry["stop"] == "no qualifying approach":
            assert float(entry["closest"]) > 0.10
            assert entry["start"] == "3.0" and not entry["cutSteps"]
            assert key not in paths
            continue
        assert entry["stop"] == "complete"
        assert entry["feet"] and float(entry["overlap"]) <= 0.010
        v = np.array([float(entry["vx"]), float(entry["vy"])])
        miss = np.linalg.norm(v - player["velocity_m_s"])
        assert miss == pytest.approx(float(entry["closest"]))
        assert miss <= 0.10
        assert int(entry["cutSteps"]) == 550
        rows = paths[key]
        np.testing.assert_array_equal(
            [float(p["elapsed"]) for p in rows], np.arange(56) / 10
        )
        xy = np.array([[float(p["x"]), float(p["y"])] for p in rows])
        np.testing.assert_equal(xy[0], player["xy_m"])
        errors = np.linalg.norm(xy - d5, axis=1)
        assert np.percentile(errors, 95) > 4 and np.argmax(errors) == 55
        assert np.linalg.norm(xy[10] - xy[5]) * 2 < 0.7
        assert np.linalg.norm(d5[10] - d5[5]) * 2 > 3.4
