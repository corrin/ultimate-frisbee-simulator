"""Select recorded candidates for the Ultimate cut drill in CUTS.md."""

from pathlib import Path
import json

import numpy as np
import pandas as pd
from kloppy import sportec

ROOT = Path("data/reference/DFL")
DEVELOPMENT = ("J03WMX", "J03WN1")


def candidates(match):
    if match not in DEVELOPMENT:
        raise ValueError("Match outside the development split")
    game = sportec.load_tracking(
        meta_data=next(ROOT.glob(f"DFL_02*{match}.xml")),
        raw_data=next(ROOT.glob(f"DFL_04*{match}.xml")),
        coordinates="secondspectrum",
        limit=1500,
    )
    frames = game.to_df().set_index("frame_id")
    if (
        game.metadata.frame_rate != 25
        or len(frames) != 1500
        or not (np.diff(frames.index) == 1).all()
    ):
        raise ValueError("Expected a continuous opening minute at 25 Hz")
    tracks = frames.filter(regex=r"^DFL-OBJ-.*_[xy]$")
    if tracks.shape[1] != 44 or not np.isfinite(tracks).all().all():
        raise ValueError("Expected 22 complete player tracks")
    # Half-frame interpolation aligns the 25 Hz positions with the 10 Hz drill.
    grid = frames.index[0] + np.arange(600) * 2.5
    xy = tracks.reindex(tracks.index.union(grid)).interpolate(method="index").loc[grid]
    return select_cuts(match, xy, tracks.filter(regex="_x$").columns)


def select_cuts(match, xy, columns):
    rows = []
    for col in columns:
        player = col[:-2]
        path = xy[[col, player + "_y"]].to_numpy()
        b = np.arange(20, len(path) - 40)
        complete = np.isfinite(path).all(axis=1)
        b = b[np.lib.stride_tricks.sliding_window_view(complete, 61).all(axis=1)]
        before = path[b - 3] - path[b - 8]
        after = path[b + 8] - path[b + 3]
        cross = before[:, 0] * after[:, 1] - before[:, 1] * after[:, 0]
        angle = np.abs(np.degrees(np.arctan2(cross, (before * after).sum(axis=1))))
        eligible = (
            (np.linalg.norm(before, axis=1) >= 1)
            & (np.linalg.norm(after, axis=1) >= 1)
            & (angle >= 45)
        )
        if not eligible.any():
            continue
        i = np.argmax(np.where(eligible, angle, -1))
        band = (
            "diagonal" if angle[i] < 75 else "square" if angle[i] < 135 else "reversal"
        )
        bend = b[i]
        rows.append(
            dict(
                match=match,
                player=player,
                band=band,
                reference=path[bend - 15 : bend + 41].tolist(),
                start_s=(b[i] - 15) / 10,
                bend_s=b[i] / 10,
                end_s=(b[i] + 40) / 10,
                degrees=angle[i],
            )
        )
    return rows


if __name__ == "__main__":
    cuts = pd.DataFrame(row for match in DEVELOPMENT for row in candidates(match))
    cuts["degrees"] = cuts["degrees"].map(lambda x: round(x, 1))
    cuts = (
        cuts.sort_values(["match", "bend_s", "player"])
        .groupby(["match", "band"])
        .head(2)
    )
    cuts.drop(columns="reference").to_csv("examples/football-cuts.csv", index=False)
    trials = []
    for trial in cuts.to_dict("records"):
        path = trial.pop("reference")
        trials.append(
            dict(
                **trial,
                start=path[0],
                targets=np.rint([path[15], path[-1]]).tolist(),
                reference=path,
            )
        )
    (ROOT / "development.json").write_text(json.dumps(trials, allow_nan=False))
    print(cuts.groupby(["match", "band"]).size())
