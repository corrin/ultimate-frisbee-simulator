"""Grade U9's two locked aims after the independent lane motor run."""

import json
import subprocess
from pathlib import Path

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

from grade_d5 import cut_metrics, recorded_cut, save_plot


def path_score(frames, observed, xy, start_error):
    if xy.shape != observed.shape or not np.isfinite(xy).all():
        raise ValueError("U9 path requires every recording sample")
    np.testing.assert_allclose(xy[0], observed[0], rtol=0, atol=1e-8)
    target = cut_metrics("square", observed)
    error = np.linalg.norm(xy - observed, axis=1)
    metrics = cut_metrics("square", xy)
    delta = abs((metrics["turn_deg"] - target["turn_deg"] + 180) % 360 - 180)
    median, p95 = np.percentile(error, [50, 95])
    peak = frames[xy[:, 0].argmax()]
    passed = (
        start_error <= 0.1
        and all(
            abs(metrics[k] - target[k]) <= 0.5 for k in ("approach_m_s", "exit_m_s")
        )
        and delta <= 15
        and abs(peak - 131) <= 2
        and median <= 0.75
        and p95 <= 1.5
    )
    return {
        "velocity_error": start_error,
        **metrics,
        "peak_frame": peak,
        "median_m": median,
        "p95_m": p95,
        "worst_m": error.max(),
        "worst_frame": frames[error.argmax()],
        "trajectory_pass": passed,
    }


def grade(name="lane", champion=None, tracked=False):
    cmd = ["node", "play/check-square.js", name]
    if tracked:
        cmd.append("tracked")
        name += "-tracked"
    result = json.loads(subprocess.check_output(cmd))
    play = json.loads(Path("examples/square.json").read_text())
    if result["play"] != play or result["dt"] != 1 / 120:
        raise ValueError("Unexpected U9 trial")
    frames, observed = recorded_cut("square", play)
    if tracked:
        source = result["source"]
        assert (source["clip"], source["frame"], source["id"]) == (1, 118, 9)
        record = pd.read_csv("data/2_1.csv").query("frame==118 and id==9")
        np.testing.assert_array_equal(
            record[["vx", "vy"]].to_numpy()[0], source["velocity_m_s"]
        )
    target = cut_metrics("square", observed)
    scores, paths, support = [], [], []
    for run in result["trials"]:
        samples = pd.DataFrame(run["samples"])
        np.testing.assert_array_equal(samples.tick, 12 * np.arange(len(frames)))
        np.testing.assert_array_equal(samples.decision, (frames >= 130).astype(int))
        xy = samples[["x", "y"]].to_numpy()
        v = samples[["vx", "vy"]].to_numpy()[0]
        if tracked:
            np.testing.assert_allclose(v, source["velocity_m_s"], rtol=0, atol=1e-8)
        start_error = np.linalg.norm(v - play["players"]["U9"]["velocity_m_s"])
        metrics = path_score(frames, observed, xy, start_error)
        metrics["trajectory_pass"] &= samples.contact[0]
        support.append(
            {
                "engine": name,
                "entry": run["entry"],
                "plants": len(run["plants"]),
                "hard": sum(p["hard"] for p in run["plants"]),
                "max_shift_m": run["maxShift"],
                "max_no_contact_delta_m_s": run["maxUnsupportedChange"],
            }
        )
        plant = run["entryPlant"]
        scores.append(
            dict(
                entry=run["entry"],
                foot=samples.foot[0],
                support=samples.contact[0],
                next_foot=plant["foot"],
                hard_plant=plant["hard"],
                next_support=plant["contact"],
                same_foot_shift_m=plant["displacement"],
                phase=samples.phase[0],
                **metrics,
            )
        )
        paths.append(xy)
    out = Path("reports/m03")
    scores = pd.DataFrame(scores)
    scores.to_csv(out / f"{name}-entries.csv", index=False, float_format="%.9g")
    primary = pd.DataFrame(result["trials"][0]["samples"])
    primary["frame"] = frames
    primary[["recorded_x", "recorded_y"]] = observed
    primary.to_csv(out / f"{name}-path.csv", index=False, float_format="%.9g")
    print(target, scores.iloc[0].to_dict(), scores.trajectory_pass.sum())
    print(scores[["turn_deg", "p95_m", "approach_m_s", "exit_m_s"]].agg(["min", "max"]))
    draw(frames, observed, paths, out, name, champion)
    return paths[0], support


def grade_mvae(champion):
    out = Path("reports/m03")
    play = json.loads(Path("examples/square.json").read_text())
    frames, observed = recorded_cut("square", play)
    starts = pd.read_csv(out / "mvae-starts.csv")
    np.testing.assert_array_equal(starts.seed.unique(), np.arange(32))
    scores, paths = [], []
    for seed, samples in starts.groupby("seed"):
        entry = samples.entry_tick.iloc[0]
        row = {"seed": seed, "entry": entry}
        if pd.notna(entry):
            np.testing.assert_array_equal(samples.tick, 3 * np.arange(len(frames)))
            if not -0.01 <= samples.low_toe_m.iloc[0] <= 0.03:
                raise ValueError("No low toe at the U9 approach")
            velocity = samples[["vx", "vy"]].to_numpy()[0]
            start_error = np.linalg.norm(
                velocity - play["players"]["U9"]["velocity_m_s"]
            )
            xy = samples[["x", "y"]].to_numpy()
            row.update(path_score(frames, observed, xy, start_error))
            paths.append(xy)
        scores.append(row)
    primary = json.loads((out / "mvae.json").read_text())
    if primary["entry_tick"] != scores[0]["entry"] or primary["mirrored"]:
        raise ValueError("Primary U9 trial must use the first seeded approach")
    np.testing.assert_allclose(
        paths[0], [s["xy_m"] for s in primary["samples"][::3]], rtol=0, atol=1e-10
    )
    pd.DataFrame(scores).to_csv(
        out / "mvae-entries.csv", index=False, float_format="%.9g"
    )
    draw(frames, observed, paths, out, "mvae", champion)


def draw(frames, observed, paths, out, name, champion):
    fig, (route, timing) = plt.subplots(1, 2, figsize=(12, 4.5), layout="constrained")
    fig.suptitle(
        "Q2 · Player 9     /     Two orders from a moving start", fontweight="bold"
    )
    lines = [(observed, "Recorded", "#153656")]
    if champion is not None:
        lines.append((champion, "Lane motor", "#087b72"))
        timing.plot(
            frames / 10,
            np.linalg.norm(champion - observed, axis=1),
            color="#087b72",
            lw=2,
            label="Lane motor",
        )
    candidate = {
        "lane": "Lane motor",
        "combined": "Combined braking",
        "heading": "Combined heading",
        "jog": "Jog",
        "lane-tracked": "Run, source start",
        "jog-tracked": "Jog, source start",
        "mvae": "Motion VAE, seed 0",
    }[name]
    lines.append((paths[0], candidate, "#b14419"))
    for xy, label, color in lines:
        route.plot(*xy.T, marker="o", markevery=5, color=color, lw=2, label=label)
        route.scatter(*xy[12], marker="D", s=70, color=color, zorder=3)
    route.set(
        xlabel="Field x (m)",
        ylabel="Field y (m)",
        aspect="equal",
        title="Diamonds mark the second order at 13.0 s",
    )
    if name == "mvae":
        route.invert_yaxis()
    route.legend()
    errors = np.linalg.norm(np.asarray(paths) - observed, axis=2)
    timing.fill_between(
        frames / 10,
        errors.min(axis=0),
        errors.max(axis=0),
        color="#e9a478",
        label="Range across seeds" if name == "mvae" else "Range across entry ticks",
    )
    timing.plot(
        frames / 10,
        errors[0],
        color="#b14419",
        lw=2,
        label="First supported entry" if champion is None else candidate,
    )
    timing.axvline(13, color="#153656", ls="--")
    timing.set(
        xlabel="Match time (s)",
        ylabel="Position error (m)",
        ylim=(0, None),
        title="Distance from the recorded player",
    )
    timing.legend()
    for ax in (route, timing):
        ax.grid(alpha=0.2)
    save_plot(fig, out / f"{name}-square.svg")
    plt.close(fig)


if __name__ == "__main__":
    baseline, support = grade()
    for motor in ("combined", "heading", "jog"):
        _, rows = grade(motor, baseline)
        support.extend(rows)
    for motor in ("lane", "jog"):
        _, rows = grade(motor, baseline, tracked=True)
        support.extend(rows)
    pd.DataFrame(support).to_csv(
        "reports/m03/support.csv", index=False, float_format="%.9g"
    )
    grade_mvae(baseline)
