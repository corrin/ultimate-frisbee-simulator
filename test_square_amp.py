"""Regression evidence for U9 and the two Newton controls."""

import csv
import json
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent
PLAY = json.loads((ROOT / "examples/square.json").read_text())
U9 = PLAY["players"]["U9"]
CUT = json.loads((ROOT / "reports/m03/amp-location.json").read_text())
STRAIGHT = json.loads((ROOT / "reports/m03/amp-straight.json").read_text())
MIRROR = json.loads((ROOT / "reports/m03/amp-mirror.json").read_text())


def test_u9_uses_the_same_first_supported_entry_for_both_aims():
    assert CUT["seed"] == STRAIGHT["seed"] == 0
    for key in ("versions", "sha256", "entry"):
        assert CUT[key] == STRAIGHT[key] == MIRROR[key]
    assert CUT["speed_matches"] == STRAIGHT["speed_matches"]
    assert CUT["mirrored"] is STRAIGHT["mirrored"] is False
    assert MIRROR["mirrored"] is True
    assert MIRROR["speed_matches"][-1]["reset"] == 2580
    acceptable = [
        m["reset"]
        for m in CUT["speed_matches"]
        if abs(m["speed_m_s"] - np.linalg.norm(U9["velocity_m_s"])) <= 0.10
        and m["origin_error_m_s"] <= 0.10
        and m["support"]
        and all(
            p["part"] in {"left_foot", "right_foot"} and p["depth_m"] <= 0.010
            for p in m["support"]
        )
    ]
    assert acceptable == [2580]
    for trial in CUT, STRAIGHT, MIRROR:
        start = trial["samples"][0]
        assert start["support"] == trial["speed_matches"][-1]["support"]
        assert start["xy_m"] == U9["xy_m"]
        for key in "velocity_m_s", "origin_velocity_m_s":
            assert (
                np.linalg.norm(np.subtract(start[key][:2], U9["velocity_m_s"])) <= 0.10
            )


def test_u9_falls_after_the_second_aim_with_an_earlier_mirrored_failure():
    cue = round(30 * (PLAY["decisions"][1]["at_s"] - PLAY["start_s"]))
    for trial, tick, contacts in (
        (CUT, 59, {"left_lower_arm", "right_shin"}),
        (MIRROR, 35, {"left_shin"}),
        (STRAIGHT, 66, {"pelvis", "right_thigh"}),
    ):
        samples = trial["samples"]
        assert [r["tick"] for r in samples] == list(range(tick + 1))
        assert all(r["done"] == 0 for r in samples[:-1])
        for r in samples:
            expected = (
                samples[0]["target_m"]
                if trial is STRAIGHT
                else PLAY["decisions"][int(r["tick"] >= cue)]["target_m"]
            )
            assert r["target_m"] == expected
        assert samples[-1]["done"] == 1
        assert set(samples[-1]["ground_N"]) == contacts
    assert MIRROR["samples"][-1]["tick"] < cue < CUT["samples"][-1]["tick"]
    aim = PLAY["decisions"][0]["target_m"]
    assert CUT["samples"][0]["target_m"] == aim
    straight = np.subtract(STRAIGHT["samples"][0]["target_m"], U9["xy_m"])
    v = np.array(U9["velocity_m_s"])
    np.testing.assert_allclose(
        straight / np.linalg.norm(straight), v / np.linalg.norm(v)
    )
    np.testing.assert_allclose(
        np.linalg.norm(straight), np.linalg.norm(np.subtract(aim, U9["xy_m"]))
    )


def test_u9_compares_only_pre_contact_recording_frames():
    with (ROOT / "data/2_1.csv").open() as stream:
        track = {
            int(r["frame"]): [float(r["x"]), float(r["y"])]
            for r in csv.DictReader(stream)
            if r["id"] == "9"
        }
    for run, count, worst in ((CUT, 20, 3.509), (MIRROR, 12, 3.776)):
        errors = [
            np.linalg.norm(np.subtract(r["xy_m"], track[118 + r["tick"] // 3]))
            for r in run["samples"]
            if not r["done"] and r["tick"] % 3 == 0
        ]
        assert len(errors) == count
        assert np.argmax(errors) == 11
        assert abs(max(errors) - worst) < 0.001
