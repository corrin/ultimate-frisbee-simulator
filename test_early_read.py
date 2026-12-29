import csv
import json

import numpy as np
import pytest

from early_read import (
    FILM,
    FIRST,
    RATE,
    ROOT,
    STARTS,
    available_pairs,
    clock,
    observations,
)


def test_each_early_look_uses_only_the_recording_prefix_at_all_three_alignments():
    marks = observations()
    for frame, last in zip(STARTS, [274, 281, 292, 294], strict=True):
        ready = available_pairs(marks, frame)
        assert ready[0, 0] == FIRST and ready[-1, 0] == last
        for anchor in FILM["release"]:
            assert (last - FIRST) * RATE <= clock(frame, anchor)
        masked = marks.copy()
        masked[masked[:, 0] > last, 1:] = np.nan
        np.testing.assert_array_equal(available_pairs(masked, frame), ready)
        incomplete = marks[marks[:, 0] != last]
        with pytest.raises(ValueError, match="Incomplete approach"):
            available_pairs(incomplete, frame)
    with (ROOT / "reports/early-checks.csv").open() as f:
        late = list(csv.DictReader(f))
    assert [int(m["video"]) for m in late] == list(range(298, 325))
    for anchor in FILM["release"]:
        assert (298 - FIRST) * RATE > clock(25, anchor)
    assert (297 - FIRST) * RATE < clock(25, max(FILM["release"]))


def test_only_a_disc_state_crosses_from_the_camera_to_each_seven_a_side_run():
    initial = json.loads((ROOT / "examples/early-openings.json").read_text())
    original = json.loads((ROOT / "examples/clip5-airborne.json").read_text())
    assert list(initial) == list(map(str, STARTS))
    for frame, shots in initial.items():
        assert set(shots) == {"forehand", "backhand"}
        for kind, state in shots.items():
            assert set(state) == {"position", "velocity", "orient", "omega"}
            assert np.linalg.norm(state["orient"]) == pytest.approx(1)
            if frame == "25":
                for key, vector in state.items():
                    np.testing.assert_allclose(
                        vector, original[kind][key], atol=1e-7, rtol=0
                    )
