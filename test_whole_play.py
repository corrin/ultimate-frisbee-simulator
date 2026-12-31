"""Cross-check the measurements used in the shared Ultimate replay."""

import csv
import json

import numpy as np
import pytest

from arc_fit import RATE
from cross_launch import evidence, grade
from depth_review import cut_components, depth_rows, estimates, viewpoint, windows
from facing_review import key, score, wrap
from fit_throw import flight_evidence
from pass_clock import CAMERAS
from pass_sightlines import camera_rays
from registered_cuts import comparison, player_clock
from track_clock import ROOT, runners


def saved(name):
    with (ROOT / f"reports/{name}.csv").open() as stream:
        return list(csv.DictReader(stream))


def test_all_disc_sightings_share_the_throw_clock_but_only_pairs_give_depth():
    examples = ROOT / "examples"
    cases = json.loads((examples / "airborne-checks.json").read_text())
    rays = json.loads((examples / "pass-sightlines.json").read_text())
    assert [(len(c["pairs"]), len(r["rays"])) for c, r in zip(cases, rays, strict=True)] == [
        (53, 7), (30, 3), (12, 3), (19, 6),
    ]
    for case, ray in zip(cases, rays, strict=True):
        clip, number = case["clip"], case["pass"]
        view = next(c for c in CAMERAS if c["clip"] == clip)
        start = view["passes"][number - 1]["release"][1]
        rebuilt = camera_rays(case)
        assert rebuilt["clip"] == ray["clip"] == clip
        assert rebuilt["number"] == ray["number"] == number
        np.testing.assert_allclose(rebuilt["origin"], ray["origin"], atol=1e-8)
        for a, b in zip(rebuilt["rays"], ray["rays"], strict=True):
            assert a["video"] == b["video"]
            np.testing.assert_allclose(a["direction"], b["direction"], atol=1e-9)
            assert b["t"] == pytest.approx((b["video"] - start) * RATE)
        views = evidence(case)
        clock, paired, sites, extra, origin, direction = views
        np.testing.assert_allclose(paired, [(p["video"] - start) * RATE for p in case["pairs"]])
        path = np.empty((len(clock), 3))
        path[np.searchsorted(clock, paired)] = sites
        unseen = np.searchsorted(clock, extra)
        for depth in (10, 60):
            path[unseen] = origin + depth * direction
            assert grade(views, path)["peak"] < 1e-10
        path[unseen[0]] = origin - direction[0]
        with pytest.raises(ValueError, match="behind camera"):
            grade(views, path)
        with pytest.raises(ValueError, match="camera measurements"):
            flight_evidence(dict(case, pairs=case["pairs"][::-1]))


def test_lag_applies_to_all_fourteen_and_includes_the_last_lineup():
    for clip, number, first, last in windows():
        clock, squad, _, guess = player_clock(clip, number)
        lag = RATE if (clip, number) in {(2, 4), (5, 2)} else 0
        np.testing.assert_allclose(clock[1:-1], np.arange(last - first + 1) / 10 + lag)
        measured = runners(clip)[first:last + 1, :, :2]
        np.testing.assert_array_equal(squad[1:-1], measured)
        np.testing.assert_allclose(guess[0], squad[1] * (1 - 10 * lag) + squad[0] * 10 * lag)
        for hz in (120, 240):
            times, raw, measure = comparison(clock, squad[:, 0], hz, len(guess) - 1)
            np.testing.assert_array_equal(times[raw], clock[1:-1])
            assert times[0] == 0 and raw[-1] == len(times) - 1
            # A stationary attempt misses each observed interval by exactly
            # the recorded average velocity, including off-tick observations.
            position, velocity = measure(np.zeros(((len(guess) - 1) * (hz // 10) + 1, 2)))
            np.testing.assert_allclose(position[raw], np.linalg.norm(measured[:, 0], axis=1))
            np.testing.assert_allclose(velocity, np.linalg.norm(np.diff(measured[:, 0], axis=0), axis=1) * 10)


def test_d8_reversal_and_disjoint_right_half_control():
    steps = runners(5)[64:67, 7:8, :2]
    before, after = np.diff(steps[:, 0], axis=0) * 10
    np.testing.assert_allclose([before, after], [[3.3, 6.8], [4.2, 4.2]])
    speed, along, across = cut_components(steps, viewpoint())
    np.testing.assert_allclose(speed**2, along**2 + across**2)
    assert abs(along.item()) > 0.97 * speed.item()
    depth = [r for r in depth_rows() if r["limit"] == 1.5 and r["lens"] == "fixed"]
    for name, total, large, aligned in [("pass", 700, 30, 30), ("other right", 3576, 209, 195)]:
        subset = [r for r in depth if r["group"] == name]
        assert [sum(r[k] for r in subset) for k in ("total", "count", "depth")] == [
            total, large, aligned,
        ]


def test_withheld_half_never_supplies_bearings_or_distance(monkeypatch):
    original = runners(5)[25:100, 7:8].copy()
    monkeypatch.setattr("depth_review.runners", lambda clip: original)
    full = dict(estimates(5))
    np.testing.assert_allclose(full["track"], original[:, :, :2])
    origin = viewpoint()
    ray = full["track"] - origin
    estimate = full["range spline"] - origin
    np.testing.assert_allclose(estimate / np.linalg.norm(estimate, axis=2, keepdims=True),
                               ray / np.linalg.norm(ray, axis=2, keepdims=True))
    for phase in (0, 1):
        held = original.copy()
        monkeypatch.setattr("depth_review.runners", lambda clip: held)
        expected = dict(estimates(5, phase))
        held[phase::2, :, :2] = np.nan
        for method, predicted in estimates(5, phase):
            assert np.isfinite(predicted).all()
            np.testing.assert_allclose(predicted, expected[method])
        at = 40 + phase
        np.testing.assert_allclose(expected["track"][at], original[[at - 1, at + 1], :, :2].mean(0))


def test_turn_evidence_keeps_the_checks_separate_and_scores_wrapped_angles():
    photos = {}
    frames = set()
    for name, batch, nf, ns, accepted in [
        ("fit", "facing", 106, 112, 33), ("check", "facing-verify", 244, 280, 70),
    ]:
        shirts = list(score(batch))
        views = {key(r)[:2] for r in shirts}
        assert not frames.intersection(views)
        frames.update(views)
        film = [r for r in shirts if r["source"] == "film"]
        assert (len(film), len(shirts) - len(film)) == (nf, ns)
        assert sum(r["supported"] for r in film) == accepted
        photos.update({key(r): (name, r) for r in film})
    angles = saved("facing-angles")
    assert len(angles) == len(photos) * 2
    for hz in (120, 240):
        runs = [r for r in angles if int(r["hz"]) == hz]
        assert set(map(key, runs)) == set(photos)
        for r in runs:
            name, photo = photos[key(r)]
            assert r["set"] == name and (r["supported"] == "true") == photo["supported"]
            assert int(r["tick"]) == round(float(r["t"]) * hz)
            if hz == 120 and key(r)[:2] == (5, 600):
                assert int(r["tick"]) == 108 and 0.9 < float(r["t"]) < 109 / hz
                assert all(r[k] == "" for k in ("before", "after", "beforeError", "afterError"))
                continue
            if photo["supported"]:
                for mode in ["before", "after"]:
                    error = abs(wrap(float(r[mode]) - photo["reference"]))
                    assert float(r[mode + "Error"]) == pytest.approx(error)
        checked = [r for r in runs if r["set"] == "check" and r["supported"] == "true" and r["afterError"]]
        assert len(checked) == (67 if hz == 120 else 70)
        assert sum(float(r["beforeError"]) > 90 for r in checked) == 15
        misses = [r for r in checked if float(r["afterError"]) > 90]
        assert {key(r) for r in misses} == {
            (5, 420, 1), (5, 423, 1), (5, 579, 14), (5, 585, 14), (5, 588, 14),
        }
        assert all(r["cued"] == "false" for r in misses)
