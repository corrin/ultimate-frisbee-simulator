"""Inspect U9 and D5 turns after the motion controller has finished."""

import argparse
import hashlib
import json
from itertools import product
from pathlib import Path

import numpy as np
import pandas as pd
from shapely import LineString, box

from grade_d5 import cut_metrics, recorded_cut
from square_lane import path_score

HZ = 60
OUT = Path("reports/m03")


def panel_clearance(trace):
    # The course contains axis-aligned boxes. The native simulation object
    # checks a 0.6 m radius. Include the straight approach and all cut steps.
    paths = [
        LineString([[s[name][0], s[name][2]] for s in trace["runup"] + trace["cut"]])
        for name in ("proxy", "hips")
    ]
    return min(
        line.distance(box(x - w / 2, z - d / 2, x + w / 2, z + d / 2))
        for (x, _, z), (w, _, d) in trace["obstacles"]
        for line in paths
    )


def toe_locks(points, identity):
    for side, foot in enumerate(("left", "right")):
        locked = np.flatnonzero([s["lock"][side] for s in points])
        for ticks in np.split(locked, np.flatnonzero(np.diff(locked) != 1) + 1):
            if not len(ticks):
                continue
            group = [points[i] for i in ticks]
            pose = np.array([s[foot] for s in group])
            target = np.array([s["toes"][side]["point"] for s in group])
            blend = np.array([s["toes"][side]["blended"] for s in group])
            raw = np.array([s["toes"][side]["input"] for s in group])
            np.testing.assert_allclose(target - target[0], 0, atol=1e-8)
            toe_step = np.linalg.norm(np.diff(pose[:, [0, 2]], axis=0), axis=1)
            drifts = np.linalg.norm(pose[:, [0, 2]] - pose[0, [0, 2]], axis=1)
            record = {
                **identity,
                "side": foot,
                "start": ticks[0],
                "last": ticks[-1],
                "max_travel_m": drifts.max(),
                "lowest_m": pose[:, 1].min(),
                "highest_m": pose[:, 1].max(),
                "max_lock_gap_m": np.max(np.linalg.norm(pose - target, axis=1)),
            }
            if len(toe_step):
                k = toe_step.argmax()
                record.update(
                    step_tick=ticks[k + 1],
                    step_m=toe_step[k],
                    blend_step_m=np.linalg.norm(
                        blend[k + 1, [0, 2]] - blend[k, [0, 2]]
                    ),
                    input_step_m=np.linalg.norm(raw[k + 1, [0, 2]] - raw[k, [0, 2]]),
                    step_from_y=pose[k, 1],
                    step_to_y=pose[k + 1, 1],
                    step_after_100ms_m=toe_step[6:].max()
                    if len(toe_step) > 6
                    else None,
                )
            yield record


def score(trace, name, identity):
    play = json.loads(Path("examples", name + ".json").read_text())
    if trace["play"] != play:
        raise ValueError("Wrong Ultimate orders")
    (p,) = play["players"].values()
    launch = complex(*p["velocity_m_s"])
    approach = trace["runup"]
    steps = trace["cut"]
    gap = panel_clearance(trace)
    if gap <= 0.60:
        raise ValueError("The obstacle course may have influenced the cut")
    recorded = np.array([s["hips"] for s in approach])
    v = np.diff(recorded[:, 0] + 1j * recorded[:, 2]) * HZ
    planted = np.array(
        [any(a and b for a, b in zip(s["contact"], s["lock"])) for s in approach[1:]]
    )
    valid = np.flatnonzero(
        planted & (recorded[1:, 2] >= 16) & (abs(abs(v) - abs(launch)) <= 0.1)
    )
    summary = {
        **identity,
        "runup_frames": len(approach),
        "obstacle_m": gap,
        "steps": len(steps),
    }
    if not steps and not valid.size and len(approach) == HZ * 30:
        return summary, [], []
    if valid.tolist() != [len(v) - 1] or len(steps) != HZ * 5.5:
        raise ValueError("Missing the first supported entry or part of the cut")
    basis = v[-1] / launch
    basis /= abs(basis)
    orders = {
        round((d["at_s"] - play["start_s"]) * HZ): d["target_m"]
        for d in play["decisions"]
    }
    for i, s in enumerate(steps):
        if i in orders:
            aim = orders[i]
        if s["aim"] != aim or s["learned"] != trace["learned"]:
            raise ValueError("Incorrect command or movement controller")
    frames, ref = recorded_cut(name, play)
    path = [approach[-1], *steps]
    hip = np.array([s["hips"] for s in path])
    proxy = np.array([s["proxy"] for s in path])
    xy = (hip[:, 0] + 1j * hip[:, 2] - (hip[0, 0] + 1j * hip[0, 2])) / basis
    pos = np.c_[xy.real, xy.imag] + p["xy_m"]
    simulated = pos[::6]
    speed_error = abs(v[-1] / basis - launch)
    separation = np.linalg.norm((hip - proxy)[:, [0, 2]], axis=1)
    summary.update(
        entry_speed_m_s=abs(v[-1]),
        entry_vx_m_s=(v[-1] / basis).real,
        entry_vy_m_s=(v[-1] / basis).imag,
        velocity_error=speed_error,
        proxy_gap_m=separation.max(),
    )
    if name == "square":
        summary.update(path_score(frames, ref, simulated, speed_error))
    else:
        err = np.linalg.norm(simulated - ref, axis=1)
        summary.update(
            **cut_metrics(name, simulated),
            median_m=np.median(err),
            p95_m=np.percentile(err, 95),
            worst_m=err.max(),
            worst_frame=frames[err.argmax()],
        )
    counts = list(toe_locks(path, identity))
    rows = []
    for i, (r, loc) in enumerate(zip(path, pos)):
        c = complex(r["command"][0], r["command"][2]) / basis
        rows.append(
            {
                **identity,
                "tick": i,
                "x_m": loc[0],
                "y_m": loc[1],
                "height_m": hip[i, 1],
                "proxy_gap_m": separation[i],
                "requested_vx": c.real,
                "requested_vy": c.imag,
                "lock_left": r["lock"][0],
                "lock_right": r["lock"][1],
            }
        )
    return summary, rows, counts


def compare(source):
    trials, paths, locks = [], [], []
    for name, variant, pace in product(
        ["square", "cut"], ["database", "learned"], ["jog", "entry"]
    ):
        path = source / f"{name}-{variant}-{pace}.json"
        trace = json.loads(path.read_text())
        if trace["learned"] != (variant == "learned") or trace["pace"] != pace:
            raise ValueError("Incorrect motion matching export")
        identity = {"cut": name, "matcher": variant, "pace": pace}
        result, steps, feet = score(trace, name, identity)
        result["sha256"] = hashlib.sha256(path.read_bytes()).hexdigest()
        trials.append(result)
        paths.extend(steps)
        locks.extend(feet)
    for label, data in [("cuts", trials), ("paths", paths), ("locks", locks)]:
        df = pd.DataFrame(data)
        df.to_csv(
            OUT / ("matching-" + label + ".csv"),
            index=False,
            lineterminator="\n",
            float_format="%.9g",
        )
        if label == "cuts":
            print(df.drop(columns="sha256").round(3).to_string(index=False))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    compare(parser.parse_args().source)
