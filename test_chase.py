"""Regression plays for the three runners outside the left camera during O12's pass."""

import csv
import json

import numpy as np
import pytest

from chase_camera import (
    PLAY, camera_offset, comparison_rows, edge_choices, edge_trials, excursion, journeys,
)
from chase_orders import chase_reference, repeat_order
from team_sightlines import read
from track_clock import ROOT, runners


def test_chase_uses_a_paired_departure_and_return_and_keeps_the_original_track():
    assert camera_offset() == -22
    assert list(journeys()) == [(1, (49, 220)), (4, (132, 203)), (6, (130, 201)), (9, (49, 220))]
    xy = runners(2)[:, :, :2]
    original = xy.copy()
    (_, squad, _, _), rows = chase_reference()
    with (ROOT / "examples/chase-reference.csv").open() as saved:
        reference = list(csv.DictReader(saved))
    assert len(rows) == len(reference) == 45
    for r, s in zip(rows, reference, strict=True):
        assert {k: float(v) for k, v in s.items()} == pytest.approx(r)
        p, t = r["id"], r["frame"]
        assert 136 <= t <= 150 and p in {1, 4, 6}
        np.testing.assert_allclose([r["originalX"], r["originalY"]], xy[t, p - 1])
        np.testing.assert_allclose([r["x"], r["y"]], squad[t - 136, p - 1])
    for p, (start, end) in journeys():
        shift = excursion(xy[:, p - 1], (start, end))
        np.testing.assert_allclose(shift[:start + 1], 0)
        np.testing.assert_allclose(shift[end:], 0)
        if p == PLAY["control"]:
            np.testing.assert_array_equal(squad[:, p - 1], original[136:152, p - 1])
    np.testing.assert_array_equal(xy, original)
    with pytest.raises(ValueError, match="Missing edge"):
        excursion(xy[:, 0], (-1, 10))


def test_disjoint_runners_photos_and_opposite_result_on_o9():
    scout = np.concatenate([read("pursuit"), read("check")])
    held = read("pursuit-check")
    rows = list(comparison_rows(scout, held))
    for p, _ in journeys():
        data = [r for r in rows if r["id"] == p and r["model"] == "soccer" and r["lens"] == "fixed"]
        frame_set = {r["video"] for r in data if r["batch"] == "scout"}
        assert frame_set.isdisjoint({r["video"] for r in data if r["batch"] == "between"})
        play = [r for r in data if r["batch"] == "between" and r["during"]]
        assert len(play) == 8
        raw, doubled = np.median(np.abs([[r["raw"], r["doubled"]] for r in play]), axis=0)
        if p == 9:
            assert abs(data[0]["gain"]) < 0.02
            assert doubled > raw + 10
        else:
            assert 0.8 < data[0]["gain"] < 1.1
            assert raw > 1 and doubled < 0.1
    with pytest.raises(ValueError, match="Reused pursuit frame"):
        list(comparison_rows(scout, scout))


def test_edge_timing_tests_include_the_large_changes_in_velocity():
    trials = list(edge_trials(read("pursuit-check")))
    for actor in PLAY["leavesAndReturns"]:
        rows = [r for r in trials if r["id"] == actor["id"] and r["span"] == "pass"]
        assert [(r["first"], r["last"]) for r in rows] == edge_choices(actor)
        assert {r["count"] for r in rows} == {8}
        assert sum(r["nominal"] for r in rows) == 1
        assert all(r["median"] < r["published"] for r in rows)
        assert max(r["spread"] for r in rows) > 0.20
        assert min(r["exitVelocityChange"] for r in rows) > 2


def test_repeated_orders_hold_the_same_intent_between_roster_samples():
    plays = json.loads((ROOT / "examples/facing.json").read_text())
    plan = next(p for p in plays if p["clip"] == 2 and p["number"] == 4)
    [test] = json.loads((ROOT / "examples/chase.json").read_text())
    for old, new in zip(plan["orders"], test["orders"], strict=True):
        if old["id"] not in (1, 4, 6):
            assert repeat_order(old) == new
        with pytest.raises(ValueError, match="every tenth"):
            repeat_order(new)
