"""Replay the U9 and D5 measurements without the external controller."""

import csv
import json
from itertools import product
from pathlib import Path

import numpy as np
import pytest

ROOT = Path(__file__).resolve().parent


def trials(kind, key):
    with (ROOT / f"reports/m03/matching-{kind}.csv").open() as stream:
        return [
            r
            for r in csv.DictReader(stream)
            if (r["cut"], r["matcher"], r["pace"]) == key
        ]


@pytest.mark.parametrize(
    "key", list(product(["cut", "square"], ["database", "learned"], ["jog", "entry"]))
)
def test_cut_keeps_the_first_entry_and_scores_the_entire_path(key):
    name, model, _ = key
    (run,) = trials("cuts", key)
    rows = trials("paths", key)
    play = json.loads((ROOT / f"examples/{name}.json").read_text())
    (runner,) = play["players"].values()
    assert float(run["obstacle_m"]) > 0.6
    assert float(run["velocity_error"]) <= 0.1
    assert float(run["entry_speed_m_s"]) == pytest.approx(
        np.linalg.norm(runner["velocity_m_s"]), abs=0.1
    )
    assert [int(r["tick"]) for r in rows] == list(range(331))
    xy = np.array([[float(r["x_m"]), float(r["y_m"])] for r in rows])
    np.testing.assert_allclose(xy[0], runner["xy_m"])
    assert rows[0] == trials("paths", (name, model, "jog"))[0] | {"pace": key[2]}
    clip, player, start = (1, 9, 118) if name == "square" else (10, 5, 135)
    with (ROOT / f"data/2_{clip}.csv").open() as stream:
        positions = {
            int(r["frame"]): [float(r["x"]), float(r["y"])]
            for r in csv.DictReader(stream)
            if r["id"] == str(player) and r["class"] != "disc"
        }
    track = np.array([positions[f] for f in range(start, start + 56)])
    gap = np.linalg.norm(xy[::6] - track, axis=1)
    assert int(run["worst_frame"]) == gap.argmax() + start
    for field, q in [("median_m", 50), ("p95_m", 95), ("worst_m", 100)]:
        assert float(run[field]) == pytest.approx(np.percentile(gap, q), abs=1e-6)
    if name == "square":
        assert start + xy[::6, 0].argmax() == int(run["peak_frame"])
        assert float(run["p95_m"]) > 1.50
        assert run["trajectory_pass"] == "False"


def test_locked_left_toe_moves_during_the_first_u9_plant():
    key = ("square", "learned", "jog")
    a, b = trials("paths", key)[16:18]
    assert a["lock_left"] == b["lock_left"] == "True"
    (plant,) = [
        r
        for r in trials("locks", key)
        if r["side"] == "left" and r["step_tick"] == "17"
    ]
    assert float(plant["step_m"]) > 0.035
    assert float(plant["step_from_y"]) == pytest.approx(0.02, abs=1e-4)
    assert float(plant["step_to_y"]) == pytest.approx(0.02, abs=1e-4)
    assert float(plant["blend_step_m"]) == pytest.approx(
        float(plant["step_m"]), abs=0.001
    )
    assert float(plant["input_step_m"]) < 0.03
