"""Score archived field tests without loading the humanoid models."""

from pathlib import Path
import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
from gate_orders import TRIALS
from benchmark_chart import save_chart

ROOT = Path("reports")


def score(model, trial, data):
    valid = data[data.failure.isna()]
    radial = trial == "radial"
    distance = np.hypot(valid.forward, valid.side) if radial else valid.forward
    gate = 40 if trial == "sprint" else 20
    hit = valid[distance >= gate]
    row = dict(
        model=model,
        trial=trial,
        diagnostic=radial,
        maxForward=valid.forward.max(),
        maxAbsSide=valid.side.abs().max(),
        end=data.t.iloc[-1],
        failure=data.failure.iloc[-1],
        gate=gate,
        reached=not hit.empty,
        zero=None,
        zeroBeyondLine=None,
    )
    if hit.empty:
        return row
    t = hit.t.iloc[0]
    row.update(gateTime=t, speedAtGate=hit.speed.iloc[0])
    if gate == 20:
        after = valid[valid.t > t]
        row["approach"] = 1 / (t - valid.t[distance >= 19].iloc[0])
        for key, mask in [
            ("near", after.speed < 0.1),
            ("zero", after.speed == 0),
            ("reverse", distance.diff().loc[after.index] < 0),
        ]:
            event = after[mask]
            if not event.empty:
                row[key] = event.t.iloc[0] - t
                row[key + "BeyondLine"] = distance.loc[event.index[0]] - gate
    return row


def main():
    rows = []
    for model in ("motivo", "mocap-general", "mocap-locomotion", "mocap-no"):
        df = pd.read_csv(ROOT / f"{model}-gates.csv")
        for trial, request, _ in TRIALS:
            data = df[df.trial == trial]
            if (
                data.empty
                or data.request.iloc[0] != request
                or not (data.t.diff().dropna() > 0).all()
            ):
                raise ValueError((model, trial))
            rows.append(score(model, trial, data))
    pd.DataFrame(rows).to_csv(
        ROOT / "humanoid-gates.csv", index=False, float_format="%.5f"
    )
    plt.rcParams.update({"svg.hashsalt": "gates", "font.size": 10})
    fig, (left, right) = plt.subplots(1, 2, figsize=(9, 3.4), layout="constrained")
    colors = ["#a64424", "#00786e"]
    for prefix, label, color in zip(["", "lab-"], ["Baseline", "Cutting Lab"], colors):
        data = pd.read_csv(ROOT / f"{prefix}sprints.csv").query(
            "sex=='all' and metric=='elapsed_s'"
        )
        left.plot(data.m, data.sim - data["median"], "o-", color=color, label=label)
    left.fill_between(
        data.m,
        data.p10 - data["median"],
        data.p90 - data["median"],
        color="#e1e8ef",
        label="Middle 80%",
    )
    left.axhline(0, color="#445366", ls=":")
    left.set(
        xticks=data.m,
        xlabel="Distance (m)",
        ylabel="Seconds relative to soccer median",
        title="Sprint timing at each gate",
    )
    left.legend(frameon=False)
    for i, prefix in enumerate(["", "lab-"]):
        stop = pd.read_csv(ROOT / f"{prefix}stops.csv")
        value = stop[(stop.request == "6.31") & ~stop.backpedal].overshoot.item()
        right.barh(i, value, color=colors[i], height=0.45)
        right.text(value + 0.06, i, f"{value:.2f}", va="center")
    right.axvline(3.70, color="#445366", ls=":")
    right.text(3.62, 1.52, "Study 3.70 m", ha="right")
    right.set(
        yticks=[0, 1],
        yticklabels=["Baseline", "Cutting Lab"],
        xlim=(0, 4),
        ylim=(-0.55, 1.8),
        xlabel="Metres beyond the line",
        title="Braking from 6.31 m/s",
    )
    for ax in (left, right):
        ax.spines[["right", "top"]].set_visible(False)
    save_chart(fig, ROOT / "motors.svg")


if __name__ == "__main__":
    main()
