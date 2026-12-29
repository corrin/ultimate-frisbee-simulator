"""Do disc velocity estimates from a short flight window transfer to other passes?"""

import argparse
import csv

import numpy as np

from arc_fit import EARLY_PAIRS, RATE, shots
from camera_flight import ROOT
from pass_forecast import airborne_inputs, observed_motion, state
from return_flight import LATE_PAIRS, grade, lighting, report, split_pass
from shadow_pass import observations, sites


def starts(seq, early, locations, fitted):
    # The game pose and body rates are estimates even when a camera
    # supplies the translational motion at the cut.
    if not np.array_equal(early, EARLY_PAIRS[seq]):
        raise ValueError("The pass cut must precede every scored exposure")
    yield "continuedFit", fitted
    for n in sorted({5, 7, min(9, len(early)), len(early)}):
        pos, vel = observed_motion(early, locations, n, 2, seq)
        yield f"camera{n}", (pos, vel, *fitted[2:])


def comparisons(*, airspeed=False):
    with shots(airspeed=airspeed) as (settings, fly):
        for seq in EARLY_PAIRS:
            first = seq == (5, 1)
            if first and airspeed:
                continue
            if first:
                marks = observations()
                early, late = (
                    marks[marks[:, 0] <= EARLY_PAIRS[seq][-1]],
                    marks[marks[:, 0] > EARLY_PAIRS[seq][-1]],
                )
            else:
                early, late = split_pass(seq)
                if not np.array_equal(
                    late[np.isfinite(late).all(axis=1), 0], LATE_PAIRS[seq]
                ):
                    raise ValueError("Missing late pairs")
            project, sun = lighting(seq[0], "fixed", "both")
            locations = sites(project, sun, early)[:, :3]
            cut = int(early[-1, 0])
            duration = (cut - early[0, 0]) * RATE
            name = (
                "clip5-refits"
                if first
                else ("return-speeds" if airspeed else "return-forecasts")
            )
            with (ROOT / f"reports/{name}.csv").open() as f:
                opening = [
                    r
                    for r in csv.DictReader(f)
                    if r["fitEngine"] == r["engine"] == "disc120"
                    and (int(r.get("clip", 5)), int(r.get("pass", 1))) == seq
                    and r["lens"] == "fixed"
                    and r["calibration"] == "both"
                    and float(r["spin"]) == settings["spin"]
                ]
            if len(opening) != (2 if first else 3):
                raise ValueError("Missing game launch")
            for row in opening:
                shot = airborne_inputs(row, settings)
                disc = fly(row["type"], settings["spin"], shot, [duration])
                if "ground" in disc or row["success"] != "True":
                    raise ValueError("Missing in-flight pose")
                fitted = state(disc["end"])
                for method, launch in starts(seq, early[:, 0], locations, fitted):
                    details = {
                        "clip": seq[0],
                        "pass": seq[1],
                        "cut": cut,
                        "type": row["type"],
                        "atBound": row["atBound"],
                        "motion": method,
                        "positionShift": np.linalg.norm(launch[0] - fitted[0]),
                        "velocityShift": np.linalg.norm(launch[1] - fitted[1]),
                        "speed": np.linalg.norm(launch[1]),
                        **dict(
                            zip(
                                ["x", "height", "y", "vx", "vh", "vy"],
                                np.r_[launch[0], launch[1]],
                                strict=True,
                            )
                        ),
                    }
                    for result in grade(project, sun, late, cut, launch):
                        yield {**details, **result}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--air-speed",
        action="store_true",
        help="Use the speed fitted at first sighting for the short passes",
    )
    free = parser.parse_args().air_speed
    report("pass-slices-free" if free else "pass-slices", comparisons(airspeed=free))
