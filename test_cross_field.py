"""Stereo sightings and once-only releases on O2's pass to O9."""

import csv
import json

import numpy as np
import pytest
from numpy.linalg import norm

from arc_fit import shots
from cross_field import RELEASE, ROOT, SHIFT, TICK, crossing, evidence, recorded
from cross_orders import fit_cross, play
from cross_shadow import angles
from field_view import midfield_lenses


def test_paired_camera_clock_retains_extra_sightings():
    view = evidence()
    assert SHIFT == -3
    left, right = recorded("left"), recorded("right")
    assert (len(left), len(right)) == (136, 70)
    np.testing.assert_array_equal(view.paired, 2 * np.arange(1, 69))
    assert view.tick.size == 206
    assert len(np.unique(view.tick)) == 138
    for side, columns in (("left", view.left), ("right", view.right)):
        q = recorded(side)
        np.testing.assert_array_equal(columns[columns >= 0], q[:, 0])
        t, c, d = view.lines(59, side)
        assert t[-1] < 1
        assert len(t) == (59 if side == "left" else 29)
        np.testing.assert_allclose(norm(d, axis=1), 1)
    assert np.max(view.skew) < 0.04
    assert norm(view.site[0, :2] - view.site[-1, :2]) == pytest.approx(18.9005, abs=0.002)
    assert np.median(norm(view.site - evidence(shift=SHIFT-1).site, axis=1)) > 0.18
    assert np.max(norm(view.site - evidence("feet").site, axis=1)) > 0.6


def test_no_unpaired_depth_or_interpolated_sightings():
    with pytest.raises(ValueError, match="Unpaired"):
        crossing(np.ones((3, 2)), np.ones((4, 2)), "field")
    view = evidence()
    with pytest.raises(ValueError, match="Missing simulated"):
        view.distance(view.paired, view.site)
    with pytest.raises(ValueError, match="Unknown camera"):
        view.lines(59, "telemetry")
    right, ground = angles()
    assert (right - RELEASE).min() > 0 and len(ground) == 10
    np.testing.assert_allclose(ground[:, 2], 0, atol=1e-9)


def test_ufa_3d_references_have_the_same_axes_in_the_replay():
    saved = json.loads((ROOT / "examples/cross-view.json").read_text())
    scene = midfield_lenses()
    assert saved["tick"] == TICK
    for side in ("left", "right"):
        assert saved[side]["disc"] == json.loads(json.dumps(scene[side]["disc"]))
        for key in ("f", "position", "orientation"):
            np.testing.assert_allclose(saved[side][key], scene[side][key], rtol=1e-7)
    assert saved["paired"].keys() == {str(t) for t in scene["paired"]}
    for time, spot in scene["paired"].items():
        np.testing.assert_allclose(saved["paired"][str(time)], spot, atol=1e-6)


def selected(method, early):
    cases = json.loads((ROOT / "reports/cross-disc120-orders.json").read_text())
    return next(c for c in cases if c["method"] == method and c["early"] == early)


def test_airborne_fit_survives_a_grounded_search_probe():
    # The Q2 forehand seed reaches the grass on a long SLSQP step.
    view = evidence()
    with shots() as (settings, fly):
        case = fit_cross(settings, fly, "depth", int(view.tick.max()))
        best = case["attempts"][case["choice"]]
        assert best["worst"] < 0.48
        ticks, ground, offsets, path = play(view, fly, best)
    assert ground is None
    assert len(offsets) == len(ticks) == len(path) == 138
    assert sum("space" in r for r in offsets) == 68
    assert sum("right" in r for r in offsets) == 70
    assert sum("left" in r for r in offsets) == 136
    assert max(r.get("space", 0) for r in offsets) == pytest.approx(best["peak3D"], abs=1e-7)
    assert min(path[:, 2]) > 0


def test_hidden_view_and_late_ground_failure_are_retained():
    with shots() as (_, fly):
        case = selected("left", False)
        _, ground, rows, _ = play(evidence(), fly, case["attempts"][case["choice"]])
        assert ground is None
        assert max(r.get("left", 0) for r in rows) < 0.10
        assert max(r.get("right", 0) for r in rows) > 3.7
        case = selected("rays", True)
        clock, ground, rows, _ = play(evidence(), fly, case["attempts"][case["choice"]])
        assert rows[-1]["t"] < ground <= clock[len(rows)] * TICK
    with (ROOT / "reports/cross-disc120-transfer.csv").open() as stream:
        trials = list(csv.DictReader(stream))
    for r in trials:
        complete = int(r["count"]) == int(r["expected"])
        assert complete == (not r["ground"])
        for name in ["left", "right", "space"]:
            assert bool(r[name]) == complete
