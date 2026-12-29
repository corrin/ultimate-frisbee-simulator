from pathlib import Path

import numpy as np
import pytest
from scipy.spatial.transform import Rotation

from f2302 import LAUNCHES, OBSERVED, compare_launch, release


def test_wobbling_release_in_engine_axes():
    launch = LAUNCHES["table"]
    _, request, body, _ = release(launch)
    np.testing.assert_allclose(request["position"], [-0.9, 0.91, -0.63])
    np.testing.assert_allclose(request["velocity"], [13.42, -0.001, -0.41])
    np.testing.assert_allclose(request["omega"], [-14.611782, 1.48, -51.135609])
    ref = Rotation.from_euler("XY", [-0.07, -0.21])
    np.testing.assert_allclose(body.as_matrix(), ref.as_matrix(), atol=1e-12)
    motor = Rotation.from_quat(request["orient"])
    np.testing.assert_allclose(
        motor.apply([0, 0, 1]), ref.apply([0, 0, 1])[[0, 2, 1]] * [1, 1, -1]
    )
    _, other, _, _ = release((*launch[:8], 0, *launch[9:]))
    assert request == other


def test_f2302_camera_windows():
    runs = list(compare_launch(LAUNCHES["table"]))
    assert list(OBSERVED) == [0.15, 1.4]
    early, late, _, fine, _, landed = runs
    assert early[2] == 0.15 and late[2] == fine[2] == landed[2] == 1.4
    assert np.linalg.norm(np.subtract(early[-1], OBSERVED[0.15])) < 0.1
    assert late[-1] is fine[-1] is None
    assert late[-2] == pytest.approx(168 / 120)
    assert fine[-2] == pytest.approx(335 / 240)
    assert landed[-1] is None and landed[-2] == pytest.approx(0.529, abs=0.002)
    _, rounded, _, fine, *_ = compare_launch(LAUNCHES["appendix"])
    np.testing.assert_allclose(rounded[-1], [13.366, -2.418, -0.064], atol=0.002)
    assert np.linalg.norm(np.subtract(rounded[-1], fine[-1])) < 0.002


@pytest.mark.skipif(
    not Path("upstream/tdisc/frispy/disc.py").exists(), reason="TDisc checkout required"
)
def test_ultrastar_camera_window():
    late = list(compare_launch(LAUNCHES["table"], True))[-1]
    assert late[:4] == ("TDisc", None, 1.4, None)
    np.testing.assert_allclose(late[-1], [14.800, -0.799, -0.366], atol=0.002)
