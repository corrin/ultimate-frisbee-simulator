import csv
from collections import Counter

import numpy as np
import pytest

from arc_fit import shots
from drone_forecast import SETUPS, enough, grade, motion, observed
from drone_pass import (
    CLIP,
    ROOT,
    camera,
    exposures,
    measurements,
    paired_frames,
    sightings,
    source_ticks,
    status,
    transforms,
    warp,
)
from shadow_pass import sites


def table(name):
    with (ROOT / "reports" / ("drone-" + name + ".csv")).open() as source:
        return list(csv.DictReader(source))


def test_clock_uses_thirty_hz_exposures_and_sixty_hz_tags():
    clock = table("clock")
    ranked = sorted(clock, key=lambda r: float(r["rms"]))
    assert int(ranked[0]["offset"]) == 240
    assert int(ranked[0]["count"]) == 41
    assert float(ranked[0]["rms"]) < 0.8
    assert float(ranked[1]["rms"]) > 1.8
    assert [(x.start, x[-1]) for x in map(exposures, range(1, 7))] == [
        (28, 49),
        (145, 217),
        (337, 355),
        (407, 441),
        (656, 673),
        (833, 852),
    ]


def test_all_six_passes_retain_their_missing_and_ambiguous_frames():
    counts = [(10, 8), (33, 32), (1, 6), (16, 12), (1, 0), (7, 6)]
    full = table("coverage")
    assert len(full) == 187
    assert set(CLIP["heldOut"]).isdisjoint(CLIP["development"])
    for number, (before, after) in enumerate(counts, 1):
        early, late = paired_frames(number)
        assert (len(early), len(late)) == (before, after)
        assert enough(early, late) == (number in [1, 2, 4, 6])
        half = np.mean(CLIP["events"][number - 1])
        assert np.all(source_ticks(early[:, 0]) <= half)
        assert np.all(source_ticks(late[:, 0]) > half)
        for a, b in zip(
            (early, late), paired_frames(number, nominal=True), strict=True
        ):
            np.testing.assert_array_equal(a, b)
        report = [r for r in full if int(r["pass"]) == number]
        assert list(map(status, sightings(number))) == [r["status"] for r in report]
        assert Counter(r["status"] for r in report)["pair"] == before + after
    # The player near the receiver can pass both area and direction checks.
    collision = sightings(5)[8]
    assert collision[1] == 664 and collision[2] == collision[8] == 1
    assert status(collision) == "player mistaken for disc shadow"


def test_both_teams_and_the_plate_show_the_same_clock_changes():
    steps = table("steps")
    shared = {}
    for row in steps:
        ratios = [
            float(row[k])
            for k in ("home0", "home1", "home2", "away0", "away1", "away2")
        ]
        if int(row["moving"]) == 6 and (min(ratios) > 1.25 or max(ratios) < 0.75):
            shared[int(row["frame"])] = round(2 * float(row["median"]))
    assert shared == {382: 1, 436: 3, 437: 1}
    np.testing.assert_array_equal(source_ticks([435, 436, 437]), [1109, 1112, 1113])
    for number in [4, 6]:
        pairs = [r for r in table("sync") if int(r["pass"]) == number]

        def error(key, rows=pairs):
            return np.sqrt(np.mean([float(r[key]) ** 2 for r in rows]))

        assert error("sourcePx") < 2
        assert error("nominalPx") > 6


def test_drone_raw_disc_and_shadow_pixels_survive_registration():
    hs = transforms()
    for number in range(1, 7):
        for row in sightings(number):
            if status(row) != "pair":
                continue
            pair = row[[3, 4, 9, 10]]
            image = row[[6, 7, 12, 13]]
            np.testing.assert_allclose(
                warp(pair, hs[int(row[1])]).ravel(), image, atol=1e-7
            )
    checks = measurements(hs, "feet")[1::2]
    p, s, *_ = camera()
    inferred = sites(p, s, checks)
    error = np.linalg.norm(p(inferred[:, :3] * [1, 1, 0]) - checks[:, 5:7], axis=1)
    assert error.max() > 24
    report = [r for r in table("field") if r["layout"] == "main"]
    np.testing.assert_allclose(error, [float(r["footErrorPx"]) for r in report])
    assert len(table("field")) == len(SETUPS) * len(checks)


def test_depth_scale_is_unidentified_and_does_not_create_new_pixels():
    low, late, (p, s) = observed(2, "low")
    high, _, (q, t) = observed(2, "high")
    np.testing.assert_array_equal(low, high)
    a = sites(p, s, low)
    b = sites(q, t, high)
    np.testing.assert_allclose(b[:, 2] / a[:, 2], 1.8 / 1.4, rtol=1e-5)
    np.testing.assert_allclose(b[:, 3], a[:, 3], atol=1e-5)
    # A line based on the last six valid pairs must not need a future sample.
    pos, velocity = motion(low, a)
    np.testing.assert_allclose(motion(low[-6:], a[-6:]), [pos, velocity])
    pred = pos + np.outer((late[:, 0] - low[-1, 0]) / 30, velocity)
    short = grade(pred[:-1], late, sites(p, s, late), p, s, {})
    assert short == {"status": "landed", "reached": len(late) - 1}


def test_long_pass_ends_at_ground_even_when_the_plate_keeps_sliding():
    # Pass 2, TDisc backhand fit. The rim meets the pitch on game tick 231.
    launch = [
        12.54439221854212,
        8.50038112560739,
        1.2957385380639395,
        0.6193845333932513,
        14.445497642002529,
        0.1652688907509509,
        -0.5811905976132393,
        0.0500646334608872,
    ]
    with shots(airspeed=True) as (_, fly):
        result = fly("backhand", 0.9760047120875717, launch, [1.9, 1.95, 2.2])
        assert result["ground"] == pytest.approx(231 / 120)
        assert len(result["path"]) == 1
        assert result["path"][0][2] == pytest.approx(0.2290673)
        assert result["end"] is None


def test_model_choices_use_only_fitted_images_and_landings_have_no_full_score():
    rows = [r for r in table("forecasts") if r["setting"] == "main"]
    for number in [3, 5]:
        assert [r["status"] for r in rows if r["pass"] == str(number)] == [
            "insufficient pairs"
        ]
    for number in [1, 2, 4, 6]:
        for fit in ["disc120", "TDisc"]:
            candidates = [
                r
                for r in rows
                if r["pass"] == str(number)
                and r["fit"] == fit
                and r["model"] == fit
                and r["converged"] == "True"
            ]
            chosen = min(candidates, key=lambda r: float(r["fitRms"]))
            if number == 2 and fit == "TDisc":
                assert chosen["type"] == "push" and chosen["status"] == "landed"
                assert chosen["reached"] == "31" and chosen["late"] == "32"
                assert float(chosen["ground"]) == pytest.approx(2.18391, abs=1e-5)
            assert {
                r["model"]
                for r in rows
                if r["pass"] == str(number)
                and r["fit"] == fit
                and r["type"] == chosen["type"]
            } == {"disc120", "disc240", "TDisc"}
    for r in rows:
        if r["status"] == "landed":
            assert not r["plateRmsPx"] and not r["spaceRms"]
            assert float(r["ground"]) > 0
    longest = next(
        r
        for r in rows
        if r["pass"] == "2"
        and r["fit"] == r["model"] == "TDisc"
        and r["type"] == "forehand"
    )
    assert float(longest["spaceRms"]) == pytest.approx(0.36, abs=0.01)
