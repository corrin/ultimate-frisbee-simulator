import csv
import json
from pathlib import Path

import numpy as np
import pytest

from swings import trial


def test_cmu_peaks_have_no_release_labels():
    display = json.loads(Path("reports/swing-poses.json").read_text())
    assert len(display) == 18
    for name, play in display.items():
        frames = play["poses"]
        assert len(frames) == 61
        np.testing.assert_allclose(
            np.diff([s["t"] for s in frames]), 1 / 120, atol=2e-6
        )
        if name.startswith("O6/"):
            assert frames[30 + play["key"]]["t"] == 1.4
            assert frames[30]["right"] == max(
                s["right"] for s in frames[: 28 + play["key"]]
            )
        else:
            assert play["key"] is None
            assert frames[30]["right"] == max(s["right"] for s in frames)
            assert frames[30]["frame"] == {"79_92": 394, "124_09": 1409}[name]


def test_traces_cover_both_throws_across_powers_and_full_filter_windows():
    with Path("reports/swings.csv").open() as f:
        rows = list(csv.DictReader(f))
    assert len(rows) == 3 * (2 + 16 + 12)
    for r in rows:
        if not r["trial"].startswith("O"):
            assert not r["release_s"] and not r["key_flexion_deg"]
            continue
        half = float(r["window_steps"]) * float(r["dt"]) / 2
        assert float(r["peak_s"]) + half <= float(r["release_s"]) + 1e-8
        if r["trial"].startswith("O7/"):
            assert float(r["last_wrist_step_mps"]) < 0.02
            assert abs(float(r["last_flexion_dps"])) < 0.01
            assert (r["edge_peak"] == "True") == (half == pytest.approx(0.05))
    with Path("reports/backhand-release.csv").open() as f:
        labels = list(csv.DictReader(f))
    assert {(int(r["posture"]), float(r["dt"])) for r in labels} == {
        (p, dt) for p in (63, 64) for dt in (0.0038, 0.01)
    }
    assert all(float(r["elbow_dps"]) > 0 for r in labels)


def test_follow_through_does_not_change_the_pre_release_peak():
    opening = json.loads(Path("reports/swing-poses.json").read_text())[
        "O6/forehand/square"
    ]
    samples = [
        {
            "t": row["t"],
            "flexion": row["flexion"],
            **{
                joint: dict(zip("xyz", v, strict=True))
                for joint, v in row["joints"].items()
            },
        }
        for row in opening["poses"]
    ]
    track = {"dt": 1 / 120, "samples": samples, "key": 1.4}
    before, _ = trial("O7/sample", track, 7)
    samples[36]["wristR"]["x"] += 1
    after, _ = trial("O7/sample", track, 7)
    assert before == after
    samples.pop(34)
    with pytest.raises(ValueError, match="uninterrupted"):
        trial("O7/sample", track, 7)
