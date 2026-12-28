import csv
import json
from collections import Counter

import numpy as np
import pytest
from pettingzoo.test import parallel_api_test
from playwright.sync_api import sync_playwright

from replay import DATA, ROOT, Replay, match, sight, tracked, verify_events


def bundled(name="Ultimate.html"):
    text = (ROOT / name).read_text(encoding="utf8")
    return json.loads(text.split("const data=", 1)[1].split(";\n", 1)[0])


def test_source_to_mujoco_to_browser():
    clips = bundled()["clips"]
    offline = bundled("Tracking.html")
    assert offline["match"] == [] and offline["clips"] == clips
    assert len(clips) == 20
    count = 0
    for n, clip in enumerate(clips, 1):
        assert tracked(n) == clip
        with (DATA / f"2_{n}.csv").open() as src:
            rows = csv.DictReader(src)
            for frame, (coords, holder, masks, angles) in enumerate(clip["frames"]):
                count += 1
                for i in range(15):
                    r = next(rows)
                    assert (int(r["frame"]), int(r["id"])) == (frame, i + 1)
                    assert [float(r["x"]), float(r["y"])] == coords[2 * i : 2 * i + 2]
                    assert (r["holder"] == "True") == (holder == i)
                    if i < 14:
                        assert masks[i] & (1 << i)
                        assert clip["roles"][i] == int(r["class"] == "offense")
                assert len(masks) == len(angles) == 14
            assert next(rows, None) is None
    assert count == 5728


def test_match_each_throw_and_score():
    games = bundled()["match"]
    assert games == match()
    data = json.loads((DATA / "events.json").read_text())["data"]
    assert len(games) == 50
    assert [games[i]["score"] for i in (9, 23, 34, 49)] == [
        [6, 3],
        [10, 12],
        [15, 17],
        [21, 25],
    ]
    for side, name in enumerate(("awayEvents", "homeEvents")):
        official = [e for e in data[name] if "thrower" in e]
        rendered = [t for g in games for t in g["throws"] if t[0] == side]
        assert len(rendered) == len(official)
        for e, (_, kind, thrower, receiver, coords) in zip(official, rendered):
            assert (kind, thrower, receiver) == (
                e["type"],
                e["thrower"],
                e.get("receiver", ""),
            )
            dest = "receiver" if receiver else "turnover"
            assert coords == [
                e[k] for k in ("throwerY", "throwerX", dest + "Y", dest + "X")
            ]
    assert Counter(t[1] for g in games for t in g["throws"]) == {
        18: 468,
        19: 46,
        22: 31,
    }


def test_parallel():
    parallel_api_test(Replay(4), num_cycles=82)


def test_actions_are_atomic_and_observations_private():
    env = Replay(4)
    first, _ = env.reset()
    expected = first["p1"].copy()
    first["p1"][:] = 99
    act = {agent: [0.0] for agent in env.agents}
    for invalid in ({}, {**act, "p1": [np.nan]}, {**act, "p1": [4.0]}):
        with pytest.raises(ValueError):
            env.step(invalid)
        assert env.frame == 0
    np.testing.assert_equal(env.step(act)[0]["p1"], expected)
    while env.agents:
        env.step(act)
    with pytest.raises(RuntimeError):
        env.step({})


def test_unreviewed_event_data_is_rejected():
    with pytest.raises(ValueError, match="snapshot"):
        verify_events(b'{"data":{}}')


def test_occlusion_and_hidden_motion():
    points = np.array([[0.0, 0.0], [1.0, 0.0], [3.0, 0.0], [-1.0, 0.0]])
    assert sight(points, np.zeros(4))[0].tolist() == [True, True, False, False]
    a, b = Replay(4), Replay(4)
    for env in (a, b):
        env.xy[:, 0] = [20, 20]
        env.xy[:, 1] = [10, 20]
        env.xy[:, 2:14] = [15, 10]
    b.xy[:4, 1] = [8, 20]
    b.xy[4:, 1] = [25, 20]
    a.reset()
    b.reset()
    for frame in range(1, 7):
        act = {p: [0.0] for p in a.agents}
        x = a.step(act)[0]["p1"]
        y = b.step(dict(reversed(list(act.items()))))[0]["p1"]
        if frame < 6:
            np.testing.assert_equal(x, y)
        else:
            assert x[1, 2] == 0 and y[1, 2] == 1


def test_cutter_cannot_identify_a_hidden_disc_holder():
    a, b = Replay(4), Replay(4)
    for env, holder in ((a, 2), (b, 3)):
        env.xy[:, 0] = [20, 20]
        env.xy[:, 1] = [21, 20]
        env.xy[:, 2] = [24, 20]
        env.xy[:, 3] = [25, 20]
        env.xy[:, 4:14] = [15, 10]
        env.holders[:] = holder
        env.xy[:, 14] = env.xy[:, holder]
        env.xy[3:, 1] = [21, 22]
    np.testing.assert_equal(a.reset()[0]["p1"], b.reset()[0]["p1"])
    for frame in range(1, 6):
        actions = {p: [0.0] for p in a.agents}
        x, y = a.step(actions)[0]["p1"], b.step(actions)[0]["p1"]
        if frame < 5:
            np.testing.assert_equal(x, y)
            assert not x[2:4].any()
        else:
            assert x[2, 2] == y[2, 2] == 1
            assert x[2, 3] == 1 and y[2, 3] == 0
            assert not x[3].any() and not y[3].any()


def test_offline_chrome():
    errors = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome", headless=True)
        p = browser.new_page(offline=True)
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.goto((ROOT / "Tracking.html").as_uri())
        assert not p.locator("#events").is_visible()
        assert p.locator("[data-i]").count() == 14
        p.goto((ROOT / "Ultimate.html").as_uri())
        assert p.locator("[data-i]").count() == 14
        p.click("#play")
        p.wait_for_function("document.getElementById('seek').valueAsNumber>=3")
        p.click("#play")
        p.select_option("#eye", "0")
        assert 0 < p.locator("[data-i]").count() < 14
        p.click("#skip")
        p.click("#next")
        assert p.locator("#seek").input_value() == "1"
        p.click("#back")
        assert p.locator("#seek").input_value() == "0"
        p.click("#events")
        p.click('[data-n="23"]')
        assert "No throws" in p.inner_text("#detail")
        p.click('[data-n="49"]')
        p.select_option("#speed", "8")
        p.click("#play")
        p.wait_for_function("document.getElementById('seek').value==='8'")
        assert "OAK 21" in p.inner_text("#score") and "25 SLC" in p.inner_text("#score")
        p.set_viewport_size({"width": 390, "height": 844})
        for mode in ["events", "tracking"]:
            p.click("#" + mode)
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        browser.close()
    assert not errors
