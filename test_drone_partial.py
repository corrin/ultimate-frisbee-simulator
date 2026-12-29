import csv

import numpy as np
import pytest

from arc_fit import fit_observed_flight, shots
from drone_partial import (
    CLIP,
    EXTRA,
    REPORT,
    launch_images,
    paired_frames,
    plate_frames,
    sightings,
    status,
    transforms,
    warp,
)
from drone_pass import camera, seconds, source_ticks
from pass_refit import candidates
from plate_contact import LandingDuringFit, airborne_probes
from shadow_pass import opening_guess


def test_a_grounded_tdisc_probe_cannot_set_the_slope_on_pass_4():
    early, _ = plate_frames(4)
    t = seconds(early[:, 0], early[0, 0])
    shot = np.array(
        [
            33.01759344441567,
            15.716298058213013,
            1.427298282173747,
            -1.148782624204386,
            15.514137498937115,
            -0.007958773705700932,
            -0.3540318942522273,
            -0.3360833763238406,
        ]
    )
    clear = shot.copy()
    clear[2] += 0.1
    with candidates(airspeed=True) as (settings, trial):

        def gap(launch):
            result = trial("TDisc")("forehand", settings["spin"], launch, t)
            if np.isfinite(result["ground"]):
                assert len(result["path"]) == len(t) - 1
                return np.full(2 * len(t), np.inf)
            p, *_ = camera()
            return (p(result["path"] * [1, 1, -1]) - early[:, 1:3]).ravel()

        samples = airborne_probes(gap, [clear, shot])
        assert np.isfinite(next(samples)).all()
        with pytest.raises(LandingDuringFit):
            next(samples)


def test_forehand_touching_down_on_frame_424_cannot_supply_a_fit():
    early, _ = plate_frames(4)
    t = seconds(early[:, 0], early[0, 0])
    assert early[-1, 0] == 424 and len(t) == 16
    shot = [
        33.21518102789723,
        15.404218236871605,
        1.0259308761902128,
        -1.1178274862162187,
        15.220724499023275,
        -0.043327976699521445,
        -0.13071604559155975,
        -0.2755345397474088,
    ]
    p, s, *_ = camera()
    seed = opening_guess(p, early[[0, 5], 1:3])
    with shots(airspeed=True) as (settings, fly):
        spin = settings["spin"]
        result = fly("forehand", spin, shot, t)
        assert result["ground"] == pytest.approx(62 / 120, abs=1e-12)
        # The higher of these two releases puts rim contact on the same
        # 120 Hz tick as the last requested exposure.
        shot[2] += 0.05
        result = fly("forehand", spin, shot, t)
        assert result["ground"] == pytest.approx(t[-1], abs=1e-12)
        assert len(result["path"]) == 15 and result["end"] is None
        fitted = fit_observed_flight(
            settings,
            fly,
            launch_images(early, True),
            t,
            p,
            s,
            "forehand",
            spin,
            method="partial",
            field=(54, 20),
            observed_speed=np.linalg.norm(seed[1] - seed[0]) / t[5],
        )
        assert len(fitted.fun) == 34 and np.isfinite(fitted.fun).all()
        assert len(fly("forehand", spin, fitted.x, t)["path"]) == 16


@pytest.mark.parametrize("number", [1, 2, 3, 4, 5, 6])
def test_only_a_shadow_in_the_first_half_can_guide_the_launch(number):
    early, late = plate_frames(number)
    midpoint = np.mean(CLIP["events"][number - 1])
    assert source_ticks(early[:, 0]).max() <= midpoint < source_ticks(late[:, 0]).min()
    assert np.isnan(late[:, 3:]).all()
    if number in (3, 5):
        lo, cut, last, shadow = (
            (339, 346, 353, 341) if number == 3 else (657, 665, 671, 658)
        )
        assert early[0, 0] == lo and early[-1, 0] == cut and late[-1, 0] == last
        assert np.isfinite(early[:, 3]).sum() == 1
        assert 669 not in late[:, 0]
    else:
        a, b = paired_frames(number)
        np.testing.assert_array_equal(early, a)
        np.testing.assert_array_equal(late[:, :3], b[:, :3])
        shadow = a[0, 0]
    keep = launch_images(early, True)
    blank = launch_images(early, False)
    np.testing.assert_array_equal(keep[:, :3], blank[:, :3])
    np.testing.assert_array_equal(keep[np.isfinite(keep[:, 3]), 0], [shadow])
    assert np.isnan(blank[:, 3:]).all()
    early[early[:, 0] > shadow, 3:] = 3000
    np.testing.assert_array_equal(launch_images(early, True), keep)
    early[:, 3:] = 3000
    np.testing.assert_array_equal(launch_images(early, False), blank)


def test_second_plate_review_keeps_the_original_ambiguous_pairs_out():
    rows = np.loadtxt(EXTRA, delimiter=",", skiprows=1)
    hs = transforms()
    np.testing.assert_array_equal(rows[:, 1], [339, 668, 670])
    for k, n, count, u, v, area, x, y in rows:
        old = next(r for r in sightings(int(k)) if r[1] == n)
        assert status(old) == "multiple plates"
        assert count == 1 and 65 <= area <= 145
        np.testing.assert_allclose(warp([u, v], hs[int(n)])[0], [x, y], atol=1e-8)


def test_image_comparison_keeps_failed_attempts_and_two_partial_discs():
    with REPORT.open() as f:
        rows = list(csv.DictReader(f))
    for k in range(1, 7):
        early, late = plate_frames(k)
        subset = [r for r in rows if int(r["pass"]) == k]
        assert {r["fit"] for r in subset} == {"disc120", "TDisc", "line", "quadratic"}
        assert all(
            len(early) == int(r["early"]) and len(late) == int(r["late"])
            for r in subset
        )
        assert all(int(r["clear"]) == len(late) - (2 if k == 5 else 0) for r in subset)
        if k == 5:
            assert {r["clear"] for r in subset} == {"3"}
        for mask in ("first", "none"):
            for engine in ("disc120", "TDisc"):
                runs = [r for r in subset if r["fit"] == engine and r["mask"] == mask]
                assert {r["type"] for r in runs} == {"push", "forehand", "backhand"}
                for r in runs:
                    if r["status"] == "complete":
                        assert r["converged"] == "True" and float(r["plateRmsPx"]) >= 0
                    else:
                        assert not r["plateRmsPx"] and not r["clearRmsPx"]
