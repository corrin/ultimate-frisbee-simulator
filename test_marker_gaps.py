import csv
from collections import Counter

import numpy as np
import pytest

from marker_gaps import FIRST, LAST, reflections, review
from optitrack import ROOT, capture


def test_named_disc_markers_and_unassigned_reflections():
    take, raw = capture(), reflections()
    before = take.copy()
    rows = review(take, raw)
    np.testing.assert_array_equal(take, before)
    assert [row["frame"] for row in rows] == list(range(FIRST, LAST + 1))
    assert Counter(r["status"] for r in rows) == {
        "named": 36,
        "outside": 5,
        "incomplete": 3,
    }
    for row in rows:
        frame = row["frame"]
        if row["status"] == "named":
            assert row["order"] == "0 1 2" and row["within"] == 1
            assert row["rmsM"] <= row["limitM"] < row["nextM"]
            assert row["pivotResidual"] < 0.0012
            assert row["tiltResidual"] < 0.65
            assert (
                abs(np.linalg.norm([row[k] for k in ("qx", "qy", "qz", "qw")]) - 1)
                < 1e-10
            )
            continue
        assert "x" not in row and "qw" not in row
        assert row["within"] == 0
        if frame in (192, 193, 195):
            assert row["orders"] == 0 and "order" not in row
        else:
            assert frame in (170, 191, 194, 196, 198)
            assert row["orders"] == (24 if frame == 170 else 6)
            assert row["order"] == "7 5 6"
            assert row["limitM"] < row["rmsM"] < row["nextM"]


def test_a_disc_trio_needs_unique_geometry_and_the_expected_channel_order():
    take, raw = capture(), reflections()
    raw[170, [7, 5, 6]] = raw[169, :3]
    assert review(take, raw)[170 - FIRST]["status"] == "compatible"
    raw[170, 8] = raw[170, 7]
    assert review(take, raw)[170 - FIRST]["status"] == "disputed"
    raw[170, 7, 0] = np.nan
    assert review(take, raw)[170 - FIRST]["status"] == "other labels"
    raw[169, 2, 1] = np.nan
    with pytest.raises(ValueError, match="template"):
        review(take, raw)


def test_the_extra_disc_pose_cannot_change_the_original_score():
    with (ROOT / "reports/marker-origin.csv").open() as f:
        original = list(csv.DictReader(f))
    with (ROOT / "reports/marker-check.csv").open() as f:
        checks = list(csv.DictReader(f))
    assert len(checks) == len(original) == 96
    for initial, check in zip(original, checks, strict=True):
        for key in ("engine", "centre", "plate", "degree", "start"):
            assert initial[key] == check[key]
        assert float(initial["worst"]) == pytest.approx(float(check["originalWorst"]))
        assert max(float(initial["worst"]), float(check["miss197"])) == pytest.approx(
            float(check["extraWorst"])
        )
        for key, original_key, extra, miss in [
            ("rms", "originalRMS", "extraRMS", "miss197"),
            ("normalRMS", "originalNormal", "extraNormal", "tilt197"),
        ]:
            if initial["engine"] == "gravity" and key == "normalRMS":
                assert check[original_key] == check[extra] == check[miss] == ""
                continue
            assert float(initial[key]) == pytest.approx(float(check[original_key]))
            assert float(check[extra]) ** 2 == pytest.approx(
                (24 * float(initial[key]) ** 2 + float(check[miss]) ** 2) / 25
            )
