"""Check whether solo and two-athlete sidesteps justify a shared Ultimate pace."""

from pathlib import Path
from zipfile import ZipFile
import hashlib
import numpy as np
import pandas as pd

archive = Path("data/reference/drills/preprocessed_dataset.zip")
with archive.open("rb") as f:
    if (
        hashlib.file_digest(f, "sha1").hexdigest()
        != "8fe2a669259a484432a688d6a86c9e02f75d325d"
    ):
        raise ValueError("Unexpected Oonk archive")

rows = []
with ZipFile(archive) as z:
    for name in sorted(z.namelist()):
        p = Path(name)
        if not name.startswith("preprocessed_dataset/") or not name.endswith(
            " points vicon.parquet"
        ):
            continue
        task = p.name.rsplit(" ", 3)[0]
        if task not in ("sidestep", "double sidestep"):
            continue
        with z.open(name) as src:
            xy = pd.read_parquet(src, columns=["pelvis[0]", "pelvis[1]"])
        row = dict(
            participant=p.parent.name,
            task=task,
            trial=p.name.split()[-3],
            frames=len(xy),
        )
        if (
            len(xy) <= 30
            or not np.isfinite(xy).all().all()
            or not np.allclose(np.diff(xy.index), 1 / 60)
        ):
            row["excluded"] = "short, incomplete or irregular"
        else:
            for frames in (15, 30):
                speeds = np.linalg.norm(xy.diff(frames).iloc[frames:], axis=1) / (
                    frames / 60
                )
                row[f"peak{frames}"] = speeds.max()
                row[f"median{frames}"] = np.median(speeds)
        rows.append(row)

trials = pd.DataFrame(rows)
if len(trials) != 196:
    raise ValueError("Expected all 196 sidestep files")
trials.to_csv("reports/sidestep-trials.csv", index=False)
print(trials.groupby("task").peak30.agg(["size", "count"]))
summary = []
for metric in ["peak30", "median30", "peak15", "median15"]:
    athletes = (
        trials.groupby(["participant", "task"])[metric].median().unstack().dropna()
    )
    solo, pair = athletes["sidestep"], athletes["double sidestep"]
    diff = pair - solo
    summary.append(
        dict(
            metric=metric,
            participants=len(diff),
            solo=solo.median(),
            paired=pair.median(),
            medianChange=diff.median(),
            q25=diff.quantile(0.25),
            q75=diff.quantile(0.75),
            slower=(diff < 0).sum(),
        )
    )
report = pd.DataFrame(summary)
print(report.to_string(index=False))
report.to_csv("reports/sidesteps.csv", index=False)
