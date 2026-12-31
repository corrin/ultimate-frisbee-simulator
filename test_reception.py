"""Regressions for the two cameras, free throw and disputed O9 reception."""

import json
import subprocess

import numpy as np
import pytest

from camera_flight import ROOT, camera
from reception_body import AIR, TEST, VIDEO, airborne_cut, arms, cuts, runner_check
from reception_check import broadcast_view
from reception_clock import clock_range
from reception_cut import DELAY, PAN, jump_line
from reception_flight import checks, disc_check, plates, registration, rig
from reception_pair import combined
from reception_review import PINCERS, VIEWS, approach, camera_card, clear_approach, run_up, table, visible_wrists


def test_positive_gap_needs_two_clear_moving_tests_or_a_full_rim_recheck():
    row = dict(gap="0.0088", three="False", ipc="False", tight="False", additive="False",
               parts="0", clear="0")
    assert clear_approach(row)
    extra = dict(row, additive="True", parts="48", clear="48")
    assert clear_approach(extra)
    for bad in (dict(row, additive="True"), dict(row, gap="0"), dict(row, gap="inf"),
                dict(extra, tight="True"), dict(extra, clear="32"), dict(extra, ipc="True"),
                dict(extra, parts="0", clear="0"), dict(extra, three="True")):
        assert not clear_approach(bad)


def test_independent_clocks_and_registration():
    assert clock_range() == [2240, 2241, 2242]
    sightings = list(runner_check())
    assert {row["id"] for row in sightings} == {1, 13, 14, "all"}
    for player in (1, 13, 14, "all"):
        for model in ("rtmw", "vitpose", "body7"):
            matches = [s for s in sightings if s["id"] == player and s["model"] == model]
            assert max(matches, key=lambda s: s["spread"])["delay"] == 2241
    frames = registration()
    assert len(frames) == 68
    np.testing.assert_array_equal(frames[3117], np.eye(3))
    for grey in (142, 165):
        observed, disc = plates(grey)
        np.testing.assert_array_equal(observed, np.arange(3108, 3118))
        assert disc.shape == (10, 2)
    calibrated = [r for r in checks() if r["source"] == "lines" and r["pan"] == PAN]
    bottle = {r["ties"]: r["height"] for r in calibrated if r["item"] == "bottle"}
    assert bottle[False] < -.3 and 0 < bottle[True] < .02
    assert all(.10 < r["maxLine"] < .11 for r in calibrated if r["ties"])


def test_two_views_constrain_a_throw_without_giving_it_a_late_target():
    view = combined("lines", 142)
    frames, n, _, rays, paired, xyz = broadcast_view("lines", PAN, 142, DELAY)
    assert n.tolist() == list(np.arange(433.5, 438.5, .5))
    assert len(frames) == len(rays) == 10 and sum(paired) == len(xyz) == 5
    np.testing.assert_array_equal(view.exposure[-10:], n)
    np.testing.assert_array_equal(view.direction[-10:], rays)
    assert not view.shadows[-10:].any()
    assert sum(view.exposure[-10:] <= 435) == 4
    assert not np.any(view.shadows[view.exposure > 435])
    assert len(view.exposure[view.exposure > 435]) == 9
    assert len(view.video[view.video > 435]) == 3
    assert not np.any(view.points > 435)
    for grey in (142, 165):
        for delay in clock_range():
            for hz in (120, 240):
                observed = list(disc_check("lines", PAN, delay, grey, hz))
                assert all(2 * r["video"] + delay == r["broadcast"] for r in observed)
                assert all(r["video"].is_integer() for r in observed if "x" in r)


def test_video_hip_speed_excludes_the_two_airborne_track_times():
    centre, site, speed, line = jump_line("lines", "body7")
    assert sum(AIR & ~TEST) == 11
    np.testing.assert_array_equal(VIDEO[TEST], [438, 441])
    changed = centre.copy()
    changed[TEST | ~AIR] = np.nan
    (same, velocity), estimates = airborne_cut(changed)
    np.testing.assert_array_equal([site, speed], [same, velocity])
    np.testing.assert_array_equal(estimates, line)
    assert np.linalg.norm(speed) == pytest.approx(4.64022, abs=.001)
    changed[VIDEO == 440] = np.nan
    with pytest.raises(ValueError, match="hip"):
        airborne_cut(changed)
    trials = [s for s in cuts() if s["model"] == "body7"]
    assert len(trials) == 54
    assert max(r["check438"] for r in trials) < .053
    assert max(r["check441"] for r in trials) < .090
    assert min(r["file438"] for r in trials) > 1
    assert min(r["file441"] for r in trials) > .9


def test_manual_hand_checks_are_separate_from_the_hip_track():
    all_arms = list(arms())
    for model in ("soccer", "body7", "rtmw", "vitpose"):
        rows = [r for r in all_arms if r["model"] == model]
        assert len(rows) == 13 * 3 * 2
        left = [r["miss"] for r in rows if r["part"] == "Left Wrist"]
        assert all(np.isfinite(left))
        if model == "vitpose":
            assert max(left) < .113 and np.median(left) < .065
        if model == "soccer":
            assert np.median(left) > .7


@pytest.mark.parametrize("group", VIEWS)
def test_second_camera_measures_the_replayed_throw_at_both_rates(group):
    card = camera_card(group)
    saved = json.loads((ROOT / "examples/reception-review.json").read_text())[group]
    for hz in (120, 240):
        _, through, stop = approach(group, hz)
        if group in PINCERS:
            assert through == pytest.approx(170 / 120)
            assert card[hz]["leftGap"] == card[hz]["rightGap"] == 0
            if group == "pincer-feet":
                assert card[hz]["envelope"][0] == [0, 12]
                assert card[hz]["envelope"][-1] == [int(stop["tick"]), 9]
                assert card[hz]["capsuleAt"] == 0
            else:
                assert card[hz]["capsuleAt"] == card[hz]["at"]
        else:
            assert through == pytest.approx(169 / 120 - 1 / hz)
            assert card[hz]["capsuleAt"] <= through and card[hz]["capsules"] == hz // 60
            assert card[hz]["leftGap"] > 0 and card[hz]["rightGap"] == 0
        assert float(stop["t"]) == pytest.approx(through + 1 / hz)
        assert card[hz]["speed"] > 7
        assert card[hz]["shift"] > .15
        assert card[hz]["highHeld"] < .09
        assert card[hz]["rightHeld"] < .10
        assert .31 < card[hz]["stereo"] < .36
        assert card[hz]["runner"] < .10
        expected = saved[str(hz)]
        assert set(expected) == set(card[hz])
        for key, value in card[hz].items():
            if isinstance(value, (list, str)):
                assert expected[key] == value
            else:
                assert expected[key] == pytest.approx(value, abs=1e-7)
        flight = list(run_up(group, hz))
        assert sum(r["used"] for r in flight) == 4
        hips = jump_line(VIEWS[group], "body7")[0]
        paired = [r for r in flight if "runner" in r]
        assert [r["video"] for r in paired] == [434, 435, 436, 437, 438]
        positions = approach(group, hz)[0]["runner"]
        for r in paired:
            where, = hips[VIDEO == r["video"]]
            gap = np.linalg.norm(positions(r["t"]) - where[:2])
            assert r["runner"] == pytest.approx(gap, abs=1e-8)
        assert all(r["t"] <= through for r in flight)
        visible = list(visible_wrists(group, hz))
        assert len(visible) == (10 if through < 1.401 else 11)
        assert {r["camera"] for r in visible} == {"right", "high"}
        assert all(r["t"] <= through for r in visible)
        assert max(r["video"] for r in visible) == (438.5 if through < 1.401 else 439)
        assert max(r["left"] for r in visible) > .15
    rows = table(group + "-rim-reach")
    points = [[float(row[k]) for k in ("x", "height", "y")] for row in rows[::23]]
    filmed = subprocess.run(
        ["node", "--input-type=module", "-e", """
        import { readFileSync } from "node:fs"
        import { fieldPixels } from "./play/field-view.js"
        import { receptionView } from "./play/reception-view.js"
        const [group, positions] = JSON.parse(readFileSync(0, "utf8"))
        const { high, right } = receptionView(group, 240, 397)
        console.log(JSON.stringify([high, right].map(c => positions.map(p => fieldPixels(c,p)))))
        """], input=json.dumps([group, points]), text=True, cwd=ROOT, check=True, capture_output=True,
    )
    for image, (film, _) in zip(json.loads(filmed.stdout), rig(VIEWS[group], PAN), strict=True):
        project, _ = camera(film)
        expected = project([[x, y, -h] for x, h, y in points])
        np.testing.assert_allclose(image, expected, atol=.001, rtol=0)
