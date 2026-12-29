"""Compare HumEnv cut attempts with U9 and D5 after all commands have run."""

import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
import pandas as pd

from grade_d5 import cut_metrics, recorded_cut
from square_lane import path_score

OUT = Path("reports/m03")


def observed_steps(report):
    samples = report["samples"]
    np.testing.assert_array_equal([s["tick"] for s in samples], np.arange(len(samples)))
    hit = report["hit"]
    ticks = len(samples) - 1
    if hit:
        if not (
            0 <= ticks < 165
            and ticks * 15 < hit["step"] <= (ticks + 1) * 15
            and hit["load_N"] > 0.1
        ):
            raise ValueError("Inconsistent stop on non-foot contact")
    elif ticks != 165:
        raise ValueError("Missing part of the five-and-a-half-second run")
    return {
        "steps": ticks,
        "first_nonfoot_step": hit["step"] if hit else None,
        "first_nonfoot": hit["body"] if hit else None,
        "complete": hit is None,
    }


def grade_cut(name, report):
    play = json.loads(Path("examples", name + ".json").read_text())
    if report["play"] != play:
        raise ValueError("Unexpected cut orders")
    sample = report["samples"]
    frames, observed = recorded_cut(name, play)
    result = observed_steps(report)
    orders = {
        round(30 * (d["at_s"] - play["start_s"])): d["target_m"]
        for d in play["decisions"]
    }
    for s in sample:
        if s["tick"] in orders:
            aim = orders[s["tick"]]
        if s["tick"] < 165 and aim != s["target_m"]:
            raise ValueError("Unexpected aim")
    (initial,) = play["players"].values()
    xy = np.array([s["xy_m"] for s in sample[::3]])
    np.testing.assert_allclose(xy[0], observed[0], atol=1e-8, rtol=0)
    start = np.linalg.norm(
        np.subtract(sample[0]["velocity_m_s"], initial["velocity_m_s"])
    )
    contacts = report["start"]["contact"]
    feet = {body for body, gap, load in contacts if gap <= 0 and load > 0.1}
    support = {body for body, gap, load in report["first_support"] if load > 0.1}
    if not feet or start > 0.1 or any(gap < -0.010 for _, gap, _ in contacts):
        raise ValueError("Unsupported cut entry")
    result.update(
        entry_row=report["start"]["row"],
        foot=" ".join(sorted(feet)),
        loaded_first_step=bool(feet & support),
        velocity_error=start,
        **cut_metrics(name, xy),
    )
    aimed = [s for s in sample if s.get("represented")]
    if aimed:
        heading = np.array([[s["dir"]["x"], s["dir"]["z"]] for s in aimed])
        requested = np.array([s["target_m"] for s in aimed]) - [
            s["xy_m"] for s in aimed
        ]
        requested /= np.linalg.norm(requested, axis=1, keepdims=True)
        np.testing.assert_allclose(heading, requested, atol=1e-9)
        represented = np.array([s["represented"] for s in aimed])
        np.testing.assert_allclose(np.linalg.norm(represented, axis=1), 1, atol=1e-9)
        direction = np.sum(heading * represented, axis=1)
        angle = np.degrees(np.arccos(np.clip(direction, -1, 1)))
        towards = np.sum(heading * [s["velocity_m_s"] for s in aimed], axis=1)
        result.update(
            moving_requests=len(aimed),
            away_steps=int(np.sum(towards < 0)),
            mean_progress_m_s=np.mean(towards),
            mean_rounding_deg=np.mean(angle),
            worst_rounding_deg=np.max(angle),
        )
    if result["complete"]:
        if name == "square":
            result.update(path_score(frames, observed, xy, start))
            result["trajectory_pass"] &= result["loaded_first_step"]
        else:
            errors = np.linalg.norm(xy - observed, axis=1)
            result.update(
                median_m=np.median(errors),
                p95_m=np.percentile(errors, 95),
                worst_m=errors.max(),
                worst_frame=frames[errors.argmax()],
            )
    return result


def grade_control(task, report):
    result = observed_steps(report)
    rates = pd.DataFrame(report["samples"][:165])
    if set(rates.task) != {task}:
        raise ValueError("Wrong direction control")
    if result["complete"]:
        stable = rates.loc[rates.tick >= 30]
        velocity = stable[["along_m_s", "across_m_s"]].to_numpy()
        pace = int(task.split("-")[-1])
        error = np.linalg.norm(velocity - [pace, 0], axis=1)
        result.update(
            command_m_s=pace,
            mean_along_m_s=velocity[:, 0].mean(),
            mean_across_m_s=velocity[:, 1].mean(),
            mean_vector_error_m_s=error.mean(),
            p95_vector_error_m_s=np.percentile(error, 95),
        )
    return result


def compare(source, diagonals=False):
    label = "motivo"
    if diagonals:
        label += "-diagonal"
        source = source / "diagonals"
    cuts = []
    controls = []
    paths = []
    for method in ("reward_wr_inference", "reward_inference"):
        prefix = method + "-"
        for path in sorted((source / "cuts").glob(prefix + "*.json")):
            report = json.loads(path.read_text())
            name = path.stem[len(prefix) :]
            ident = {"method": method, "request": name}
            key = hashlib.sha256(path.read_bytes()).hexdigest()
            if name.startswith("move-ego-"):
                controls.append({**ident, **grade_control(name, report), "sha256": key})
            else:
                grade = grade_cut(name, report)
                if (
                    grade.get("worst_rounding_deg", 0)
                    > (22.5 if diagonals else 45) + 1e-8
                ):
                    raise ValueError("The nearest HumEnv locomotion command was missed")
                cuts.append({**ident, **grade, "sha256": key})
                for s in report["samples"]:
                    target = s.get("target_m") or [None, None]
                    represented = s.get("represented") or [None, None]
                    paths.append(
                        {
                            **ident,
                            "tick": s["tick"],
                            "x_m": s["xy_m"][0],
                            "y_m": s["xy_m"][1],
                            "vx_m_s": s["velocity_m_s"][0],
                            "vy_m_s": s["velocity_m_s"][1],
                            "height_m": s["height_m"],
                            "target_x_m": target[0],
                            "target_y_m": target[1],
                            "represented_x": represented[0],
                            "represented_y": represented[1],
                            "request_m_s": s.get("desired_m_s"),
                            "task": s.get("task"),
                        }
                    )
    if len(cuts) != 4 or len(controls) != (34 if diagonals else 18):
        raise ValueError("Missing a cut or a movement control")
    for name, rows in [("cuts", cuts), ("controls", controls), ("paths", paths)]:
        df = pd.DataFrame(rows)
        df.to_csv(
            OUT / (label + "-" + name + ".csv"),
            index=False,
            lineterminator="\n",
            float_format="%.9g",
        )
        if name != "paths":
            print(df.drop(columns="sha256").round(3).to_string(index=False))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("--diagonals", action="store_true")
    args = parser.parse_args()
    compare(args.source, args.diagonals)
