import csv

import numpy as np
from scipy.spatial.transform import Rotation

from marker_origin import as_centre, disc_offset
from optitrack import CHECK, ROOT, capture, launch, plate_frame


def test_the_marker_circle_follows_the_spinning_plate():
    take = capture()
    initial = take.copy()
    offset = disc_offset(take)
    assert 0.015 < np.linalg.norm(offset) < 0.0152
    centred = as_centre(take, offset)
    np.testing.assert_array_equal(take, initial)
    np.testing.assert_array_equal(centred[:, :6], take[:, :6])
    np.testing.assert_array_equal(centred[:, 9:], take[:, 9:])
    frames = np.r_[159:170, CHECK]
    markers = take[frames, 10:22].reshape(-1, 3, 4)[:, :, :3]
    radii = np.linalg.norm(markers - centred[frames, None, 6:9], axis=2)
    np.testing.assert_allclose(radii, radii.mean(), atol=4e-6)
    assert 0.064 < radii.mean() < 0.065
    np.testing.assert_array_equal(np.isnan(take), np.isnan(centred))


def test_an_offset_needs_only_the_initial_marker_geometry_and_launch_window():
    take = capture()
    plate = plate_frame(take, "markers")
    for frame in (165, 169):
        short = take[: frame + 1]
        ring = as_centre(short, disc_offset(short))
        other = as_centre(take, -disc_offset(take))
        for degree in (1, 2):
            p, v, r, w = launch(short, frame, degree, plate)
            a, b, u, q = launch(ring, frame, degree, plate)
            c, d, *_ = launch(other, frame, degree, plate)
            np.testing.assert_allclose(a + c, 2 * p)
            np.testing.assert_allclose(b + d, 2 * v)
            np.testing.assert_allclose((u * r.inv()).as_matrix(), np.eye(3), atol=1e-12)
            np.testing.assert_allclose(q, w)
            assert 0.38 < np.linalg.norm(v - b) < 0.52
            np.testing.assert_allclose(
                a - p, Rotation.from_quat(take[frame, 2:6]).apply(disc_offset(short))
            )


def test_a_different_marker_phase_preserves_a_disc_with_wobble():
    with (ROOT / "reports/marker-phase.csv").open() as f:
        report = list(csv.DictReader(f))
    assert len({row["throw"] for row in report}) == 4
    assert len(report) == 4 * 3 * 4
    for r in report:
        assert r["phase"] in {"45", "90", "180"}
        assert r["engine"] in {"disc120", "disc240", "TDisc", "gravity"}
        assert float(r["maxNormalDeg"]) < 1e-6
        assert float(r["maxPositionM"]) < 1e-8
        if (r["throw"], r["engine"]) == ("O6", "gravity"):
            assert abs(float(r["ground"]) - float(r["turnedGround"])) < 1e-8
        else:
            assert r["ground"] == r["turnedGround"] == ""
