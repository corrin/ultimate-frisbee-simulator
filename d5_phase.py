"""Attempt the three D5 orders at supported CMU walking phases."""

import csv
import json
from functools import partial
from pathlib import Path

import numpy as np
import torch

from d5_cut import run
from ground_cut import support
from square_probe import u9_start


def attempt(clip, phase, bundle, dt):
    play = json.loads(Path("examples/cut.json").read_text())
    if clip != "CMU_047_01":
        play = json.loads(Path("examples/d5-turn.json").read_text())
    start = round(10 * play["start_s"])
    log, stop = [], {}
    initial = partial(u9_start, clip_id=clip, frame=phase)
    run(
        play,
        None,
        bundle,
        stop,
        square_start=initial,
        physics_dt=dt,
        observe=lambda feet, ground: support(log, feet, set(ground)),
    )
    with open("data/2_10.csv") as stream:
        recorded = np.array(
            [
                [float(r["x"]), float(r["y"])]
                for r in csv.DictReader(stream)
                if r["id"] == "5" and start <= int(r["frame"]) <= 190
            ]
        )
    xy = np.array([s["xy"] for s in log]) + play["players"]["D5"]["xy_m"]
    v = np.array([s["v"] for s in log])
    expected = np.array([s["expected_v"] for s in log])
    residual = np.linalg.norm(v[1:] - expected[:-1], axis=1)
    positions = xy[:: round(0.1 / dt)][:56]
    error = np.linalg.norm(positions - recorded[: len(positions)], axis=1)
    excess = max((f["load"] - f["normal"]) * dt for s in log for f in s["feet"])
    # Require motion away from the outgoing aim immediately before the cue.
    toward = play["decisions"][-1]["target_m"] - np.array(
        play["decisions"][-2]["target_m"]
    )
    cue = round((16.8 - play["start_s"]) / dt)
    crossed = None
    if len(v) > cue and v[cue - 1] @ toward < 0:
        crossed = next((i * dt for i in range(cue, len(v)) if v[i] @ toward > 0), None)
    row = {
        "start": start,
        "clip": clip,
        "phase": phase,
        "bundle": bundle,
        "dt": dt,
        "samples": len(positions),
        "max_error_m": max(error),
        "excess_Ns": excess,
        "velocity_residual": max(residual),
        "crossing": crossed,
        "fall": stop.get("elapsed_s"),
        "rejected": bool(
            stop or excess > 1e-6 or max(residual) > 1e-6 or crossed is None
        ),
    }
    print(row, flush=True)
    return row, log


if __name__ == "__main__":
    torch.set_num_threads(1)
    rows = []
    worst = None
    for clip, phase in [
        ("CMU_047_01", 34),
        ("CMU_047_01", 37),
        ("CMU_047_01", 38),
        ("CMU_075_01", 77),
        ("CMU_075_03", 30),
        ("CMU_075_11", 43),
    ]:
        for bundle in ("locomotion", "general"):
            for dt in (0.005, 0.0025):
                row, log = attempt(clip, phase, bundle, dt)
                rows.append(row)
                if not worst or row["max_error_m"] > worst["max_error_m"]:
                    worst = row
                    Path("reports/d5-worst.json").write_text(
                        json.dumps({"row": row, "trace": log}, allow_nan=False)
                    )
    with open("reports/d5-phase.csv", "w", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)
