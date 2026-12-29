"""Run the two Q2 player 9 aims from a single CMU running state."""

import json
from pathlib import Path

import imageio.v2 as imageio
import torch

from cut_starts import FIELD_AXES, STARTS
from d5_cut import DT, run

if __name__ == "__main__":
    torch.set_num_threads(1)
    play = json.loads(Path("examples/square.json").read_text())
    out = Path("reports/m03")
    out.mkdir(exist_ok=True)
    for bundle in ("locomotion", "general"):
        failure = {}
        with imageio.get_writer(out / f"{bundle}.mp4", fps=1 / DT, quality=8) as movie:
            rows = run(play, movie, bundle, failure)
        print(
            bundle, rows[0]["feet"], rows[0]["qvel"][:2], len(rows), failure, flush=True
        )
        trial = {
            "play": play,
            "bundle": bundle,
            "samples": rows,
            "failure": failure or None,
            "entry": STARTS["U9"],
            "axes": FIELD_AXES["U9"],
        }
        (out / f"{bundle}.json").write_text(json.dumps(trial, allow_nan=False))
