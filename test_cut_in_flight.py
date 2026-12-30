"""Compare script assignments on the same opening and camera launch."""

import csv
from collections import Counter
from pathlib import Path

import pytest
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).parent


def read(name):
    with (ROOT / "reports" / (name + ".csv")).open(encoding="utf8") as stream:
        return list(csv.DictReader(stream))


def trial(r):
    return (r["clip"], r["pass"], r["frame"], r["flight"], r["hz"])


def test_comparison_repeats_the_visual_control_and_checks_the_same_interval():
    control = {trial(r): r for r in read("airborne-slices") if r["policy"] == "left"}
    rows = read("cut-in-flight")
    traces = read("cut-in-flight-paths")
    assert len(rows) == 64
    assert Counter(map(trial, rows)) == {k: 4 for k in set(map(trial, rows))}
    for key in set(map(trial, rows)):
        by_role = {r["role"]: r for r in rows if trial(r) == key}
        assert set(by_role) == {"free", "receiver", "defender", "pair"}
        through = min(float(r["through"]) for r in by_role.values())
        assert all(float(r["common"]) == through for r in by_role.values())
        for field in (
            "receiver",
            "cleanStart",
            "status",
            "maxMiss",
            "through",
            "stopped",
            "contact",
            "touched",
            "receiverSight",
            "receiverMove",
        ):
            assert by_role["free"][field] == control[key][field]
        for role, r in by_role.items():
            assert r["cleanStart"] == "true"
            path = [s for s in traces if trial(s) == key and s["role"] == role]
            assert {s["id"] for s in path} == {r["receiver"], r["defender"]}
            assert len(path) == 2 * (round(10 * float(r["through"])) + 1)
            if r["status"] != "clear":
                assert all(float(s["t"]) < float(r["stopped"]) for s in path)
            for id, field in [("receiver", "receiveLast"), ("defender", "defendLast")]:
                (p,) = [
                    s for s in path if s["id"] == r[id] and float(s["t"]) == through
                ]
                assert p["positionError"] == r[field]
    by_role = {
        r["role"]: r for r in rows if trial(r) == ("5", "1", "17", "forehand", "120")
    }
    assert float(by_role["pair"]["receiveLast"]) == pytest.approx(0.527, abs=0.001)
    assert (
        float(by_role["receiver"]["gap"])
        > float(by_role["free"]["gap"])
        > float(by_role["pair"]["gap"])
    )
    assert by_role["free"]["receiverSight"] == "1.4"
    assert not by_role["pair"]["receiverSight"]


def test_replay_labels_external_movement_and_keeps_the_previous_trial_until_run():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome", headless=True)
        page = browser.new_page()
        page.set_default_timeout(120000)
        page.context.set_offline(True)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))

        def done():
            page.wait_for_function(
                "document.querySelector('#readStatus').textContent.match(/Simulated|Cannot run/)"
            )
            assert not errors

        page.goto((ROOT / "Play.html").as_uri() + "#read")
        done()
        assert page.input_value("#readCuts") == "free"
        assert page.is_hidden("#readScript")
        page.select_option("#readPassChoice", "5-1")
        page.select_option("#readAirFrame", "17")
        page.select_option("#readCuts", "pair")
        assert page.is_hidden("#readScript")
        page.click("#readRun")
        done()
        assert page.input_value("#readPlayer") == "10"
        note = page.inner_text("#readScript")
        assert "later recorded positions" in note
        assert all(
            v in note for v in ["O10", "D9", "0.53 m", "0.73 m", "1.07 m", "0.71 m"]
        )
        assert page.inner_text("#readFirst") == "None"
        assert "Script sets movement" in page.inner_text("#readCutRequest")
        page.select_option("#readPlayer", "1")
        assert page.is_hidden("#readCutRequest")
        page.select_option("#readPlayer", "9")
        assert page.is_visible("#readCutRequest")
        page.select_option("#readCuts", "free")
        assert page.is_visible("#readScript")
        assert "Run play" in page.inner_text("#readStatus")
        page.select_option("#readAirFrame", "18")
        page.click("#readRun")
        done()
        assert page.is_hidden("#readScript") and page.is_hidden("#readCutRequest")
        assert "D8 and O14" in page.inner_text("#readEnd")
        browser.close()
