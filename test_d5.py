"""Regression checks for the frozen Q2 sequence 10 benchmark."""
import json
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).parent
PYTHON = ROOT / ".venv/cut/Scripts/python.exe"


@pytest.mark.skipif(not PYTHON.exists(), reason="Run setup_d5.ps1 for the D5 grader")
@pytest.mark.parametrize("case", ["complete", "missing_tick", "changed_aim", "invalid_xy"])
def test_d5_grading(tmp_path, case):
    for name in ["reports", "examples", "data"]:
        (tmp_path / name).mkdir()
    for name in ["examples/cut.json", "data/2_10.csv"]:
        (tmp_path / name).write_bytes((ROOT / name).read_bytes())
    motion = Path("reports/d5-motion.json")
    trial = json.loads((ROOT / motion).read_text())
    if case == "missing_tick":
        del trial["samples"][50]
    elif case == "changed_aim":
        trial["play"]["decisions"][1]["target_m"] = [47, 32]
    elif case == "invalid_xy":
        trial["samples"][50]["xy"][0] = None
    (tmp_path / motion).write_text(json.dumps(trial))
    result = subprocess.run(
        [PYTHON, ROOT / "grade_d5.py"], cwd=tmp_path, capture_output=True, text=True
    )
    report = Path("reports/d5-comparison.csv")
    if case == "complete":
        assert result.returncode == 0, result.stderr
        assert (tmp_path / report).read_text() == (ROOT / report).read_text()
    else:
        assert result.returncode != 0
        assert not (tmp_path / report).exists()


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
            assert trial["play"] == json.loads((ROOT / f"examples/{case}.json").read_text())
            score = scores[case, bundle]
            frames = [int(r["frame"]) for r in paths if r["case"] == case and r["source"] == bundle]
            assert len(frames) == int(score["frames"])
            if case == "cut" and bundle == "locomotion":
                assert trial["samples"] == json.loads((ROOT / "reports/d5-motion.json").read_text())["samples"]
                assert len(frames) == 56 and float(score["worst_frame"]) == 148
                continue
            assert trial["failure"]["nonfoot_contact"]
            assert float(score["contact_s"]) == trial["failure"]["elapsed_s"]
            assert frames[-1] / 10 <= trial["samples"][-1]["t"] < (frames[-1] + 1) / 10
            assert not any(score[k] for k in ("median_m", "turn_deg", "exit_m_s", "change"))
