"""Compare the off-ball runner with the Ultimate engine and field data."""

from pathlib import Path
import matplotlib.pyplot as plt
import pandas as pd
import numpy as np
from benchmark_chart import save_chart

root = Path("reports")
gates = pd.read_csv(root / "grf-gates.csv")
splits = pd.read_csv(root / "grf-splits.csv").query("metric == 'elapsed_s'")
study = pd.read_csv("examples/shuttle-study.csv").set_index("rep")
baseline = pd.read_csv(root / "shuttle.csv").query("rest == 20").set_index("rep")
long = gates.query("rest == 20").set_index("rep")
short = gates.query("rest == 1").set_index("rep")
for results in (long, short):
    np.testing.assert_array_equal(results.index, study.index)
    np.testing.assert_allclose(results.restEndSpeed, 0)
    np.testing.assert_allclose(results.startTired.iloc[1:], results.afterRest.iloc[:-1])
    np.testing.assert_allclose(results.loc[1, "t20"], gates.loc[0, "t20"])
np.testing.assert_allclose(long.loc[1, "shuttle"], short.loc[1, "shuttle"])
comparison = study.assign(
    baseline=baseline.time,
    grf=long.shuttle,
    shortRest=short.shuttle,
    insideSD=(long.shuttle - study.mean_s).abs() <= study.sd_s,
    tiredStart=long.startTired,
    tiredAfterRest=long.afterRest,
    shortAfterRest=short.afterRest,
)
comparison.to_csv(root / "grf-shuttles.csv", float_format="%.6f")

plt.rcParams.update({"svg.hashsalt": "offball", "font.size": 10})
fig, axes = plt.subplots(1, 3, figsize=(12, 3.7), layout="constrained")
a, b, c = axes
blue = "#305781"
green = "#007969"
orange = "#b4491a"
a.fill_between(
    splits.m,
    splits.p10 - splits["median"],
    splits.p90 - splits["median"],
    color="#dbe5ef",
    label="Middle 80%",
)
a.axhline(0, color=blue, ls=":")
for column, label, color in [
    ("baseline", "Baseline", orange),
    ("grf", "Football", green),
]:
    a.plot(splits.m, splits[column] - splits["median"], "o-", label=label, color=color)
a.set(
    xticks=splits.m,
    title="Sprint vs soccer median",
    xlabel="Distance (m)",
    ylabel="Time difference (s)",
)
b.errorbar(
    study.index,
    study.mean_s,
    yerr=study.sd_s,
    fmt="o-",
    capsize=3,
    label="Study ± 1 SD",
    color=blue,
)
b.plot(study.index, baseline.time, "--", label="Baseline", color=orange)
b.plot(study.index, long.shuttle, "o-", color=green, label="Football")
b.set(
    title="20 m out and back",
    xticks=study.index,
    xlabel="Repetition after 20 s rests",
    ylabel="Time (s)",
    ylim=(6.4, 8.65),
)
c.plot(study.index, long.afterRest, "o-", color=green, label="20 s rest")
c.plot(study.index, short.afterRest, "x", color="#111111", label="1 s rest")
c.set(
    title="Football tiredness after rest",
    xticks=study.index,
    xlabel="Repetition",
    ylabel="Engine reading (0–1)",
    ylim=(0, 0.24),
)
for ax in axes:
    ax.spines[["top", "right"]].set_visible(False)
    ax.legend(frameon=False, fontsize=9)
save_chart(fig, root / "grf.svg")
