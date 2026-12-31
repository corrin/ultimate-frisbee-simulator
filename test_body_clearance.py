"""Cross-check the airborne contacts against the played frames."""

import csv
from collections import Counter, defaultdict
from pathlib import Path

import pytest

REPORTS = Path(__file__).parent / "reports"


def table(name):
    with (REPORTS / f"{name}.csv").open(newline="") as stream:
        return list(csv.DictReader(stream))


def key(row):
    return tuple(row[k] for k in ("clip", "pass", "frame", "flight", "hz", "policy"))


def test_airborne_trials_use_one_start_and_withhold_disputed_samples():
    runners = defaultdict(list)
    for p in table("airborne-players"):
        runners[key_prefix(p)].append(p)
    assert len(runners) == 33
    for team in runners.values():
        assert sorted(int(p["id"]) for p in team) == list(range(1, 15))
        assert Counter(p["team"] for p in team) == {"0": 7, "1": 7}
    trials = table("airborne-slices")
    assert len(trials) == len({key(r) for r in trials}) == 528
    assert Counter(r["status"] for r in trials) == {
        "contact": 400,
        "ground": 12,
        "support": 14,
        "touch review": 56,
        "clear": 46,
    }
    clocks = defaultdict(list)
    for r in trials:
        team = runners[key_prefix(r)]
        assert float(r["maxMiss"]) == max(float(p["speedMiss"]) for p in team)
        if r["status"] != "clear" and r["through"]:
            assert float(r["through"]) < float(r["stopped"])
        if r["stopped"] == "0":
            assert r["seen"] == r["pursue"] == r["reach"] == "0"
            assert not any(r[k] for k in ("through", "path", "gap", "nextStep"))
        clocks[key(r)[:4] + (r["policy"],)].append(r)
    assert len(clocks) == 264
    disagreements = []
    for tag, runs in clocks.items():
        assert {r["hz"] for r in runs} == {"120", "240"}
        for col in ("status", "contact", "touched", "support", "reason"):
            assert runs[0][col] == runs[1][col]
        if runs[0]["status"] == "support":
            assert all(r["support"] == "9" and r["reason"] == "Cut impulse" and
                       float(r["cutChange"]) > 0 for r in runs)
        if runs[0]["through"] != runs[1]["through"]:
            disagreements.append((*tag, runs[0]["through"], runs[1]["through"]))
    assert disagreements == [
        ("5", "1", "17", "forehand", "right", "0.5", "0.6"),
        ("2", "4", "141", "forehand", "right", "0.8", "0.7"),
    ]


def key_prefix(row):
    return tuple(row[k] for k in ("clip", "pass", "frame"))


def test_initial_d8_intersection_and_o6_rim_review():
    rows = table("body-clearance")
    assert len(rows) == 520
    assert all(r["three"] == r["ipc"] for r in rows)
    pairs = [r for r in rows if r["circleGap"]]
    assert len(pairs) == 25
    missed = [r for r in pairs if float(r["circleGap"]) >= 0 and r["three"] == "True"]
    assert [r["frame"] for r in missed] == ["21", "22", "23"]
    first = missed[0]
    assert first["players"] == "8 14"
    assert float(first["circleGap"]) == pytest.approx(0.0174192, abs=1e-6)
    assert "shin_R" in first["part"] and "shin_L" in first["opponent"]
    rim = [
        r
        for r in rows
        if r["frame"] == "66" and r["flight"] == "backhand" and r["stopped"] == "True"
    ]
    assert {(r["hz"], r["tick"]) for r in rim} == {("120", "37"), ("240", "73")}
    for r in rim:
        assert r["possibleTouch"] == "6" and "thumb03_L" in r["part"]
        assert r["tight"] == r["three"] == "True"
    near = [
        r
        for r in rows
        if r["frame"] == "66" and r["flight"] == "forehand" and r["hz"] == "120"
    ]
    assert near[-2]["additive"] == "True" and near[-2]["tight"] == "False"
    assert near[-1]["tight"] == near[-1]["additive"] == ""
    assert near[-1]["three"] == "False" and near[-1]["possibleTouch"] == "6"


def test_moving_contact_reviews_stop_on_the_played_tick():
    plays = {
        key(r): r
        for r in table("airborne-slices")
        if r["status"] in {"touch review", "contact"} and float(r["stopped"]) > 0
    }
    tests = defaultdict(list)
    for r in table("body-moving"):
        tests[key(r)].append(r)
    assert len(tests) == 152
    assert tests.keys() == plays.keys()
    assert sum(map(len, tests.values())) == 8081
    early = Counter()
    thigh = Counter()
    for case, steps in tests.items():
        play = plays[case]
        last = steps[-1]
        assert last["contact"] == play["contact"]
        assert last["possibleTouch"] == play["touched"]
        assert last["players"] == (play["contact"] or play["touched"])
        assert float(last["t"]) == float(play["stopped"])
        if play["reason"] == "Body intersection":
            assert last["ipc"] == "True" and float(last["circleGap"]) > 0
        elif play["contact"]:
            assert play["reason"] == "Review contact"
            assert last["ipc"] == "False" and float(last["circleGap"]) <= 0
        if play["frame"] == "122":
            assert last["possibleTouch"] == "6"
            thigh[play["hz"], last["part"], last["tight"]] += 1
        flagged = False
        for tick, row in enumerate(steps):
            assert int(row["tick"]) == tick
            assert float(row["t"]) == pytest.approx(tick / int(play["hz"]))
            assert (row["stopped"] == "True") == (tick == len(steps) - 1)
            assert row["three"] == row["ipc"]
            if flagged or tick == 0:
                assert row["tight"] == row["additive"] == ""
            else:
                assert all(row[k] in {"True", "False"} for k in ("tight", "additive"))
            warning = "True" in (row["three"], row["tight"], row["additive"])
            if not flagged and warning and row is not last:
                assert row["tight"] == row["ipc"] == "False"
                assert row["additive"] == "True" and tick == len(steps) - 2
                assert not play["through"] or float(play["through"]) < float(row["t"])
                assert tick % (int(play["hz"]) // 20) != 0
                early[play["frame"]] += 1
            flagged = flagged or warning
    assert early == {"24": 8, "66": 3, "124": 16}
    assert thigh == {("120", "thigh_R", "True"): 4, ("240", "", "False"): 4}
