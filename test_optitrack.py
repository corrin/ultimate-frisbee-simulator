import numpy as np
import pytest
from scipy.spatial.transform import Rotation

from optitrack import (
    CHECK,
    LAB,
    PLATE,
    ROOT,
    TAKE,
    capture,
    compare,
    frispy_state,
    launch,
    plate_frame,
    predict,
)


def test_wobbling_pose_across_engine_axes():
    attitude = Rotation.from_euler("XYZ", [-1.1, 0.2, -2.6])
    state = (
        np.array([0.12, 1.5, -0.7]),
        np.array([0.1, 1.2, 7]),
        attitude,
        np.array([2.5, -4.2, -26.0]),
    )
    disc = frispy_state(*state)
    disc.compute_trajectory(flight_time=0.01, n_times=2)
    q = disc.eom.geometric_quantities(
        disc.phi,
        disc.theta,
        LAB.apply(state[1]),
        np.array([disc.dphi, disc.dtheta, disc.dgamma]),
    )
    np.testing.assert_allclose(q["w_lab"], (LAB * attitude).apply(state[3]), atol=1e-8)
    runs = {
        name: (x, r)
        for name, x, r in predict(state, np.array([0, 0.01, 0.02, 0.05]), tdisc=False)
    }
    for xyz, rot in runs.values():
        np.testing.assert_allclose(xyz[0], state[0], atol=1e-10)
        np.testing.assert_allclose(
            rot[0].apply(PLATE), attitude.apply(PLATE), atol=1e-10
        )
    np.testing.assert_allclose(runs["disc120"][0], runs["disc240"][0], atol=1e-4)
    assert runs["gravity"][0][-1, 1] == pytest.approx(
        1.5 + 1.2 * 0.05 - 0.5 * 9.81 * 0.05**2
    )


@pytest.mark.skipif(not TAKE.is_file(), reason="UTAFrisbee checkout required")
def test_optitrack_keeps_scoring_samples_out_of_initial_state():
    take = capture()
    assert len(CHECK) == 24 and np.isnan(take[170, 2]) and np.isnan(take[191, 2])
    plate = plate_frame(take, "markers")
    pos, v, rot, w = launch(take, 165, 2, plate)
    assert np.linalg.norm(v) == pytest.approx(7.18624, abs=0.0001)
    assert w[2] == pytest.approx(-28.54557, abs=0.0001)
    changed = take.copy()
    changed[CHECK, 2:9] = np.nan
    x, speed, orientation, spin = launch(
        changed, 165, 2, plate_frame(changed, "markers")
    )
    for u, y in [
        (pos, x),
        (v, speed),
        (rot.as_quat(), orientation.as_quat()),
        (w, spin),
    ]:
        np.testing.assert_array_equal(u, y)
    with pytest.raises(ValueError, match="Missing observed pose"):
        list(compare(changed, 165, 2, "markers"))
    with pytest.raises(ValueError, match="Incomplete launch window"):
        launch(take, 171, 2, plate)


@pytest.mark.skipif(not TAKE.is_file(), reason="UTAFrisbee checkout required")
def test_observed_flight_and_plate():
    include = (ROOT / "upstream/tdisc/frispy/disc.py").exists()
    results = {
        r["engine"]: r for r in compare(capture(), 165, 2, "markers", tdisc=include)
    }
    assert results["disc120"]["rms"] == pytest.approx(0.12140, abs=0.0001)
    assert results["disc120"]["worstFrame"] == 202
    assert results["FrisPy"]["normalRMS"] > 50
    assert results["disc240"]["rms"] == pytest.approx(
        results["disc120"]["rms"], abs=0.0001
    )
    if include:
        assert results["TDisc"]["normalRMS"] == pytest.approx(4.596, abs=0.01)
