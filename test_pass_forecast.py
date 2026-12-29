import csv

import numpy as np
import pytest

from arc_fit import EARLY_PAIRS, FIRST, fit_flight, shots
from camera_flight import ROOT
from optitrack import PLATE, airborne, predict
from pass_clock import CAMERAS, WINDOWS, comparison, schedule
from pass_forecast import grade, observed_motion, openings, reception, reference, state
from pass_refit import candidates
from pass_slices import starts
from return_flight import LATE_PAIRS, lighting, observations, split_pass


def test_airborne_speed_input_changes_neither_the_throw_preset_nor_the_spin():
    with shots() as (settings, command), shots(airspeed=True) as (_, direct):
        for style, minimum in [("forehand", 11), ("backhand", 12), ("push", 7)]:

            def opening(fly, drive, style=style):
                return fly(
                    style,
                    settings["spin"],
                    [81, 35, 1.3, 0.2, drive, 0.01, 0, 0],
                    [0, 0.1],
                )

            standard = opening(command, 0)
            assert standard == opening(direct, minimum)
            assert opening(command, 0.25) == opening(
                direct, settings["speedSeeds"][style][0]
            )
            slow = opening(direct, 6.8)
            assert np.linalg.norm(slow["opening"]["velocity"]) == pytest.approx(6.8)
            for key in ["position", "orient", "omega"]:
                assert slow["opening"][key] == standard["opening"][key]
            assert slow["path"][-1] != standard["path"][-1]
            with pytest.raises(ValueError):
                opening(command, 6.8)
            with pytest.raises(ValueError):
                opening(direct, -1)


def test_registration_agrees_with_and_without_the_handlers():
    rows = list(comparison())
    for clip in (2, 5):
        for group in ("all", "offDisc"):
            for lens in ("fixed", "radial"):
                matches = [
                    m
                    for m in rows
                    if m["clip"] == clip and m["group"] == group and m["lens"] == lens
                ]
                error = [
                    sum(
                        m["players"] * m["rmsU"] ** 2
                        for m in matches
                        if m["shift"] == shift
                    )
                    for shift in range(-4, 5)
                ]
                assert np.argmin(error) == 4
    # This disagreement survives alignment and must stay in the scores.
    disputed = next(
        m for m in rows if m["clip"] == 2 and m["video"] == 411 and m["shift"] == 0
    )
    assert disputed["worstPlayer"] == 6 and disputed["worstPx"] > 60


def test_scripts_release_before_the_clear_air_frames_and_keep_original_tags():
    for film, window in zip(CAMERAS, WINDOWS, strict=True):
        for seq, (order, marked) in enumerate(
            zip(schedule(film), window["passes"], strict=True), 1
        ):
            assert order == marked["release"]
            assert max(order) < marked["tag"]
            if (film["clip"], seq) == (5, 1):
                continue
            seen = observations((film["clip"], seq))
            assert film["offset"] + 3 * order[1] <= seen[0, 0]
            assert len(seen) >= 6
    assert WINDOWS[0]["passes"][2] == {
        "tag": 90,
        "receiver": 10,
        "release": [79, 80, 81],
    }
    assert WINDOWS[1]["passes"][3] == {
        "tag": 150,
        "receiver": 9,
        "release": [136, 137, 138],
    }


def test_occlusions_cannot_become_observations_or_substitute_for_early_pairs():
    assert np.array_equal(reception()[:, 0], [325, 326, 330, 331, 333, 334])
    for seq in LATE_PAIRS:
        early, late = split_pass(seq)
        assert np.array_equal(early[:, 0], EARLY_PAIRS[seq])
        assert np.array_equal(late[np.isfinite(late).all(axis=1), 0], LATE_PAIRS[seq])
        assert late[0, 0] > early[-1, 0]
        project, sun = lighting(seq[0], "fixed", "both")
        with pytest.raises(ValueError, match="early observations"):
            fit_flight(
                None,
                None,
                np.vstack((early, late[0])),
                project,
                sun,
                "forehand",
                0.5,
                sequence=seq,
            )
    c2 = observations((2, 4))
    assert not np.isin([420, 421, 423], c2[:, 0]).any()
    assert np.isnan(c2[c2[:, 0] > 435, 3:5]).all()
    with pytest.raises(KeyError):
        split_pass((5, 5))


def test_each_short_pass_uses_its_own_prior_samples_and_keeps_the_estimated_spin():
    from shadow_pass import sites

    for seq in LATE_PAIRS:
        early, late = split_pass(seq)
        p, s = lighting(seq[0], "fixed", "both")
        locations = sites(p, s, early)[:, :3]
        fitted = (None, None, object(), object())
        options = dict(starts(seq, early[:, 0], locations, fitted))
        assert options["continuedFit"] is fitted
        for candidate in options.values():
            assert candidate[2:] == fitted[2:]
        changed = locations.copy()
        changed[:-5, 0] += 0.1
        other = dict(starts(seq, early[:, 0], changed, fitted))
        for i in [0, 1]:
            assert np.array_equal(other["camera5"][i], options["camera5"][i])
            assert not np.array_equal(other["camera7"][i], options["camera7"][i])
        with pytest.raises(ValueError, match="cut"):
            list(starts(seq, np.r_[early[:, 0], late[0, 0]], locations, fitted))


def test_untouched_tail_cannot_move_an_opening_or_resurrect_a_grounded_pass():
    with (ROOT / "reports/clip5-fits.csv").open() as f:
        row = next(csv.DictReader(f))
    p, s, early, xyz, late, observed = reference("fixed", "both")
    with pytest.raises(ValueError, match="294"):
        observed_motion(
            np.r_[early, late[0, 0]], np.vstack((xyz, observed[0, :3])), 15, 2
        )
    with shots() as (_, fly):
        starts = list(openings(fly, row, early, xyz))
        assert [n for n, _, _ in starts] == [
            "airFit",
            "continuedFit",
            "camera15",
            "camera9",
            "camera23",
        ]

        def score(tail):
            return {
                r["engine"]: r
                for r in grade(p, s, late, tail, FIRST, starts[0][2], False)
            }

        baseline = score(observed[:, :3])
        shifted = observed[:, :3].copy()
        shifted[30:, 0] += 1
        changed = score(shifted)
    assert baseline["gravity"]["groundFrom268"] is not None
    assert baseline["gravity"]["lateRms"] is None
    assert baseline["gravity"]["siteAtTag"] is None
    for name in ["disc120", "disc240"]:
        assert baseline[name]["lateRms"] == changed[name]["lateRms"]
        assert baseline[name]["siteAtTag"] == changed[name]["siteAtTag"]
        assert baseline[name]["extensionRms"] != changed[name]["extensionRms"]
        assert baseline[name]["at333"] != changed[name]["at333"]
    assert baseline["disc120"]["lateRms"] == pytest.approx(
        float(row["lateRMS"]), abs=1e-9
    )


def test_all_models_report_the_same_airborne_launch_and_censor_ground():
    shot = [72, 41, 0.6, -0.3, 0.0, -0.3, 0, 0]
    times = np.array([0.0, 0.006, 0.064, 0.1, 0.4, 0.75, 1.0])
    with shots() as (_, fly):
        origin = state(fly("forehand", 0.0, shot, [])["opening"])
    initial = (*origin[:3], np.array([0, 0, 34]))
    rows = list(airborne(initial, times))
    assert len(rows) == 5
    for _, pos, attitudes, ground in rows:
        np.testing.assert_allclose(pos[0], initial[0], atol=1e-9)
        np.testing.assert_allclose(
            attitudes[0].apply(PLATE), initial[2].apply(PLATE), atol=1e-9
        )
        assert 0 < ground < times[-1]
        assert len(pos) == len(attitudes) == np.sum(times < ground)
    with pytest.raises(ValueError, match="Premature landing"):
        list(predict(initial, times))
    with candidates() as (_, trial):
        for engine in ("disc120", "TDisc", "FrisPy"):
            same = next(r for r in rows if r[0] == engine)
            result = trial(engine)("forehand", 0.0, shot, times)
            assert result["ground"] == pytest.approx(same[3])
            np.testing.assert_allclose(
                np.array(result["path"])[: len(same[1])],
                same[1][:, [0, 2, 1]],
                atol=1e-8,
            )
