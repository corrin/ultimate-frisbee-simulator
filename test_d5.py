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
