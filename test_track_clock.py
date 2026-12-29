import csv

import numpy as np

from track_clock import ROOT, check_clock, incoming, runners


def test_start_uses_only_current_and_prior_samples_and_preserves_the_raw_track():
    q = runners(5)
    starts = dict(incoming(q))
    short = dict(incoming(q[:26]))
    np.testing.assert_array_equal(q[25, 9, 2:4], [5.67, 4.15])
    for method, length in [("five", 5), ("seven", 7)]:
        np.testing.assert_array_equal(starts[method][:26], short[method])
        np.testing.assert_array_equal(
            starts[method][: length - 1], q[: length - 1, :, 2:4]
        )
        np.testing.assert_allclose(starts[method][25, 9], [6, 3.6], atol=0.05)


def test_the_peak_speed_annotation_disagrees_with_the_components_at_frame_95():
    records = list(check_clock(13))
    assert records[-1]["peakFrame"] == 95
    assert records[-1]["peakId"] == 8
    assert np.isclose(records[-1]["peak"], 187.3)
    velocity = runners(13)[95, 7, 2:4]
    np.testing.assert_array_equal(velocity, [5.30, -2.08])


def test_browser_stride_requests_match_scipy_before_motor_limits():
    with (ROOT / "reports/stride-limits.csv").open() as f:
        records = list(csv.DictReader(f))
    assert len(records) == 60
    for clip in range(1, 21):
        frames = runners(clip)
        requests = dict(incoming(frames))
        for row in records:
            if int(row["clip"]) != clip:
                continue
            expected = requests[row["method"]][int(row["frame"]), int(row["id"]) - 1]
            np.testing.assert_allclose(
                expected,
                [float(row["requestVx"]), float(row["requestVy"])],
                atol=1e-9,
                rtol=0,
            )
            assert abs(float(row["positionError"])) < 1e-8
