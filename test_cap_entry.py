import csv
from collections import defaultdict

import numpy as np
import pytest

from cap_entry import (
    DT,
    FILM,
    FRAMES,
    REPORT,
    THRESHOLDS,
    approach_times,
    caps,
    opening,
)


def test_only_preceding_caps_and_positions_enter_the_velocity_check():
    start, points, velocities = opening()
    np.testing.assert_allclose(points[-1], [52.58, 25.56])
    assert start == 118 and set(velocities) == {"locked", "two", "three"}
    np.testing.assert_allclose(velocities["locked"], 2 * (points[-1] - points[-6]))
    np.testing.assert_allclose(velocities["two"], [3.4, 0.9])
    np.testing.assert_allclose(velocities["three"], [3.6, 1.45])
    for shift in (-3, 0, 3):
        assert approach_times(np.array(FRAMES), start, shift).max() < 0
    with pytest.raises(ValueError, match="after"):
        approach_times(np.array([661]), start, -3)
    for threshold in THRESHOLDS:
        seen = {n: xy for n, *xy in caps(threshold)}
        assert set(seen) <= set(FRAMES)
        for n, u, v in FILM["cap"]:
            if n in seen:
                assert np.linalg.norm(np.subtract(seen[n], [u, v])) < 1.5
    assert 659 not in caps(106)[:, 0]


def test_every_scored_cap_window_keeps_the_three_requests_and_two_retrospective_controls():
    with (REPORT / "cap-entry.csv").open() as f:
        rows = list(csv.DictReader(f))
    assert len(rows) == 567
    trials = defaultdict(dict)
    for row in rows:
        if int(row["samples"]) < 6:
            assert row["status"] == "few images" and not row["error"]
            continue
        if row["method"] == "positions":
            assert float(row["window"]) == 1
            continue
        key = tuple(row[k] for k in ("threshold", "shift", "height", "window"))
        trials[key][row["method"]] = float(row["error"])
    assert len(trials) == 102
    for errors in trials.values():
        assert set(errors) == {"two", "three", "locked", "adjacent", "export"}
        assert 29 < errors["three"] < min(errors[k] for k in errors if k != "three")


def test_early_cap_discrepancy_survives_perturbations_and_is_absent_in_neighbours():
    with (REPORT / "cap-neighbours.csv").open() as f:
        first = [r for r in csv.DictReader(f) if r["frame"] == "603"]
    assert len(first) == 54
    for r in first:
        u = float(r["missU"])
        if r["id"] == "9":
            assert u > 75
        else:
            assert abs(u) < 40
    with (REPORT / "cap-approach.csv").open() as f:
        windows = defaultdict(dict)
        for r in csv.DictReader(f):
            windows[r["omit"], r["shift"]][int(r["frame"])] = r
    assert len(windows) == 12
    for marks in windows.values():
        assert max(marks) == 612
        early, late = marks[564], marks[612]
        assert (float(late["minX"]) - float(early["maxX"])) / (48 * DT) > 4.3
        assert (float(late["trackX"]) - float(early["trackX"])) / (48 * DT) < 2.2
