"""Audit source identity and 0.5 s windows for Ultimate development and the lane."""

from pathlib import Path
from subprocess import check_output
import numpy as np
import pandas as pd

# Git blob IDs from open-starlab/UFATrack ca55b4d5b1dbffe091d375d6fc009419089de3bf.
BLOBS = {
    1: "0336eb286e0b5dc909184693cddf6fbb55cc42b8",
    2: "0a2067354bf1ae12ef75ede74b7ecd3b87b0c584",
    3: "5675a263713b2d54ac40938607ba2bae14fe4fb7",
    4: "fcfa51c267db490d8fecda3d4a866988413e47b2",
    5: "8fa4a4a6f0a25315e35ea08e3f9a0601c9d0eed6",
    10: "b54d54140bcdaef5bfc4fde368aca968b41d3d26",
}


def audit(clip, limit):
    source = Path(f"data/2_{clip}.csv")
    if (
        check_output(["git", "hash-object", "--no-filters", source], text=True).strip()
        != BLOBS[clip]
    ):
        raise ValueError(f"UFATrack source mismatch in {source}")
    data = pd.read_csv(source)
    d = data[data["class"] != "disc"].sort_values(["id", "frame"]).copy()
    if (
        d.duplicated(["frame", "id"]).any()
        or set(d.id) != set(range(1, 15))
        or not d.groupby("frame").size().eq(14).all()
        or set(d.frame) != set(range(d.frame.max() + 1))
        or not np.isfinite(d[["x", "y"]]).all().all()
    ):
        raise ValueError(f"Incomplete track in {source}")
    displacement = d.groupby("id")[["x", "y"]].diff(5)
    d["mps"] = np.hypot(displacement.x, displacement.y) / 0.5
    d["outside"] = ~(d.x.between(0, 109.73) & d.y.between(0, 48.77))
    d["edge"] = d.groupby("id").outside.transform(lambda x: x.rolling(6).max()).eq(1)
    d["fast"] = d.mps > limit
    d["clip"] = clip
    d["start"] = d.frame - 5
    return d[d.frame >= 5][["clip", "id", "start", "frame", "mps", "fast", "edge"]]


def main():
    splits = pd.read_csv("reports/sprints.csv")
    limit = splits.query("sex=='all' and metric=='segment_mps' and m==40").p90.item()
    data = pd.concat([audit(i, limit) for i in BLOBS], ignore_index=True)
    alerts = data[data.fast | data.edge]
    alerts.to_csv("reports/ufa-flags.csv", index=False, float_format="%.5f")
    cuts = pd.read_csv("examples/cut-windows.csv").query(
        "source=='Q2' and split=='development'"
    )
    rows = []
    for w in cuts.itertuples():
        clip = int(w.match_or_clip)
        subset = data[
            (data["clip"] == clip)
            & (data.id == w.player)
            & (data.start >= w.start_frame)
            & (data.frame <= w.end_frame)
        ]
        if clip not in range(1, 6) or len(subset) != 51:
            raise ValueError("Unexpected cut window")
        rows.append(
            dict(
                clip=clip,
                player=w.player,
                start=w.start_frame,
                end=w.end_frame,
                peak=subset.mps.max(),
                fast=subset.fast.any(),
                edge=subset.edge.any(),
            )
        )
    if len(rows) != 27:
        raise ValueError("Unexpected development cut count")
    overview = pd.DataFrame(rows)
    overview.to_csv("reports/ufa-cuts.csv", index=False, float_format="%.5f")
    print(
        data.groupby("clip").agg(
            {"frame": "size", "fast": "sum", "edge": "sum", "mps": "max"}
        )
    )
    print(overview[overview.fast | overview.edge])
    print(alerts.query("clip==10 and id==9 and frame>=130 and frame<=148"))


if __name__ == "__main__":
    main()
