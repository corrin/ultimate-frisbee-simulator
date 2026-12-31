"""Check the two claps and arm-count counterexamples from UCF101."""

import csv

import numpy as np
import pytest

from catch_moments import BOOK, ROOT, catch_frames, marks_at_hands, results


def test_clap_wrist_gaps_narrow_across_models_and_crop_choices():
    rows = list(results())
    with (ROOT / "reports/catch-moments.csv").open(newline="") as f:
        _, *saved = csv.reader(f)
    assert len(rows) == len(saved) == 84
    for r, s in zip(rows, saved, strict=True):
        assert list(map(str, r[:6])) == s[:6]
        np.testing.assert_allclose(r[6:], np.array(s[6:], float), rtol=1e-10)

    for case in BOOK["cases"]:
        motion = [r for r in rows if r[0] == case["clip"]]
        if case["attempt"] == "unresolved":
            assert not motion
            continue
        assert len(motion) == 12
        before = [r for r in motion if r[1] < 0]
        end = [r for r in motion if r[1] == 0]
        assert len(before) == len(end) == 6
        # Wrist order in the image can swap when the player turns.
        if case["attempt"] == "clap":
            assert all(r[-2] < 0 < r[-1] for r in before)
            assert max(r[-3] for r in end) < min(r[-3] for r in before)
        if case["attempt"] == "highPair":
            assert all(r[-1] < 0 for r in end)
        if case["attempt"] == "single":
            assert all(r[-3] > 80 for r in end)

    contest = [r for r in rows if r[0].endswith("g22_c05") and r[1] < 0 and r[2] == -2]
    assert len(contest) == 2 and all(r[6] > 30 for r in contest)


def test_layout_without_a_disc_scale_cannot_measure_wrist_distance():
    case, = (p for p in BOOK["cases"] if p["title"] == "Layout")
    with pytest.raises(ValueError, match="disc scale"):
        marks_at_hands(case, case["observations"][0], {})


def test_repeated_labels_and_repeated_frames_are_separate_failures(tmp_path):
    with (ROOT / "reports/catch-clock.csv").open(newline="") as f:
        rows = list(csv.DictReader(f))
    assert len({r["clip"] for r in rows}) == len(rows) == 125
    assert sum(int(r["keptOfSix"]) < 6 for r in rows) == 11
    assert all(r["label"] == "True" for r in rows)
    assert all(r["minusOne"] == "False" for r in rows
               if r["clip"].endswith(("g08_c04", "g19_c06")))
    path = tmp_path / "labels.txt"
    path.write_text("FrisbeeCatch/v_FrisbeeCatch_g08_c04 102 1/1/1\n" * 2)
    with pytest.raises(ValueError, match="single completion"):
        catch_frames(path)
