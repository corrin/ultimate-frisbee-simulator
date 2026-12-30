"""Camera constraints on the free-flight portion of four UFA throws."""

import csv
import json

import numpy as np
import pytest
from numpy.linalg import norm

from airborne_slices import pairs
from arc_fit import RATE, ROOT
from opening_sights import WINDOWS, throw_sights
from sun_flight import measure, replay_sights


def test_early_views_separate_the_plate_from_the_white_shirt_and_retained_shadow():
    _, launch, first, marks = throw_sights((2, 4))
    assert (launch, first) == (401, 403)
    assert np.array_equal(marks[:6, 0], np.arange(397, 403))
    assert np.array_equal(np.isfinite(marks[:6, 1]), [1, 1, 0, 0, 1, 1])
    assert np.array_equal(np.isfinite(marks[:6, 3]), [0, 0, 1, 1, 1, 1])
    held = np.loadtxt(ROOT / "examples/o10-windup.csv", delimiter=",", skiprows=1)
    np.testing.assert_array_equal(throw_sights((5, 2))[3][:2, :3], held[-2:, :3])
    for seq, counts in zip(WINDOWS, [(39, 32), (60, 53), (17, 12), (27, 20)], strict=True):
        view = measure(seq)
        assert (len(view.video), len(view.points)) == counts
        assert np.array_equal(view.points[view.points >= view.first], pairs(seq)[:, 0])
        assert view.trial <= min(view.video) and view.trial <= view.nominal


def test_closest_plate_and_shadow_have_equal_errors_at_the_midpoint():
    data = json.loads((ROOT / "examples/sun-sights.json").read_text())
    for seq, replay in zip(WINDOWS, data, strict=True):
        view = measure(seq)
        copy = replay_sights(seq)
        assert len(copy["observations"]) == len(replay["observations"])
        for a, b in zip(copy["observations"], replay["observations"], strict=True):
            assert a.keys() == b.keys()
            for k in a:
                np.testing.assert_allclose(a[k], b[k], rtol=0, atol=1e-7)
        for shade in (False, True):
            paired = np.isin(view.exposure, view.points) & (view.shadows == shade)
            assert np.array_equal(view.exposure[paired], view.points)
            rays = view.direction[paired]
            np.testing.assert_allclose(norm(rays, axis=1), 1)
            offset = view.midpoint - view.source[paired]
            assert np.all((offset * rays).sum(axis=1) > 0)
            np.testing.assert_allclose(norm(np.cross(offset, rays), axis=1),
                                       0.5 * view.separation, atol=1e-10)
        with pytest.raises(ValueError, match="Missing flight"):
            view.compare(view.video[::2], view.midpoint)


def test_two_early_o12_pairs_over_budget_before_the_first_team_observation():
    with (ROOT / "reports/sun-check.csv").open() as f:
        rows = [r for r in csv.DictReader(f) if r["clip"] == "2" and r["lens"] == "fixed"
                and r["light"] == "both"]
    extra = [r for r in rows if r["early"] == "True"]
    assert [int(r["video"]) for r in extra] == [401, 402]
    assert all(float(r["image"]) > 0.10 for r in extra)
    assert max(float(r["image"]) for r in rows[2:] if r["image"]) < 0.064
    assert max(float(r["siteShift"]) for r in rows if r["siteShift"]) > 0.29


def test_early_fit_cannot_include_later_shadows():
    reports = json.loads((ROOT / "reports/sun-disc120-orders.json").read_text())
    assert len(reports) == 24
    for r in reports:
        view = measure((r["clip"], r["number"]))
        times, _, directions = view.lines(r["launch"], r["launch"], r["through"])
        assert np.all(times >= 0)
        assert max(times) == pytest.approx((r["through"] - r["launch"]) * RATE)
        assert len(times) == len(directions)
        assert bool(max(times) < (view.video[-1] - view.trial) * RATE) == r["early"]
        assert r["attempts"][r["choice"]]["worst"] == min(
            a.get("worst", np.inf) for a in r["attempts"]
        )


def test_other_flight_models_keep_the_reached_count_and_withhold_incomplete_scores():
    with (ROOT / "reports/sun-disc120-transfer.csv").open() as f:
        data = list(csv.DictReader(f))
    for row in data:
        missing = int(row["count"]) < int(row["expected"])
        assert missing == bool(row["ground"])
        assert missing == (not row["worst"])
    by_pass = [r for r in data if (r["clip"], r["number"]) == ("5", "4") and
               (r["method"], r["lens"], r["light"]) == ("midpoint", "fixed", "both") and
               r["early"] == "True" and r["model"] == "TDisc"]
    assert [(p["part"], p["count"], p["expected"]) for p in by_pass] == [
        ("fit", "14", "14"), ("later", "12", "13")
    ]


def test_both_ends_of_a_plate_shadow_pair_need_valid_directions():
    from fit_throw import trial
    from arc_fit import shots
    view = measure((2, 4))
    with shots() as (settings, fly):
        t, o, d = view.lines(view.trial, view.trial, 419)
        sites = view.points <= 419
        args = (settings, fly, "backhand", (view.points[sites] - view.trial) * RATE,
                view.midpoint[sites], 0.16)
        for rays in [(t, o[:-1], d), (t, o, d * 2), (t, o, d[:-1])]:
            with pytest.raises(ValueError, match="sightline"):
                trial(*args, observations=rays)
        with pytest.raises(ValueError, match="single set"):
            trial(*args, (t, o, d), observations=(t, o, d))
        with pytest.raises(ValueError, match="Repeated camera exposure"):
            trial(*args, (t, o, d))
