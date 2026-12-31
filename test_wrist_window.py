"""Regression cases for O9 reaching toward the near sideline."""

import json
from itertools import product

import numpy as np
import pytest

from reception_body import VARIANTS
from reception_cut import DELAY, PAN, RELEASE
from reception_flight import PANS, PLAY, RATE, RIGHT_VIEWS, ROOT
from reception_review import approach, visible_wrists
from wrist_window import comparison, hand_marks, hand_rays, relative_reach, simulated


@pytest.fixture(scope="module")
def trials():
    return list(relative_reach())


def test_only_shared_disc_and_wrist_frames_enter_depth(trials):
    keys = {(r["source"], r["pan"], r["delay"], r["threshold"], r["video"], r["model"], r["offset"])
            for r in trials}
    assert len(keys) == len(trials)
    for source, pan, delay, grey in product(RIGHT_VIEWS, PANS, (2240, 2241, 2242), (142, 165)):
        for n in range(433, 440):
            observed = {k[-2:] for k in keys if k[:5] == (source, pan, delay, grey, n)}
            expected = set()
            f = 2*n + delay
            if n >= 434 and PLAY["first"] <= f <= PLAY["reference"]:
                expected.update(VARIANTS)
                if n in hand_marks("right") and f in hand_marks("high"):
                    expected.add(("manual", None))
            assert observed == expected
    for row in trials:
        assert row["frame"] == 2*row["video"] + row["delay"]
        assert row["t"] == (row["video"] - RELEASE) * RATE
        assert abs(row["rightLead"]) <= row["between"] <= row["left"] + row["right"]
        for key in ("leftRay", "rightRay", "discRay"):
            assert 0 <= row[key] < np.inf


def test_same_photographs_can_reverse_which_wrist_is_closer(trials):
    card = comparison(trials)
    assert (card["video"], card["frame"]) == (438, 3117)
    assert card["models"]["rightNearer"] == card["models"]["trials"] == 144
    assert card["models"]["low"] > .32
    assert card["models"]["high"] > .83
    data = card["estimates"]["broadcast"]
    a, b = data[142], data[165]
    assert a["between"] == b["between"] == pytest.approx(.21779, abs=.0001)
    assert .055 < a["left"] - a["right"] < .057
    assert .077 < b["right"] - b["left"] < .079
    assert .226 < data["separation"] < .228
    assert max(a["discRay"], b["discRay"]) < .04
    assert max(a["leftRay"], a["rightRay"]) < .01
    for hz in (120, 240):
        assert data[hz]["between"] == pytest.approx(.503, abs=1e-6)
        assert .176 < data[hz]["right"] - data[hz]["left"] < .180
    sample = json.loads((ROOT / "examples/wrist-window.json").read_text(encoding="utf8"))
    assert sample["video"] == card["video"] and sample["frame"] == card["frame"]
    for group, rates in card["estimates"].items():
        for key, value in rates.items():
            assert sample["estimates"][group][str(key)] == pytest.approx(value, abs=1e-7)


def test_camera_rays_are_independent_of_the_other_shutter():
    rays = list(hand_rays())
    for hz in (120, 240):
        _, end, _ = approach("broadcast", hz)
        with pytest.raises(ValueError):
            simulated(hz, end + 1/hz)
        for r in visible_wrists("broadcast", hz):
            matched = [s for s in rays if s["source"] == "lines" and s["hz"] == hz
                       and s["side"] == r["camera"] and s["frame"] == r["frame"]
                       and s["delay"] in (None, DELAY) and s["pan"] in (None, PAN)]
            assert len(matched) == 2
            for s in matched:
                assert s["miss"] == pytest.approx(r[s["hand"]], abs=1e-9)
                assert s["t"] <= end
    left = [r for r in rays if r["side"] == "high" and r["frame"] == 3110 and r["hand"] == "left"]
    assert len(left) == 36
    assert .16 < min(r["miss"] for r in left) < .17
    assert .09 < max(r["miss"] for r in rays if r["side"] == "high" and r["frame"] == 3117) < .10
