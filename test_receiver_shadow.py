import csv
import json

import numpy as np
import pytest
from playwright.sync_api import sync_playwright

from receiver_shadow import FILM, ROOT, RUNNERS, calibrations, camera_start, track_frame


def test_o10_approach_and_receiver_drill_have_separate_controls_offline():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome", headless=True)
        page = browser.new_page()
        page.set_default_timeout(120000)
        errors = []
        page.on("pageerror", lambda err: errors.append(str(err)))
        page.context.set_offline(True)
        page.goto((ROOT / "Play.html").as_uri() + "#read")
        page.wait_for_function(
            "document.querySelector('#readStatus').textContent.match(/Simulated|Cannot run/)"
        )
        assert not errors
        assert page.locator("#receiverStart").count() == 1
        assert page.input_value("#readModeChoice") == "airborne"
        assert page.input_value("#readPassChoice") == "2-4"
        assert page.input_value("#readAirFrame") == "141"
        assert page.input_value("#readPlayer") == "9"
        with (ROOT / "reports/airborne-receivers.csv").open() as report:
            trial = next(r for r in csv.DictReader(report) if (
                r["clip"], r["frame"], r["flight"], r["hz"], r["policy"]
            ) == ("2", "141", "forehand", "120", "left"))
        assert trial["reason"] == "Planted foot moved" and trial["support"] == "9"
        assert trial["supportSide"] == "R"
        assert float(trial["supportSlip"]) == pytest.approx(.17364, abs=.00001)
        assert float(trial["through"]) == 0.6 < float(trial["stopped"]) == .7
        assert f'O9 is {float(trial["receiverEnd"]):.2f} m' in page.inner_text("#readVerdict")
        assert "Review foot support for O9 (17.4 cm)" in page.inner_text("#readEnd")
        assert page.is_hidden("#seeTag")
        assert page.is_hidden("#readMovie")
        assert page.locator("#ufaFootage").count() == 0
        pulses = page.locator("#readPulses button")
        assert pulses.count() == 12
        assert page.locator("#readLog tr").count() == pulses.count()
        with page.expect_download() as download:
            page.click("#readStartSave")
        with download.value.path().open(newline="") as stream:
            rows = list(csv.DictReader(stream))
        assert len(rows) == 15
        assert [int(row["id"]) for row in rows[:-1]] == list(range(1, 15))
        assert rows[-1]["player"] == "disc"
        page.select_option("#readModeChoice", "regular")
        assert page.input_value("#readStartO10") == "positions"
        page.click("#readRun")
        page.wait_for_function(
            "document.querySelector('#readStatus').textContent.match(/Simulated|Cannot run/)"
        )
        assert "D8 and O14" in page.inner_text("#readEnd")
        assert "stopped" in page.inner_text("#receiverError")
        assert page.is_visible("#seeTag") and page.is_disabled("#seeTag")
        assert page.is_enabled("#readEye") and page.is_enabled("#readSave")
        assert page.locator("#readPulses button").count() == 3
        assert page.locator(".head-site").count() == 9
        assert page.locator(".tag-site").count() == 0
        assert page.input_value("#readPlayer") == "10"
        assert not errors
        browser.close()


def test_receiver_approach_rejects_a_post_boundary_image():
    starts = json.loads((ROOT / "examples/o10-starts.json").read_text())
    marks = RUNNERS["clear"]["10"]
    assert list(range(282, 297, 3)) == [r[0] for r in marks[:5]]
    dt = FILM["rate"][1] / FILM["rate"][0]
    elapsed = (track_frame(297) - FILM["calibration"]["track"]) / 10
    assert all((294 - n) * dt < elapsed for n in FILM["release"])
    assert (297 - FILM["calibration"]["frame"]) * dt > elapsed
    for view, p, s in calibrations():
        estimate = camera_start(marks[:5], p, s)
        assert set(estimate) == {"x", "y", "vx", "vy"}
        for key, value in estimate.items():
            assert starts[view][key] == pytest.approx(value, abs=1e-7)
    with pytest.raises(ValueError, match="earlier images"):
        camera_start(marks[1:6], p, s)
    with pytest.raises(ValueError, match="matching"):
        track_frame(298)


def test_receiver_marks_separate_the_jump_from_the_clear_approach():
    with (ROOT / "reports/receiver-shadow.csv").open() as stream:
        scores = list(csv.DictReader(stream))
    assert len({r["camera"] for r in scores}) == 9
    for player in [9, 10]:
        first = [r[0] for r in RUNNERS["clear"][str(player)]]
        overlaps = [r[0] for r in RUNNERS["overlaps"]]
        assert sorted(first + overlaps + RUNNERS["missing"][str(player)]) == list(
            range(282, 349, 3)
        )
        rows = [r for r in scores if int(r["id"]) == player]
        assert all((r["clear"] == "True") == (int(r["video"]) <= 321) for r in rows)
        tag = [r for r in rows if r["video"] == "333"]
        assert len(tag) == 27 and all(r["frame"] == "37" for r in tag)
        assert {r["tipU"] for r in tag} == {"1471", "1486", "1495"}
        for r in tag:
            assert not r["trackFootGap_px"]
            assert float(r["maxHeadXY"]) < 1.11
            assert float(r["toTrackXY"]) > 1.9
            assert float(r["corner_m"]) > 0
        assert all(np.isfinite(float(r["height"])) for r in rows)
        assert all(not r["discHeight"] for r in rows if int(r["video"]) >= 336)


def test_receiver_starts_hold_the_other_thirteen_players_and_flights_constant():
    with (ROOT / "reports/paired-read.csv").open() as stream:
        reference = {
            (r["type"], r["strategy"], r["hz"]): r for r in csv.DictReader(stream)
        }
    with (ROOT / "reports/receiver-starts.csv").open() as stream:
        trials = list(csv.DictReader(stream))
    views = json.loads((ROOT / "examples/o10-starts.json").read_text())
    variants = {("positions", "fixed"), ("trackLine", "fixed")}
    variants.update((m, view) for m in ("head", "motion", "both") for view in views)
    assert len(trials) == 232
    for flight in ("forehand", "backhand"):
        for policy in ("coast", "left"):
            for hz in ("120", "240"):
                ref = reference[flight, policy, hz]
                group = {
                    (r["method"], r["view"]): r
                    for r in trials
                    if (r["flight"], r["policy"], r["hz"]) == (flight, policy, hz)
                }
                assert set(group) == variants
                base = group["positions", "fixed"]
                for key, value in ref.items():
                    if key not in {"strategy", "type"}:
                        assert base[key] == value
                for r in group.values():
                    assert float(r["velocityMiss"]) < 1e-10
                    assert r["clearFrames"] == "0"
                    assert float(r["through"]) == 0.2
                    assert r["contactPair"] == "8 14"
                    assert r["reason"] == "Body intersection"
                    stop = 25 / 120 if hz == "120" else 51 / 240
                    assert float(r["contact"]) == pytest.approx(stop)
                    assert float(r["through"]) < stop
                    assert all(np.isfinite(float(r[k])) for k in ("gapError", "path", "o10Position"))
                    assert r["d9Position"] == ref["d9Position"]
                    assert not any(
                        r[k]
                        for k in (
                            "endX",
                            "endY",
                            "headGap",
                            "headSameView",
                            "trackGap",
                            "displacementGap",
                            "displacementSameView",
                            "shift",
                            "ground",
                            "touch",
                        )
                    )
                    assert r["o10Pursue"] == "0" and not r["o10FirstMove"]
