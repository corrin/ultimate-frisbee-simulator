"""U9 field registration, moving starts and clock checks."""

import csv
import json
from pathlib import Path

import numpy as np

from cut_starts import FIELD_AXES, STARTS
from square_frame import u9_field_to_motor

OUT = Path(__file__).resolve().parent / "reports"
PLAY = json.loads((OUT.parent / "examples/square.json").read_text())


def test_track_y_turns_toward_the_camera_in_a_z_up_world():
    # A field runner going right sees the near sideline on their right.
    rotation = u9_field_to_motor([3, 0], [0, 3])
    np.testing.assert_allclose(rotation.apply([1, 0, 0]), [0, 1, 0], atol=1e-12)
    np.testing.assert_allclose(rotation.apply([0, 1, 0]), [1, 0, 0], atol=1e-12)
    np.testing.assert_allclose(rotation.apply([0, 0, 1]), [0, 0, -1], atol=1e-12)
    control = u9_field_to_motor([3, 0], [0, 3], mirror=True)
    np.testing.assert_allclose(control.apply([0, 1, 0]), [-1, 0, 0], atol=1e-12)


def test_mocapact_keeps_real_entry_states_and_maps_each_recording_to_its_own_axes():
    for case, player in (("cut", "D5"), ("square", "U9"), ("reversal", "S797295")):
        first = []
        for bundle in ("general", "locomotion"):
            run = json.loads((OUT / f"m02/{case}-{bundle}.json").read_text())
            if case == "square":
                assert run == json.loads((OUT / f"m03/{bundle}.json").read_text())
            assert run["entry"] == list(STARTS[player])
            assert run["axes"] == list(FIELD_AXES[player])
            rows = run["samples"]
            first.append([rows[0]["qpos"], rows[0]["qvel"]])
            assert rows[0]["feet"]
            start = run["play"]["players"][player]
            v = np.multiply(rows[0]["qvel"][:2], run["axes"])
            assert 0 < np.linalg.norm(v - start["velocity_m_s"]) <= 0.10
            for row in rows:
                pos = np.multiply(row["qpos"][:2], run["axes"]) + start["xy_m"]
                np.testing.assert_allclose(row["xy"], pos, atol=1e-8, rtol=0)
        assert first[0] == first[1]


def test_mvae_first_eligible_entry_uses_only_the_two_locked_aims():
    for filename, mirrored in (("mvae", False), ("mvae-mirror", True)):
        trial = json.loads((OUT / f"m03/{filename}.json").read_text())
        assert trial["mirrored"] is mirrored
        assert trial["seed"] == 0 and trial["entry_tick"] == 143
        samples = trial["samples"]
        assert len(samples) == 166
        assert samples[0]["xy_m"] == PLAY["players"]["U9"]["xy_m"]
        assert -0.01 <= min(samples[0]["toe_z_m"]) <= 0.03
        for tick, row in enumerate(samples):
            assert row["tick"] == tick
            assert row["target_m"] == PLAY["decisions"][int(tick >= 36)]["target_m"]
            if tick:
                measured = 30 * np.subtract(row["xy_m"], samples[tick - 1]["xy_m"])
                np.testing.assert_allclose(measured, row["velocity_m_s"], atol=1e-9)
    with (OUT / "m03/mvae-entries.csv").open() as stream:
        scores = list(csv.DictReader(stream))
    assert [int(row["seed"]) for row in scores] == list(range(32))
    assert [row["seed"] for row in scores if not row["entry"]] == ["31"]
    assert all(
        row["trajectory_pass"] == "False" and float(row["p95_m"]) > 1.5
        for row in scores
        if row["entry"]
    )


def test_unreached_u9_cues_have_no_plant_and_d5_survives_until_its_cue():
    with (OUT / "traction.csv").open() as stream:
        square = list(csv.DictReader(stream))
    assert len(square) == 6
    for row in square:
        assert float(row["fall"]) < float(row["cue"])
        assert not row["feet"] and not row["reverse"]
        if row["shared_steps"]:
            assert int(row["shared_steps"]) == round(float(row["fall"]) / 0.005)
    with (OUT / "d5-cues.csv").open() as stream:
        cues = list(csv.DictReader(stream))
    assert len(cues) == 12
    for row in cues:
        cue = float(row["cue_s"])
        assert row["loaded_at_cue"] and float(row["fall"]) > cue
        assert int(row["shared_steps"]) == round(min(0.6, cue) / float(row["dt"]))
        assert row["rejected"] == "True"
        if row["crossing"]:
            assert cue <= float(row["crossing"]) < float(row["fall"])
