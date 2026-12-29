"""Regression checks for the frozen Q2 sequence 10 benchmark."""

import json
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).parent
PYTHON = ROOT / ".venvs/cut/Scripts/python.exe"


@pytest.mark.skipif(not PYTHON.exists(), reason="Run setup_d5.ps1 for the D5 grader")
@pytest.mark.parametrize(
    "case",
    [
        "observed_failure",
        "missing_tick",
        "changed_aim",
        "invalid_xy",
        "altered_xy",
        "wrong_velocity",
        "shifted_clock",
        "wrong_axes",
        "no_support",
        "wrong_clip",
    ],
)
def test_d5_grading(tmp_path, case):
    for name in ["reports", "examples", "data"]:
        (tmp_path / name).mkdir()
    for name in ["examples/cut.json", "data/2_10.csv"]:
        (tmp_path / name).write_bytes((ROOT / name).read_bytes())
    motion = Path("reports/d5-motion.json")
    trial = json.loads((ROOT / motion).read_text())
    if case == "missing_tick":
        del trial["samples"][25]
    elif case == "wrong_axes":
        trial["axes"] = [1, 1]
    elif case == "no_support":
        trial["samples"][0]["feet"] = []
    elif case == "wrong_clip":
        trial["entry"][0] = "CMU_075_03"
    elif case == "changed_aim":
        trial["play"]["decisions"][1]["target_m"] = [47, 32]
    elif case == "invalid_xy":
        trial["samples"][25]["xy"][0] = None
    elif case == "altered_xy":
        trial["samples"][25]["xy"][0] += 1
    elif case == "wrong_velocity":
        trial["samples"][0]["qvel"][0] += 1
    elif case == "shifted_clock":
        trial["play"]["start_s"] += 0.1
        trial["play"]["end_s"] += 0.1
        (tmp_path / "examples/cut.json").write_text(json.dumps(trial["play"]))
        for row in trial["samples"]:
            row["t"] = round(row["t"] + 0.1, 3)
    (tmp_path / motion).write_text(json.dumps(trial))
    result = subprocess.run(
        [PYTHON, ROOT / "grade_d5.py"],
        cwd=tmp_path,
        capture_output=True,
        text=True,
        check=False,
    )
    report = Path("reports/d5-comparison.csv")
    if case == "observed_failure":
        assert result.returncode == 0, result.stderr
        assert (tmp_path / report).read_text() == (ROOT / report).read_text()
    else:
        assert result.returncode != 0
        assert not (tmp_path / report).exists()


@pytest.mark.skipif(not PYTHON.exists(), reason="Run setup_d5.ps1 for the D5 grader")
def test_m02_contact_has_to_land_on_the_next_control_tick():
    subprocess.run(
        [
            PYTHON,
            "-c",
            """
import json
from pathlib import Path
from grade_d5 import matched
trial = json.loads(Path("reports/m02/cut-general.json").read_text())
play = json.loads(Path("examples/cut.json").read_text())
assert len(matched(trial, play)) == 15
trial["failure"]["elapsed_s"] += 0.0004
try:
    matched(trial, play)
except ValueError as exc:
    assert "terminal contact" in str(exc)
else:
    raise AssertionError("Accepted a termination between control ticks")
""",
        ],
        cwd=ROOT,
        check=True,
    )


def test_m02_terminations_are_unscored():
    import csv

    out = ROOT / "reports/m02"
    with (out / "scores.csv").open() as stream:
        scores = {(s["case"], s["source"]): s for s in csv.DictReader(stream)}
    with (out / "paths.csv").open() as stream:
        paths = list(csv.DictReader(stream))
    for case in ("cut", "square", "reversal"):
        for bundle in ("locomotion", "general"):
            trial = json.loads((out / f"{case}-{bundle}.json").read_text())
            assert trial["play"] == json.loads(
                (ROOT / f"examples/{case}.json").read_text()
            )
            score = scores[case, bundle]
            frames = [
                int(r["frame"])
                for r in paths
                if r["case"] == case and r["source"] == bundle
            ]
            assert len(frames) == int(score["frames"])
            if case == "cut" and bundle == "locomotion":
                assert (
                    trial["samples"]
                    == json.loads((ROOT / "reports/d5-motion.json").read_text())[
                        "samples"
                    ]
                )
                assert len(frames) == 14 and trial["failure"]["elapsed_s"] == 1.38
            if case == "reversal":
                assert len(frames) == 56 and trial["failure"] is None
                assert score["median_m"] and not score["contact_s"]
                assert (
                    float(score["turn_deg"])
                    > 0
                    > float(scores[case, "recording"]["turn_deg"])
                )
                continue
            assert trial["failure"]["nonfoot_contact"]
            assert float(score["contact_s"]) == trial["failure"]["elapsed_s"]
            assert frames[-1] / 10 <= trial["samples"][-1]["t"] < (frames[-1] + 1) / 10
            assert not any(
                score[k]
                for k in ("median_m", "turn_deg", "exit_m_s", "change", "speed2")
            )
