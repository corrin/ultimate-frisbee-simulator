"""Plot the timing and recovery failures for the passing-lane benchmark."""

from pathlib import Path

import matplotlib.pyplot as plt
import pandas as pd

root = Path("reports")
turns = pd.read_csv(root / "turn-profiles.csv")
runs = pd.read_csv(root / "shuttle.csv")
plt.rcParams.update(
    {"svg.fonttype": "none", "svg.hashsalt": "ultimate", "font.size": 11}
)
fig, axes = plt.subplots(1, 3, figsize=(13, 4.7))
fig.subplots_adjust(left=0.055, right=0.98, top=0.73, bottom=0.24, wspace=0.29)
fig.text(0.05, 0.9, "Where the simulator diverges", weight="bold", fontsize=21)
fig.text(
    0.05,
    0.82,
    "Fresh cuts at matched entry speeds and angles  /  Six repeated 40 m shuttles with 20 s rest",
)
for ax, sport in zip(axes, ["Ultimate", "Football"]):
    subset = turns[(turns.sport == sport) & (turns.variant == "run") & turns.matched]
    speeds = subset.groupby("at")[["speed", "simSpeed"]].mean()
    ax.axvline(0, color="#9caab4", ls=":")
    ax.plot(speeds.index, speeds.speed, color="#116d66", lw=2.8, label="Recorded")
    ax.plot(speeds.index, speeds.simSpeed, color="#b34127", lw=2.8, label="Simulated")
    ax.set(
        xlabel="Seconds from bend",
        ylim=(0, 6.5),
        title=f"{sport} · {len(subset) // 21} cuts",
    )
    ax.set_yticks([0, 2, 4, 6])
axes[0].set_ylabel("Mean speed (m/s)")
ax = axes[2]
# Table 2, https://pmc.ncbi.nlm.nih.gov/articles/PMC7706679/
ax.plot(
    range(1, 7), [7.31, 7.50, 7.75, 7.86, 8.03, 8.11], "o-", color="#116d66", lw=2.8
)
s = runs[runs.rest == 20]
ax.plot(s.rep, s.time, "o-", color="#b34127", lw=2.8)
ax.set(
    title="Football · shuttle time (s)",
    xlabel="Sprint number",
    xticks=range(1, 7),
    ylim=(6.7, 8.4),
)
for ax in axes:
    ax.grid(axis="y", alpha=0.25)
    ax.spines[["right", "top"]].set_visible(False)
fig.legend(
    *axes[0].get_legend_handles_labels(),
    loc="lower left",
    bbox_to_anchor=(0.04, 0.01),
    ncol=2,
    frameon=False,
)
fig.text(
    0.43,
    0.06,
    "Development data only. Shuttle reference is a group mean.",
    color="#475569",
)
fig.savefig(root / "turns.svg", metadata={"Date": None})

trials = pd.read_csv(root / "sidestep-trials.csv")
pair = trials.groupby(["participant", "task"]).peak30.median().unstack().dropna()
pair["delta"] = pair["double sidestep"] - pair.sidestep
pair = pair.sort_values("delta")
fig, ax = plt.subplots(figsize=(9, 4.6))
fig.subplots_adjust(left=0.10, right=0.96, top=0.73, bottom=0.22)
fig.text(
    0.05,
    0.90,
    "How did the same athletes move with a partner?",
    weight="bold",
    fontsize=17,
)
fig.text(
    0.05,
    0.80,
    "Change in peak half-second speed  ·  paired minus solo  ·  one bar per athlete",
)
ax.bar(
    range(len(pair)),
    pair.delta,
    color=["#116d66" if v < 0 else "#b34127" for v in pair.delta],
)
ax.axhline(0, color="#334155", lw=0.9)
ax.set(xticks=[], ylabel="Difference (m/s)", xlim=(-0.7, len(pair) - 0.3))
ax.spines[["right", "top", "bottom"]].set_visible(False)
ax.grid(axis="y", alpha=0.18)
fig.text(
    0.05,
    0.105,
    f"{(pair.delta < 0).sum()} of {len(pair)} slower with a partner    /    Median change {pair.delta.median():+.2f} m/s",
    weight="bold",
)
fig.text(
    0.05,
    0.04,
    "Oonk et al.  ·  Vicon sidestep trials  ·  The comparison does not isolate attention.",
    color="#475569",
    fontsize=10,
)
fig.savefig(root / "sidesteps.svg", metadata={"Date": None})
