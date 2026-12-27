"""Grade D5 after the simulator has written the complete trial."""
import json
from pathlib import Path

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

out = Path("reports")
trial = json.loads((out / "d5-motion.json").read_text())
play = json.loads(Path("examples/cut.json").read_text())
if trial["play"] != play:
    raise ValueError("D5 motion belongs to a different cut fixture. Rerun d5_cut.py.")
rows = trial["samples"]
raw = pd.read_csv("data/2_10.csv")
d5 = raw.loc[(raw.id == 5) & raw.frame.between(135, 190), ["frame", "x", "y"]].sort_values("frame")
np.testing.assert_array_equal(d5.frame, np.arange(135, 191))
times = d5.frame.to_numpy() / 10
clock = [r["t"] for r in rows]
# The final 30 ms tick brackets the last recorded frame at 19 s.
np.testing.assert_array_equal(clock, np.arange(13500, 19000 + 30, 30) / 1000)
positions = np.asarray([r["xy"] for r in rows], dtype=float)
if positions.shape != (len(clock), 2) or not np.isfinite(positions).all():
    raise ValueError("Invalid D5 position")
np.testing.assert_allclose(positions[0], play["players"]["D5"]["xy_m"], rtol=0, atol=1e-8)
sim = np.column_stack([np.interp(times, clock, v) for v in positions.T])
track = d5[["x", "y"]].to_numpy()
d5[["sim_x", "sim_y"]] = sim
d5["error_m"] = np.linalg.norm(track - sim, axis=1)
d5["interior"] = ~d5.frame.isin([135, 150, 168, 190])
d5.to_csv(out / "d5-comparison.csv", index=False, float_format="%.6f")
for part in [d5[d5.interior], d5]:
    print(len(part), np.percentile(part.error_m, [50, 95, 100]), part.frame.iloc[part.error_m.argmax()])
print(d5.loc[d5.frame == 162])
fig, ax = plt.subplots(figsize=(8, 6), layout="constrained")
for xy, name, color in [(track, "Recording", "#00766d"), (sim, "MoCapAct", "#aa4222")]:
    turn = 15 + np.argmin(xy[15:34, 0])
    print(name, 45 - xy[turn, 0], times[turn], np.linalg.norm(np.diff(xy[::5], axis=0), axis=1).mean()*2)
    ax.plot(*xy.T, color=color, label=name, lw=2.4)
    for i in (0, 15, 27, 33, 55):
        ax.scatter(*xy[i], color=color)
        if i or name == "Recording":
            ax.annotate(f"{times[i]:.1f}s", xy[i], xytext=(5, 6), textcoords="offset points", color=color)
cuts = play["decisions"]
ax.scatter(*zip(*(c["target_m"] for c in cuts)), color="#42475b", marker="x", s=70, label="Cut targets")
ax.set(aspect="equal", xlabel="Field x (m)", ylabel="Field y (m)", title="Defender 05  /  Q2 sequence 10", xlim=(43.5, 49), ylim=(26.6, 33.7))
ax.grid(alpha=.17)
ax.legend(loc="lower left")
path = out / "d5-path.svg"
with plt.rc_context({"svg.hashsalt": "D5-Q2-10"}):
    fig.savefig(path, metadata={"Date": None})
lines = path.read_text(encoding="utf8").splitlines()
path.write_text("".join(line.rstrip() + "\n" for line in lines), encoding="utf8")
