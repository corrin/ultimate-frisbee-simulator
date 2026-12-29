import json

import numpy as np
import pytest

from arc_fit import (
    FIRST,
    FIT_THROUGH,
    RATE,
    READ_AT,
    ROOT,
    TAG,
    evaluate,
    fit_flight,
    shots,
)
from shadow_pass import MARKS, geometry, observations, pass_pixels, raw_pairs, sites


def test_early_disc_samples_exclude_the_overlap_and_sun_gaps():
    assert len(raw_pairs()) == 54
    rows = observations()
    assert np.array_equal(rows[:, 0], np.r_[268:272, 273:282, 285:325])
    assert (rows[:, 0] <= FIT_THROUGH).sum() == 23
    assert np.all(rows[:, 5] > 0) and np.all(rows[:, 6] > 0)


def test_sun_projection_at_and_above_the_ufa_field():
    project, sun = geometry()
    assert np.all(sun > 0)
    p = np.array([[83.0, 40.0, 0.0], [75.0, 31.0, 2.75], [61.0, 27.0, 1.51]])
    light = pass_pixels(project, sun, p)
    np.testing.assert_allclose(light[0, :2], light[0, 2:])
    marks = np.column_stack(([1, 2], light[1:]))
    np.testing.assert_allclose(sites(project, sun, marks)[:, :3], p[1:], atol=1e-5)
    controls = np.array(MARKS["checks"], dtype=float)
    estimated = sites(project, sun, controls)
    feet = project(estimated[:, :3] * [1, 1, 0])
    assert np.max(np.linalg.norm(feet - controls[:, 5:7], axis=1)) < 12


def test_late_pixels_change_the_score_but_cannot_steer_the_airborne_disc():
    marks = observations()
    starts = json.loads((ROOT / "examples/clip5-airborne.json").read_text())
    with shots() as (settings, fly):

        def score(data):
            return evaluate(
                settings, fly, data, False, 0, "forehand", settings["spin"], "paired"
            )

        original, start = score(marks)
        assert original["success"]
        assert start is not None
        for key, value in start.items():
            np.testing.assert_allclose(value, starts["forehand"][key], atol=1e-5)
        late = marks.copy()
        late[late[:, 0] > FIT_THROUGH, 1:5] += [15, 0, 15, 0]
        after, second = score(late)
        assert after["lateRMS"] != original["lateRMS"]
        assert second == start
        assert original["siteAtTag"] == after["siteAtTag"]
        assert original["stepMiss"] < 0.01
        project, sun = geometry()
        with pytest.raises(ValueError, match="23 early"):
            fit_flight(settings, fly, late, project, sun, "forehand", settings["spin"])


def test_extra_camera_exposures_do_not_change_the_pass_at_the_possession_tag():
    opening = [68, 32, 1, 0.35, 0.30, 0.1, 0, 0]
    samples = (observations()[:, 0] - FIRST) * RATE
    with shots() as (settings, fly):
        for half in (True, False):
            args = ("forehand", settings["spin"], opening)
            sparse = fly(*args, [READ_AT, TAG], half)
            dense = fly(*args, np.r_[samples, TAG], half)
            assert dense["end"] == sparse["end"]
