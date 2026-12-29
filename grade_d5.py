"""Grade D5 after the simulator has written the complete trial."""

import argparse
import json
from pathlib import Path

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

from cut_starts import FIELD_AXES, STARTS


def field_track(case):
    if case == "reversal":
        match = Path("data/reference/SkillCorner/data/matches/1874553")
        with (match / "1874553_tracking_extrapolated.jsonl").open() as stream:
            rows = []
            for line in stream:
                f = json.loads(line)
                if f["frame"] > 2382:
                    break
                if f["frame"] >= 2322:
                    (player,) = [
                        p for p in f["player_data"] if p["player_id"] == 797295
                    ]
                    if not player["is_detected"] or f["period"] != 1:
                        raise ValueError("Unobserved reversal sample")
                    rows.append([f["frame"], player["x"], player["y"]])
        data = pd.DataFrame(rows, columns=["frame", "x", "y"])
        start = 2327
    else:
        clip, player, start = (10, 5, 135) if case == "cut" else (1, 9, 118)
        data = pd.read_csv(f"data/2_{clip}.csv")
        data = data.loc[(data.id == player) & data.frame.between(start - 5, start + 55)]
    np.testing.assert_array_equal(data.frame, np.arange(start - 5, start + 56))
    xy = data[["x", "y"]].to_numpy()
    if not np.isfinite(xy).all():
        raise ValueError("Missing recorded position")
    return data.frame.to_numpy()[5:], xy[5:], (xy[5] - xy[0]) * 2


def recorded_cut(case, play):
    frames, track, velocity = field_track(case)
    (start,) = play["players"].values()
    np.testing.assert_allclose(start["velocity_m_s"], velocity, rtol=0, atol=1e-8)
    np.testing.assert_allclose(start["xy_m"], track[0], rtol=0, atol=1e-8)
    np.testing.assert_array_equal(
        frames[[0, -1]] / 10, [play["start_s"], play["end_s"]]
    )
    return frames, track


def matched(trial, play):
    if trial["play"] != play:
        raise ValueError("Motion belongs to a different cut fixture")
    rows = trial["samples"]
    if not rows:
        raise ValueError("Empty cut trace")
    failure = trial.get("failure")
    clock = [r["t"] for r in rows]
    start_ms = round(play["start_s"] * 1000)
    end_ms = round(play["end_s"] * 1000)
    expected = np.arange(start_ms, end_ms + 30, 30)
    if failure is not None:
        stop = 30 * len(rows)
        if (
            not failure["nonfoot_contact"]
            or failure["elapsed_s"] != stop / 1000
            or stop > expected[-1] - start_ms
        ):
            raise ValueError("Invalid terminal contact")
        expected = expected[: len(rows)]
    np.testing.assert_array_equal(clock, expected / 1000)
    positions = np.asarray([r["xy"] for r in rows], dtype=float)
    if positions.shape != (len(clock), 2) or not np.isfinite(positions).all():
        raise ValueError("Invalid cut position")
    (player,) = play["players"]
    start = play["players"][player]
    axes = np.asarray(FIELD_AXES[player])
    if (
        trial.get("entry") != list(STARTS[player])
        or trial.get("axes") != axes.tolist()
        or not rows[0]["feet"]
    ):
        raise ValueError(
            "Missing supported cut entry or incompatible field coordinates"
        )
    np.testing.assert_allclose(positions[0], start["xy_m"], rtol=0, atol=1e-8)
    velocity = np.array(rows[0]["qvel"][:2]) * axes
    if not np.linalg.norm(velocity - start["velocity_m_s"]) <= 0.10:
        raise ValueError("Cut entry misses the velocity tolerance")
    pelvis = np.array([r["qpos"][:2] for r in rows], dtype=float)
    if pelvis.shape != positions.shape:
        raise ValueError("Missing pelvis coordinates")
    np.testing.assert_allclose(
        positions, pelvis * axes + start["xy_m"], rtol=0, atol=1e-8
    )
    # Never extend a terminated trial to the next recording frame.
    times = np.arange(start_ms, min(end_ms, expected[-1]) + 1, 100) / 1000
    return np.column_stack([np.interp(times, clock, v) for v in positions.T])


def cut_metrics(case, xy):
    metrics = {}
    if case == "cut":
        for i in range(3):
            j = 5 * i
            if len(xy) > j + 5:
                v = 2 * (xy[j + 5] - xy[j])
                metrics.update(
                    {f"vx{i}": v[0], f"vy{i}": v[1], f"speed{i}": np.linalg.norm(v)}
                )
        if "speed2" in metrics:
            metrics["change"] = metrics["speed2"] - metrics["speed1"]
        if len(xy) > 33:
            turn = 15 + np.argmin(xy[15:34, 0])
            metrics.update(excursion_m=45 - xy[turn, 0], minimum_s=13.5 + turn / 10)
    else:
        # CUTS.md anchors the bend at sample 15, with a gap around the plant.
        if len(xy) > 12:
            incoming = 2 * (xy[12] - xy[7])
            metrics["approach_m_s"] = np.linalg.norm(incoming)
        if len(xy) > 23:
            outgoing = 2 * (xy[23] - xy[18])
            metrics["exit_m_s"] = np.linalg.norm(outgoing)
            metrics["turn_deg"] = np.degrees(
                np.arctan2(np.cross(incoming, outgoing), incoming @ outgoing)
            )
    return metrics


def compare_cuts():
    out = Path("reports/m02")
    fig, axes = plt.subplots(1, 3, figsize=(13, 5), layout="constrained")
    scores, paths = [], []
    for ax, case, title in zip(
        axes,
        ("cut", "square", "reversal"),
        ("D5 · Ultimate", "Square cut · Ultimate", "Reversal · Football"),
    ):
        play = json.loads(Path(f"examples/{case}.json").read_text())
        frames, track = recorded_cut(case, play)
        for name, color in (
            ("recording", "#187266"),
            ("locomotion", "#3056b0"),
            ("general", "#bd481d"),
        ):
            xy, failure = track, None
            if name != "recording":
                trial = json.loads((out / f"{case}-{name}.json").read_text())
                if trial["bundle"] != name:
                    raise ValueError("Bundle mismatch")
                xy, failure = matched(trial, play), trial["failure"]
            score = dict(
                case=case, source=name, frames=len(xy), **cut_metrics(case, xy)
            )
            if failure:
                score["contact_s"] = failure["elapsed_s"]
                last = trial["samples"][-1]["xy"]
                ax.scatter(
                    *last, marker="X", color=color, s=95, edgecolors="white", zorder=5
                )
            if name != "recording" and not failure:
                error = np.linalg.norm(xy - track, axis=1)
                score["median_m"] = np.median(error)
                if case == "cut":
                    mask = ~np.isin(frames, [135, 150, 168, 190])
                    interior = error[mask]
                    score.update(
                        interior_m=np.median(interior),
                        p95_m=np.percentile(interior, 95),
                        worst_m=interior.max(),
                        worst_frame=frames[mask][interior.argmax()],
                        error162_m=error[27],
                    )
            scores.append(score)
            paths.append(
                pd.DataFrame(
                    {
                        "case": case,
                        "source": name,
                        "frame": frames[: len(xy)],
                        "x_m": xy[:, 0],
                        "y_m": xy[:, 1],
                    }
                )
            )
            ax.plot(
                *xy.T,
                color=color,
                label=name.title(),
                marker="o",
                markevery=5,
                ms=4,
                lw=2,
            )
        ax.set(title=title, xlabel="Field x (m)", ylabel="Field y (m)", aspect="equal")
        if case != "reversal":
            ax.invert_yaxis()
        ax.grid(alpha=0.2)
    axes[0].legend(loc="lower left", fontsize=8)
    fig.suptitle(
        "Matched paths     /     dots every 0.5 s     /     × last valid state before contact"
    )
    save_plot(fig, out / "paths.svg")
    pd.DataFrame(scores).to_csv(out / "scores.csv", index=False)
    pd.concat(paths).to_csv(out / "paths.csv", index=False)


def save_plot(fig, path):
    with plt.rc_context({"svg.hashsalt": "D5-Q2-10"}):
        fig.savefig(path, metadata={"Date": None})
    lines = path.read_text(encoding="utf8").splitlines()
    path.write_text("".join(line.rstrip() + "\n" for line in lines), encoding="utf8")


def grade_d5():
    out = Path("reports")
    trial = json.loads((out / "d5-motion.json").read_text())
    play = json.loads(Path("examples/cut.json").read_text())
    frames, track = recorded_cut("cut", play)
    if trial.get("bundle") != "locomotion":
        raise ValueError("Unexpected D5 baseline")
    times = frames / 10
    sim = matched(trial, play)
    simultaneous = track[: len(sim)]
    d5 = pd.DataFrame(
        {"frame": frames[: len(sim)], "x": simultaneous[:, 0], "y": simultaneous[:, 1]}
    )
    d5[["sim_x", "sim_y"]] = sim
    d5["error_m"] = np.linalg.norm(simultaneous - sim, axis=1)
    d5["interior"] = ~d5.frame.isin([135, 150, 168, 190])
    d5.to_csv(out / "d5-comparison.csv", index=False, float_format="%.6f")
    if trial["failure"]:
        print("Incomplete D5 path", trial["failure"], len(sim), "matched samples")
    else:
        for part in [d5[d5.interior], d5]:
            print(
                len(part),
                np.percentile(part.error_m, [50, 95, 100]),
                part.frame.iloc[part.error_m.argmax()],
            )
        print(d5.loc[d5.frame == 162])
    fig, ax = plt.subplots(figsize=(8, 6), layout="constrained")
    for xy, name, color in [
        (track, "Recording", "#00766d"),
        (sim, "MoCapAct", "#aa4222"),
    ]:
        if len(xy) == len(track):
            turn = 15 + np.argmin(xy[15:34, 0])
            print(
                name,
                45 - xy[turn, 0],
                times[turn],
                np.linalg.norm(np.diff(xy[::5], axis=0), axis=1).mean() * 2,
            )
        ax.plot(*xy.T, color=color, label=name, lw=2.4)
        for i in (0, 15, 27, 33, 55):
            if i >= len(xy):
                continue
            ax.scatter(*xy[i], color=color)
            if i or name == "Recording":
                ax.annotate(
                    f"{times[i]:.1f}s",
                    xy[i],
                    xytext=(5, 6),
                    textcoords="offset points",
                    color=color,
                )
    cuts = play["decisions"]
    ax.scatter(
        *zip(*(c["target_m"] for c in cuts)),
        color="#42475b",
        marker="x",
        s=70,
        label="Cut targets",
    )
    if trial["failure"]:
        ax.scatter(
            *trial["samples"][-1]["xy"],
            color="#aa4222",
            marker="X",
            s=90,
            label=f"Last state before fall at +{trial['failure']['elapsed_s']:.2f} s",
        )
    ax.set(
        aspect="equal",
        xlabel="Field x (m)",
        ylabel="Field y (m)",
        title="Defender 05  /  Q2 sequence 10",
    )
    ax.invert_yaxis()
    ax.grid(alpha=0.17)
    ax.legend(loc="lower left")
    save_plot(fig, out / "d5-path.svg")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--m02", action="store_true")
    if parser.parse_args().m02:
        compare_cuts()
    else:
        grade_d5()
