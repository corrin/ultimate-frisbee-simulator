"""Independent cut check on two SkillCorner games outside the M11 selection."""

import json
from pathlib import Path

import pandas as pd

from football_cuts import select_cuts

ROOT = Path("data/reference/SkillCorner/data/matches")
MATCHES = (2006229, 2006363)


def shortlist(match):
    if match not in MATCHES:
        raise ValueError("Outside the two-game comparison")
    folder = ROOT / str(match)
    info = json.loads((folder / f"{match}_match.json").read_text(encoding="utf8"))
    roles = {p["id"]: p["player_role"]["acronym"] for p in info["players"]}
    positions = []
    with (folder / f"{match}_tracking_extrapolated.jsonl").open() as src:
        for line in src:
            f = json.loads(line)
            if f["period"] is None:
                continue
            holder = (f["possession"] or {}).get("player_id")
            for p in f["player_data"]:
                if p["is_detected"] and p["player_id"] != holder:
                    positions.append(
                        (f["period"], f["frame"], p["player_id"], p["x"], p["y"])
                    )
    data = pd.DataFrame(positions, columns=["period", "frame", "player", "x", "y"])
    rows = []
    for period, half in data.groupby("period"):
        grid = range(half.frame.min(), half.frame.max() + 1)
        xy = half.pivot(index="frame", columns="player", values=["x", "y"]).reindex(
            grid
        )
        xy.columns = [f"{pid}_{axis}" for axis, pid in xy.columns]
        for cut in select_cuts(match, xy, xy.filter(regex="_x$").columns):
            pid = int(cut["player"])
            rows.append(
                dict(
                    match=match,
                    period=period,
                    player=pid,
                    role=roles[pid],
                    degrees=cut["degrees"],
                    bend=grid.start + round(cut["bend_s"] * 10),
                    band=cut["band"],
                    reference=cut["reference"],
                )
            )
    rows.sort(key=lambda r: (r["bend"], r["player"]))

    return rows


if __name__ == "__main__":
    previous = pd.read_csv("examples/cut-windows.csv")
    seen = set(previous.loc[previous.source == "SkillCorner", "player"])
    chosen = []
    for match in MATCHES:
        rows = pd.DataFrame(shortlist(match))
        top = rows.sort_values(
            ["degrees", "bend"], ascending=[False, True]
        ).drop_duplicates("player")
        for row in (
            top.sort_values(["bend", "player"])
            .groupby("band")
            .head(2)
            .to_dict("records")
        ):
            pid = row["player"]
            row["exclude"] = (
                "keeper" if row["role"] == "GK" else "repeat" if pid in seen else ""
            )
            seen.add(pid)
            chosen.append(row)
    report = pd.DataFrame(chosen).drop(columns="reference")
    print(report.to_string(index=False))
    report.to_csv("reports/check-selection.csv", index=False)
    Path("data/reference/check.json").write_text(
        json.dumps([r for r in chosen if not r["exclude"]], allow_nan=False)
    )
