import csv
from itertools import product

import numpy as np
import pytest

from square_stereo import (
    LEFT,
    MARKS,
    OFFSETS,
    SOUND,
    cross_field,
    fields,
    overlap,
    pairs,
    reviewed,
    square_turn,
)


def test_flying_plate_and_cap_use_native_exposures_and_keep_the_gaps():
    marks = reviewed()
    assert len(marks) == 91 + 45 + 22 + 24
    assert marks["left", "disc", 774]["status"] == "edge"
    assert marks["right", "disc", 391]["status"] == "edge"
    assert marks["left", "cap", 685]["status"] == "line"
    assert marks["right", "cap", 361]["status"] == "missing"
    for subject, n in (("cap", 36), ("disc", 2)):
        trials = [
            {i for i, common, _ in pairs(marks, subject, k) if common} for k in OFFSETS
        ]
        assert all(t == trials[0] and len(t) == n for t in trials)
        if subject == "disc":
            assert trials[0] == {389, 390}
        else:
            assert 361 not in trials[0] and min(trials[0]) == 336
    with SOUND.open() as stream:
        cues = list(csv.DictReader(stream))
    assert [int(c["start"]) for c in cues] == list(range(10, 15))
    for cue in cues:
        assert -0.2 < float(cue["leftFrames"]) < 0.8
        assert 0 < float(cue["correlation"]) < 0.21


def test_field_sign_and_camera_cheirality_at_midfield():
    views = fields()
    for m in (views[0][1], views[1][1]):
        assert 6 < -m[2] < 7
    points, error = cross_field([r[-4:] for r in MARKS["shoes"]], views)
    assert np.max(np.abs(points[:, 2])) < 0.1
    assert np.median(error) < 1
    row = next(xy for n, _, xy in pairs(reviewed(), "disc", 0) if n == 390)
    world, err = cross_field([row], views)
    np.testing.assert_allclose(world[0], [55.15, 42.36, 1.19], atol=0.01)
    assert err[0] < 1
    with pytest.raises(ValueError, match="behind"):
        cross_field([row[::-1]], views)


def test_cut_peak_and_disputed_depth_survive_camera_choice():
    found = list(overlap())
    assert len(found) == 426
    for r in found:
        assert r["left"] == 2 * r["right"] + r["shift"]
        assert r["s"] > 11.8 and r["status"] in ("check", "above")
        for axis in "XYH":
            assert r["low" + axis] <= r[axis.lower()] <= r["high" + axis]
    marks = reviewed()
    checked = 0
    for n, u, v in LEFT["cap"]:
        row = marks.get(("left", "cap", n))
        if row and row["status"] == "visible":
            assert np.hypot(float(row["u"]) - u, float(row["v"]) - v) < 2
            checked += 1
    assert checked >= 5
    for reg, k in product(("field", "feet"), OFFSETS):
        fair = [
            r
            for r in found
            if r["registration"] == reg
            and r["shift"] == k
            and r["subject"] == "disc"
            and r["common"]
        ]
        assert len(fair) == 2
        assert all(r["distance"] > 5 for r in fair)
    results = list(square_turn(found))
    assert len(results) == 20
    for r in results:
        assert 13 < r["peak"] < 13.2 and 55.25 < r["peakX"] < 55.35
        assert r["entryDistance"] > 1.5
        if r["period"] == "approach":
            assert r["capVx"] > 2 and r["capVy"] < 2 < r["trackVy"]
        else:
            assert r["capVx"] < 0 and r["trackVx"] < 0
