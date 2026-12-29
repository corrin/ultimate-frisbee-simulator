"""Export airborne starts and reference points for the four UFA throws in Play."""

import csv
import json

import numpy as np

from arc_fit import EARLY_PAIRS, RATE, ROOT, shots
from optitrack import frispy_air, ultrastar_air, ultrastar_passes
from pass_clock import CAMERAS, WINDOWS
from pass_forecast import airborne_inputs, state
from pass_slices import starts
from return_flight import LATE_PAIRS, lighting, observations
from shadow_pass import observations as opener
from shadow_pass import sites


def saved_paths(opening, times, worker):
    start = state(opening)
    for name, (path, _, ground) in [
        ("gravity", frispy_air(start, times, True)),
        ("TDisc", ultrastar_air(start, times, worker)),
    ]:
        if len(path) != len(times) and ground is None:
            raise ValueError("Missing forecast")
        yield name, path.tolist() + [None] * (len(times) - len(path))


def pass_window(film, window, number, settings, fly, rows, worker):
    clip = film["clip"]
    seq = (clip, number)
    cut = int(EARLY_PAIRS[seq][-1])
    points = opener() if seq == (5, 1) else observations(seq)
    points = points[np.isfinite(points).all(axis=1)]
    p, s = lighting(clip, "fixed", "both")
    observed = sites(p, s, points)
    head, tail = int(points[0, 0]), int(points[-1, 0])
    times = np.arange(tail - head + 1) * RATE
    runs = []
    slices = []
    for row in rows:
        if not (
            row["lens"] == "fixed"
            and row["calibration"] == "both"
            and float(row["spin"]) == settings["spin"]
            and row["engine"] == "disc120"
            and row["fitEngine"] in ("disc120", "TDisc")
            and int(row.get("clip", 5)) == clip
            and int(row.get("pass", 1)) == number
        ):
            continue
        shot = airborne_inputs(row, settings)
        flight = fly(row["type"], float(row["spin"]), shot, [(cut - head) * RATE])
        opening = flight["opening"]
        runs.append(
            {
                "type": row["type"],
                "fit": row["fitEngine"],
                "converged": row["success"] == "True",
                "bound": row["atBound"] == "True",
                "opening": opening,
                "samples": dict(saved_paths(opening, times, worker)),
            }
        )
        if row["fitEngine"] != "disc120":
            continue
        if "ground" in flight:
            raise ValueError("Cannot restart a landed disc")
        early = points[:, 0] <= cut
        for motion, launch in starts(
            seq, points[early, 0], observed[early, :3], state(flight["end"])
        ):
            airborne = {
                **flight["end"],
                "position": launch[0].tolist(),
                "velocity": launch[1].tolist(),
            }
            slices.append(
                {
                    "type": row["type"],
                    "fit": "disc120",
                    "converged": row["success"] == "True",
                    "bound": row["atBound"] == "True",
                    "motion": motion,
                    "cutAt": cut,
                    "opening": airborne,
                    "samples": dict(
                        saved_paths(airborne, np.arange(tail - cut + 1) * RATE, worker)
                    ),
                }
            )
    expected = 4 if seq == (5, 1) else 6
    if len(runs) != expected:
        raise ValueError(f"Expected {expected} fitted starts for {seq}")
    previous = window["passes"][number - 2]["receiver"] if number > 1 else 6
    receiver = window["passes"][number - 1]["receiver"]
    return {
        "clip": clip,
        "pass": number,
        "thrower": previous,
        "receiver": receiver,
        "offset": film["offset"],
        "camera": film["camera"],
        "dt": RATE,
        "start": head,
        "cut": cut,
        "end": tail,
        "frames": points[:, 0].astype(int).tolist(),
        "measured": observed[:, [0, 2, 1]].tolist(),
        "runs": runs,
        "slices": slices,
    }


def export():
    with (ROOT / "reports/clip5-refits.csv").open() as f:
        opening = list(csv.DictReader(f))
    with (ROOT / "reports/return-forecasts.csv").open() as f:
        others = list(csv.DictReader(f))
    with (ROOT / "reports/return-speeds.csv").open() as f:
        speeds = list(csv.DictReader(f))
    with (
        shots() as (settings, fly),
        shots(airspeed=True) as (direct, speed_flight),
        ultrastar_passes() as worker,
    ):
        for film, window in zip(CAMERAS, WINDOWS, strict=True):
            for n in range(1, 6):
                key = (film["clip"], n)
                if key == (5, 1) or key in LATE_PAIRS:
                    comparison = pass_window(
                        film,
                        window,
                        n,
                        settings,
                        fly,
                        opening if key == (5, 1) else others,
                        worker,
                    )
                    if key in LATE_PAIRS:
                        free = pass_window(
                            film, window, n, direct, speed_flight, speeds, worker
                        )
                        comparison["free"] = {
                            "runs": free["runs"],
                            "slices": free["slices"],
                        }
                    yield comparison


if __name__ == "__main__":
    (ROOT / "examples/game-flights.json").write_text(
        json.dumps(list(export()), allow_nan=False, separators=(",", ":")) + "\n",
        encoding="utf8",
        newline="\n",
    )
