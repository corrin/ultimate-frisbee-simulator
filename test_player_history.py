import csv

import numpy as np
import pytest

from player_history import (
    FIRST_REJECTED,
    ROOT,
    candidates,
    check_players,
    check_support,
    recorded_support,
    runners,
)


def table(name):
    with (ROOT / "reports" / f"{name}.csv").open() as f:
        return list(csv.DictReader(f))


def test_every_published_q2_velocity_is_compatible_with_two_later_positions():
    for clip in range(1, 21):
        rows = runners(clip)
        audit = check_support("UFATrack", f"2_{clip}", 0, rows, 10)
        assert audit["outside_rounding"] == 0
        assert audit["uses_later"] == 14 * (len(rows) - 1)
    track = runners(5)
    xy = track[:, :, :2].copy()
    v, count, after = recorded_support(xy, 10)
    np.testing.assert_array_equal(count[[0, 1, 2, -2, -1]], [3, 4, 5, 4, 3])
    np.testing.assert_array_equal(after[[0, 25, -1]], [2, 27, len(track) - 1])
    xy[27, 9, 0] += 1
    v_alt, _, _ = recorded_support(xy, 10)
    assert v_alt[25, 9, 0] - v[25, 9, 0] == pytest.approx(2)
    np.testing.assert_array_equal(v[:25], v_alt[:25])


def test_no_position_candidate_can_use_a_later_row_or_a_velocity_annotation():
    q = runners(5)
    full = dict(candidates(q[:, :, :2], 10, q[:, :, 2:4]))
    prefix = dict(candidates(q[:26, :, :2], 10, np.full_like(q[:26, :, 2:4], np.nan)))
    assert set(full) == set(prefix)
    for method in set(full) - {"export"}:
        np.testing.assert_allclose(full[method][8:26], prefix[method][8:], atol=1e-10)
    np.testing.assert_allclose(full["3p2"][25, 8], [5.95, 4.75], atol=1e-10)
    np.testing.assert_allclose(full["3p2"][25, 9], [6, 3.35], atol=1e-10)


def test_mixed_units_and_discontinuous_tails_are_audited_but_never_scored():
    raw = table("velocity-support")
    scores = table("position-starts")
    vtcs = [r for r in raw if r["dataset"] == "UltimateTrack"]
    assert len(vtcs) == 64
    assert sum(int(r["vectors"]) for r in vtcs) == 253036
    assert sum(int(r["uses_later"]) for r in vtcs) == 252140
    assert all(int(r["outside_rounding"]) == 0 for r in raw)
    assert sum(r["first"] == "0" for r in vtcs) == 29
    methods = {key for key, _ in candidates(runners(5)[:15, :, :2], 15, None)}
    for row in vtcs:
        end = FIRST_REJECTED.get(row["clip"], int(row["first"]) + int(row["frames"]))
        scored = [
            r
            for r in scores
            if r["dataset"] == "UltimateTrack" and r["clip"] == row["clip"]
        ]
        assert {r["method"] for r in scored} == methods
        assert {int(r["samples"]) for r in scored} == {(end - 1 - 8 - 3) * 14}
        assert all(9 <= int(r["frame"]) < end - 3 for r in scored)
    track = runners(1)[:165, :, :4].copy()

    def scores_for_tail():
        return list(check_players("UltimateTrack", "3_1_14", 0, track, 15))

    valid = scores_for_tail()
    track[0] = 1e4
    track[162:] = -1e4
    assert scores_for_tail() == valid
