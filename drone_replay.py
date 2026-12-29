"""Build offline flight comparisons from the USO measurements."""

import csv
import json

import numpy as np

from arc_fit import shots
from drone_forecast import enough, motion, observed
from drone_partial import EXTRA, LINE, REPORT, plate_frames
from drone_pass import (
    CLIP,
    HZ,
    ROOT,
    camera,
    pitch_camera,
    seconds,
    sightings,
    transforms,
)
from game_flights import saved_paths
from optitrack import ultrastar_passes
from pass_forecast import airborne_inputs
from shadow_pass import sites


def recording(number, forecasts, fly, settings, worker, mask=None):
    early, late, (p, s) = observed(number, "main")
    if mask:
        early, late = plate_frames(number)
    if not enough(early, late):
        return None
    frames = np.vstack([early, late])
    points = None if mask else sites(p, s, frames)
    first, last = int(early[0, 0]), int(late[-1, 0])
    cut = int(early[-1, 0])
    times = seconds(np.arange(first, last + 1), first)
    initial, slices = [], []
    for row in forecasts:
        if not (
            int(row["pass"]) == number
            and row.get("setting", "main") == "main"
            and row.get("mask") == mask
            and row["model"] == "disc120"
            and row["converged"] == "True"
        ):
            continue
        if not (
            int(row["start"]) == first
            and int(row["cut"]) == cut
            and int(row["end"]) == last
        ):
            raise ValueError("Changed USO forecast window")
        shot = airborne_inputs(row, settings)
        extend = row["fit"] == "disc120" and mask is None
        flight = fly(
            row["type"],
            float(row["spin"]),
            shot,
            [times[cut - first]] if extend else [],
        )
        if "ground" in flight:
            raise ValueError("Landing before end of early fit")
        labels = {
            "type": row["type"],
            "fit": row["fit"],
            "bound": row["atBound"] == "True",
            "converged": True,
            "fitPixels": float(row["fitRms"]),
        }
        opening = flight["opening"]
        initial.append(
            {
                **labels,
                "opening": opening,
                "samples": dict(saved_paths(opening, times, worker)),
            }
        )
        if not extend:
            continue
        pos, v = motion(early, points[: len(early)])
        fitted = flight["end"]
        for key, state in [
            ("continuedFit", fitted),
            (
                "camera6",
                {
                    **fitted,
                    "position": pos[[0, 2, 1]].tolist(),
                    "velocity": v[[0, 2, 1]].tolist(),
                },
            ),
        ]:
            slices.append(
                {
                    **labels,
                    "opening": state,
                    "cutAt": cut,
                    "motion": key,
                    "samples": dict(
                        saved_paths(
                            state, seconds(np.arange(cut, last + 1), cut), worker
                        )
                    ),
                }
            )
    if not initial:
        raise ValueError("No USO fits")
    hs = transforms()
    center = camera()[2]
    projection = pitch_camera("penalty", center, from_rays=True)
    image = [
        (np.linalg.inv(hs[n]) @ projection).T.ravel().tolist()
        for n in range(first, last + 1)
    ]
    raw = {int(r[1]): r[3:5] for r in sightings(number)}
    if mask:
        extras = np.loadtxt(EXTRA, delimiter=",", skiprows=1, ndmin=2)
        raw.update({int(r[1]): r[3:5] for r in extras if r[0] == number})
        observation = {
            "mask": mask,
            "shadow": int(early[np.isfinite(early[:, 3]), 0][0])
            if mask == "first"
            else None,
            "partial": [int(n) for n in frames[:, 0] if n in LINE],
        }
    else:
        observation = {"measured": points[:, [0, 2, 1]].tolist()}
    return {
        "clip": "drone",
        "pass": number,
        "dt": 1 / HZ,
        "clock": times.tolist(),
        "camera": CLIP["source"],
        "start": first,
        "end": last,
        "cut": cut,
        "frames": frames[:, 0].astype(int).tolist(),
        **observation,
        "plate": [raw[int(n)].tolist() for n in frames[:, 0]],
        "center": center.tolist(),
        "image": image,
        "runs": initial,
        "slices": slices,
    }


def export(*, partial=False):
    report = REPORT if partial else ROOT / "reports/drone-forecasts.csv"
    name = "drone-projections" if partial else "drone-flights"
    with report.open() as f:
        forecasts = list(csv.DictReader(f))
    result = []
    with shots(airspeed=True) as (settings, fly), ultrastar_passes() as worker:
        for number in range(1, 7):
            for mask in ["first", "none"] if partial else [None]:
                replay = recording(number, forecasts, fly, settings, worker, mask)
                if replay:
                    result.append(replay)
    (ROOT / f"examples/{name}.json").write_text(
        json.dumps(result, separators=(",", ":"), allow_nan=False) + "\n"
    )


if __name__ == "__main__":
    export()
    export(partial=True)
