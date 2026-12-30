"""Checks on photographed arms, alternate release times and the midfield pair."""

import csv
import json

import numpy as np
import pytest

from arc_fit import ROOT, shots
from cross_field import RIGS
from midfield_check import HEADS, camera_error, check_spacing, keypoints, measured_heads
from midfield_views import left_view
from release_clock import challenge_windup, compare_frames, launch_views, wrist_lines


def frames():
    return json.loads((ROOT / "reports/release-clock.json").read_text())


def test_throwers_and_marks_in_all_camera_searches():
    assert len(launch_views()) == 12546
    cases = frames()
    assert len(cases) == len({(r["clip"], r["number"], r["video"]) for r in cases}) == 33
    rows = list(compare_frames(cases))
    assert len(rows) == 6 * len(cases)
    chosen = {(r["clip"], r["number"], r["video"]): r for r in rows if r["chosen"]}
    assert len(chosen) == len(cases)
    earlier = chosen[2, 4, 395]
    trial = chosen[2, 4, 397]
    assert earlier["skipped"] == trial["skipped"] == 0
    assert abs(earlier["peak"] - trial["peak"]) < 0.001
    assert earlier["LWristMax"] < 0.18 < earlier["RWristMin"]
    assert trial["RWristMin"] > 0.24
    assert trial["height"] > earlier["height"] + 0.24
    assert chosen[5, 2, 409]["RWristMax"] < 0.14
    assert chosen[5, 4, 573]["gap"] > 1.55
    assert chosen[5, 4, 573]["RWristMax"] > 0.85
    for seq, n, marker in [((2, 4), 397, 8), ((5, 1), 264, 5), ((5, 2), 409, 9), ((5, 4), 573, 9)]:
        for _, directions in wrist_lines(seq, n, marker).values():
            assert directions.shape == (6, 3)
            np.testing.assert_allclose(np.linalg.norm(directions, axis=1), 1)
    with pytest.raises(ValueError, match="Missing view"):
        wrist_lines((2, 4), 397, 9)


def test_good_free_flight_can_miss_a_plate_still_in_the_windup():
    with shots() as (_, motor):
        rows = list(challenge_windup(frames(), motor))
    with (ROOT / "reports/release-windup.csv").open() as f:
        saved = list(csv.DictReader(f))
    assert len(saved) == len(rows)
    for row, previous in zip(rows, saved, strict=True):
        assert row["video"] == int(previous["video"])
        assert row["minimum"] == pytest.approx(float(previous["minimum"]), abs=1e-8)
    [counterexample] = [r for r in rows if r["launch"] == 569 and r["video"] == 570]
    assert counterexample["style"] == "forehand"
    assert not counterexample["ambiguous"]
    assert counterexample["peak"] < 0.085 and counterexample["minimum"] > 0.26


def test_two_views_of_d3_and_o5_can_disagree_with_the_centres():
    assert len(keypoints()) == 21624
    assert left_view(397) == 790
    assert measured_heads("field").shape == (len(HEADS), 2, 3)
    rows = list(check_spacing())
    assert len(rows) == len(HEADS) * len(RIGS) * 2 * 3 * 5
    for video in [402, 411]:
        subset = [r for r in rows if r["right"] == video]
        assert len(subset) == 120
        assert max(r["hipGap"] for r in subset) < 0.64
    opening = {r["model"]: r for r in rows if r["rig"] == "field" and
               r["offset"] == r["delay"] == 0 and r["right"] == 397}
    assert opening["soccer"]["hipGap"] < 0.42
    assert opening["body7"]["hipGap"] > 1.29
    assert opening["body7"]["head3"] > 1
    assert all((r["head3"] is None) == bool(r["delay"]) for r in rows)


def test_midfield_head_discrepancy_precedes_the_stop_at_both_rates():
    rows = list(camera_error())
    assert len(rows) == 11 * 2 * 2 * len(RIGS)
    assert min(r["right"] for r in rows) == 397
    assert max(r["right"] for r in rows) == 426
    for hz in [120, 240]:
        [d3] = [r for r in rows if r["right"] == 417 and r["id"] == 3 and
                r["hz"] == hz and r["rig"] == "field"]
        assert d3["leftRay"] > 0.32 and d3["rightRay"] > 0.21
        assert d3["distance"] == pytest.approx(0.542, abs=0.02)
