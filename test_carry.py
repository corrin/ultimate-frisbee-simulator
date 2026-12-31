import csv
import json
from collections import Counter

import numpy as np
import pytest

from carry_camera import hip_checks, pose_rows, reference, route_errors, shoe_rows
from fit_cuts import cut_trials
from pivot_approach import LEAD, THROWER, return_check
from registered_cuts import player_clock
from track_clock import ROOT


def test_handler_camera_comparisons_retain_all_offsets():
    rows = [r for r in pose_rows() if 367 <= r["video"] <= 397]
    assert Counter(r["view"] for r in rows) == {"feet": 31, "lines": 31}
    assert min(r["minMiss"] for r in rows) > 0.10
    assert all(r["minMiss"] <= min(r["body7"], r["soccer"]) <= r["maxMiss"] for r in rows)
    with pytest.raises(ValueError, match="exposure"):
        hip_checks(reference()([366, 367]), [366, 366])
    shoes = [r for r in shoe_rows() if r["step"] == 4]
    assert len(shoes) == 3
    assert all(4.42 < r["travel"] < 4.57 for r in shoes)
    assert min(r["low"] for r in shoes) < 4 and max(r["high"] for r in shoes) > 5


def test_running_control_and_all_carries_have_a_result():
    with (ROOT / "reports/carry.csv").open() as f:
        rows = list(csv.DictReader(f))
    by_case = Counter((int(r["video"]), int(r["hz"])) for r in rows)
    assert by_case == {(v, hz): 11 for v in range(362, 368) for hz in (120, 240)}
    assert len(set((r["video"], r["hz"], r["call"]) for r in rows)) == len(rows)
    for r in rows:
        assert not r["exitSpeed"] and not r["spin"]
        if r["call"] == "free":
            assert not r["reason"]
            assert max(float(r[k]) for k in ("peakTicks", "peakTags")) < 0.019
            assert float(r["rolling"]) < 0.221
        else:
            assert r["reason"]
        if r["call"] == "swing":
            assert float(r["airborne"]) <= float(r["drag"]) < float(r["breach"])
            assert float(r["firstChange"]) > float(r["airborne"])
            assert float(r["end"]) > 1.98
        if r["call"] in ("brake0", "brake1"):
            assert r["reason"] == "Review carry transition"
            assert float(r["jump"]) > 0.18 and float(r["grip"]) > 2.70


def test_running_error_detects_a_missed_tick_between_two_good_tags():
    for hz in (120, 240):
        t = np.arange(hz + 1) / hz
        xy = reference()(367 + 30 * t)
        xy[1, 0] += 0.11
        stats = route_errors(367, hz, xy)
        assert stats["peakTags"] < 1e-8
        assert stats["between"] < 1e-8
        assert stats["rolling"] == pytest.approx(1.1)
        assert stats["breach"] == pytest.approx(1 / hz)


def test_return_keeps_the_camera_clock_and_exposes_a_faster_rolling_miss():
    clock, squad, _, _ = player_clock(5, 2, LEAD)
    histories = json.loads((ROOT / "reports/pivot-approach.json").read_text())
    selected, = [r for r in histories if r["id"] == THROWER and r["chosen"]]
    assert selected["release"] == 52 / 120
    old = json.loads((ROOT / "examples/unsupported-step.json").read_text())["order"]
    plan = json.loads((ROOT / "examples/pivot-approach.json").read_text())
    thrower, = [p for p in plan["orders"] if p["id"] == THROWER]
    assert thrower["start"][2:] == old["start"][2:]
    with cut_trials() as run:
        for trial in selected["trials"]:
            hz = trial["hz"]
            fault = run(dict(old, verify=True, rate=hz, hold=2))["interrupted"]
            assert fault["blocked"] == "Review carry transition"
            check, _, _, end = return_check(clock, squad[:, THROWER - 1], hz, len(thrower["cuts"]))
            cue = dict(thrower, verify=True, rate=hz, hold=LEAD)
            result = run(dict(cue, releaseAt=selected["release"]))
            assert not result.get("interrupted")
            gap, pace, rolling = check(result["path"])
            assert max(gap) == pytest.approx(trial["worst"])
            assert max(pace) < 0.5 < max(rolling)
            assert max(rolling) == pytest.approx(trial["rolling"])
            assert end[rolling.argmax()] == pytest.approx(0.45)
            later = run(cue)
            assert not later.get("interrupted")
            assert max(check(later["path"])[2]) > 0.59
