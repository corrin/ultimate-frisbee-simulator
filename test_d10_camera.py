import json

import numpy as np
import pytest

from d10_camera import (
    FILM4,
    SITES,
    compare,
    field_only,
    incoming_velocity,
    observations,
    runners,
    timing,
)


def test_d10_is_absent_from_both_clock_checks():
    view, _ = field_only()
    for key in ["early", "later"]:
        assert all(i != 10 for _, feet in FILM4[key] for i, _, _ in feet)
        scores = np.array(list(timing(view, key, runners(4))))
        assert scores[scores[:, 1].argmin(), 0] == 0
    assert max(n for n, _ in FILM4["early"]) < min(n for n, *_ in observations())


def test_d10_starts_need_contiguous_marked_shadows_and_preserve_camera_direction():
    view, sun = field_only()
    marks = observations()
    track = runners(4)
    rows = list(compare(view, sun, marks, track))
    assert [r["frame"] for r in rows] == [*range(54, 66), *range(69, 75)]
    assert json.loads(SITES.read_text()) == [
        {k: r[k] for k in ["frame", "x", "y"]} for r in rows
    ]
    for r in rows:
        if r["plantV"] is not None:
            assert abs(r["siteV"] - r["plantV"]) < abs(r["trackV"] - r["plantV"])
    assert track[61, 9, 3] < 0
    expected = incoming_velocity(rows, 61)
    assert expected[1] > 0
    with pytest.raises(ValueError, match="Incomplete D10"):
        incoming_velocity(rows, 72)
    # The script cannot use a future pair to refine the opening vector.
    prefix = marks[marks[:, 0] <= 171]
    earlier = list(compare(view, sun, prefix, track))
    np.testing.assert_array_equal(incoming_velocity(earlier, 61), expected)
