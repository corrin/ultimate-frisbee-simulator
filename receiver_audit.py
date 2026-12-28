"""Apply the existing UFATrack checks to all scored receiver approaches."""
import pandas as pd

from ufa_check import audit


def main():
    splits = pd.read_csv("reports/sprints.csv")
    limit = splits.query("sex=='all' and metric=='segment_mps' and m==40").p90.item()
    routes = pd.read_csv("reports/reception-bends.csv")
    keys = ["clip", "frame", "id"]
    cases = routes[keys].drop_duplicates()
    if len(cases) != 23 or not set(cases["clip"]) <= set(range(1, 6)):
        raise ValueError("Unexpected receiver set")
    tracks = {i: audit(i, limit) for i in cases["clip"].unique()}
    rows = []
    for clip, frame, player in cases.itertuples(index=False):
        d = tracks[clip]
        window = d[(d.id == player) & d.frame.between(frame - 18, frame)]
        if len(window) != 19:
            raise ValueError("Incomplete approach")
        rows.append(dict(clip=clip, frame=frame, id=player, entry=window.mps.iloc[0],
                         peak=window.mps.max(), fastest_end=window.loc[window.mps.idxmax(), "frame"],
                         fast=window.fast.sum(), edge=window.edge.sum()))
    flags = pd.DataFrame(rows)
    flags.to_csv("reports/receiver-audit.csv", index=False, float_format="%.5f")
    matched = routes.merge(flags, on=keys, validate="many_to_one")
    clean = matched[(matched.fast == 0) & (matched.edge == 0)]
    for name, group in (("all", matched), ("unflagged", clean)):
        print(name, group.groupby("name").agg(
            n=("id", "size"), direct=("directError", "mean"),
            bends=("redirectedError", "mean"), p95=("p95", "mean"),
            redirected=("redirectedP95", "mean"), shifts=("shifts", "sum"),
            redirected_shifts=("redirectedShifts", "sum")).to_string())


if __name__ == "__main__":
    main()
