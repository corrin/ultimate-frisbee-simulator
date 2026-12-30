"""Inspect the plate and its ground shadow around the four UFA releases."""

import csv
import json
import sys
from pathlib import Path

import numpy as np

from airborne_slices import pairs, pass_timing
from camera_flight import ROOT
from pass_clock import CAMERAS
from pass_sightlines import unpaired
from shadow_pass import sightings


WINDOWS = {
    (p["clip"], p["pass"]): p
    for p in json.loads((ROOT / "examples/early-throws.json").read_text(encoding="utf8"))
}
EXITS = ROOT / "examples/early-sightings.csv"


def release_search(folder):
    for (clip, number), play in WINDOWS.items():
        view = next(c for c in CAMERAS if c["clip"] == clip)
        plate = play["plate"]
        checks = range(plate[0][0], plate[-1][0] + 1)
        for video, disc, shadow in sightings(
            folder / play["file"], view["sha256"], checks, plate, play["shadow"]
        ):
            yield [
                clip, number, video, *(disc or ("", "", "")), *(shadow or ("", "", "")),
            ]


def throw_sights(sequence):
    """Return one row per observed exposure. A missing component stays missing."""
    view = WINDOWS[sequence]
    trial = view["trial"]
    release = pass_timing(sequence)[0]["release"][1]
    matched = pairs(sequence)
    plate = unpaired(sequence)
    original = np.vstack((matched, np.c_[plate, np.full((len(plate), 2), np.nan)]))
    first = min(original[:, 0])
    cut = np.genfromtxt(EXITS, skip_header=1, delimiter=",")
    cut = cut[(cut[:, 0] == sequence[0]) & (cut[:, 1] == sequence[1])]
    if not np.array_equal(cut[:, 2], np.arange(view["plate"][0][0], view["plate"][-1][0] + 1)):
        raise ValueError("Missing opening search")
    marks = cut[:, [2, 3, 4, 6, 7]]
    for label, start in [("plate", 1), ("shadow", 3)]:
        marks[np.isin(marks[:, 0], view[label + "Overlap"]), start:start + 2] = np.nan
    for old in original:
        n = old[0]
        if cut[0, 2] <= n <= cut[-1, 2]:
            [extra] = marks[marks[:, 0] == n]
            if not np.array_equal(extra, old, equal_nan=True):
                raise ValueError(f"Overlapping disc search disagrees at {n}")
    opening = marks[(marks[:, 0] >= trial) & (marks[:, 0] < first)]
    all_rows = np.vstack((original, opening[np.isfinite(opening[:, [1, 3]]).any(axis=1)]))
    all_rows = all_rows[all_rows[:, 0].argsort()]
    if np.any(np.diff(all_rows[:, 0]) <= 0) or all_rows[0, 0] < trial:
        raise ValueError("Inconsistent beginning of flight")
    return trial, release, first, all_rows


if __name__ == "__main__":
    with EXITS.open("w", newline="") as output:
        writer = csv.writer(output, lineterminator="\n")
        writer.writerow(["clip", "pass", "video", "discU", "discV", "discArea",
                         "shadowU", "shadowV", "shadowArea"])
        writer.writerows(release_search(Path(sys.argv[1])))
    for key in WINDOWS:
        start, nominal, first, sites = throw_sights(key)
        print(key, "trial", start, "nominal", nominal, "first additions", sites[sites[:, 0] < first])
