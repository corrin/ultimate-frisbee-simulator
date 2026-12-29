import numpy as np
import pytest
from scipy.spatial.transform import Rotation, RotationSpline

from arc_fit import shots
from flight_heading import cases, residual, turn_pass
from optitrack import PLATE, airborne, frispy_air
from release_limits import commands, groups, mean_pose, plate_angles, variants


def test_reported_release_spins_use_the_source_units_and_the_games_own_endpoints():
    with shots() as (settings, fly):
        for row, w, _ in groups():
            key = row["study"], row["group"]
            limits = commands(fly, row, w)
            assert abs(limits["missMps"]) < 1e-8
            if row["throw"] == "backhand":
                assert w == 46.5
                assert limits["gameRadSec"] == pytest.approx(-w)
            elif key == ("Sasakawa2018", "unskilled"):
                assert limits["gameRadSec"] == pytest.approx(8.3 * 2 * np.pi)
            else:
                assert limits["spinCeiling"] == 56 and limits["spin"] == 1
                assert limits["missRadSec"] > 3
            if row["study"] != "Sasakawa2018":
                continue
            start = mean_pose(settings, fly, row, limits)
            outputs = dict(variants(start, row, w))
            if row["group"] == "skilled":
                np.testing.assert_allclose(
                    plate_angles(start), [13.7, 19.4, -0.6], atol=1e-6
                )
                np.testing.assert_allclose(
                    outputs["studyRates"][3], [-2.7, -2.9, 11.5 * 2 * np.pi]
                )
            for selected in outputs.values():
                np.testing.assert_array_equal(selected[1], start[1])
                np.testing.assert_array_equal(
                    selected[2].apply(PLATE), start[2].apply(PLATE)
                )


def test_uta165_heading_failure_is_independent_of_the_rate_conversion():
    label, start, times = next(cases())
    assert label == "UTA165"
    turn = Rotation.from_euler("y", 45, degrees=True)
    other = turn_pass(start, turn)
    # Check the local rate in the solver's own output as well as its
    # reported lab rate. The first 100 ns precede the scoring window.
    clock = np.linspace(0, 1e-7, 6)
    for trial in (start, other):
        _, poses, _ = frispy_air(trial, clock)
        rate = RotationSpline(clock, poses)(clock[2], 1)
        np.testing.assert_allclose(rate, trial[3], atol=2e-5)
    base = {name: batch for name, *batch in airborne(start, times)}
    for name, *rotated in airborne(other, times):
        d = residual(base[name], rotated, turn)
        assert d["common"] == len(times)
        if name == "FrisPy":
            assert d["maxPositionM"] == pytest.approx(0.285863, abs=0.0001)
            assert d["maxNormalDeg"] > 110
        else:
            assert d["maxPositionM"] < 1e-7
            if name != "gravity":
                assert d["maxNormalDeg"] < 1e-5
