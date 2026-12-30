"""Can the camera and release bracket place the aerial fit near the UFA handler?"""

import csv
import json

import numpy as np
from numpy.linalg import norm

from airborne_slices import pairs, pass_timing
from arc_fit import RATE, shots
from camera_flight import FILM, ROOT
from fit_throw import trial
from pass_sightlines import bearings
from return_flight import lighting, observations, sites, views
from track_clock import runners


def sight_gap(lens, sight, xyz):
    """Shortest distance from a simulated centre to the observed disc's viewing ray."""
    centre, (axis,) = bearings([sight], lens == "radial")
    point = xyz - centre
    if point @ axis <= 0:
        raise ValueError("Disc behind the UFA camera")
    return norm(np.cross(axis, point)) / norm(axis)


def checks(settings, fly, fit):
    clip, number = sequence = fit["clip"], fit["number"]
    film, window = pass_timing(sequence)
    start = fit["frame"]
    if start != window["release"][1]:
        raise ValueError("Wrong release bracket")
    with (ROOT / "data" / f"2_{clip}.csv").open() as stream:
        handler, = (
            int(row["id"])
            for row in csv.DictReader(stream)
            if int(row["frame"]) == start and row["holder"].lower() == "true"
        )
    handler_xy = runners(clip)[start, handler - 1, :2]
    best = min(fit["controls"], key=lambda a: a.get("worst", np.inf))
    marks = pairs(sequence)
    # The unpaired sighting, where available, supplies a check before the
    # first depth estimate. It cannot identify depth on its own.
    first = FILM["disc"][0] if sequence == (5, 1) else observations(sequence)[0, :3]
    for lens, sunlight in views(clip):
        scan = sites(*lighting(clip, lens, sunlight), marks)[:, :3]
        for anchor in film["release"]:
            times = (marks[:, 0] - anchor) * RATE
            if times[0] < 0 or first[0] < anchor:
                raise ValueError("Sight before launch")
            # Hold the tracking sample and throw family constant. Each trial
            # refits one initial state to that camera reconstruction.
            attempt = trial(settings, fly, best["style"], times, scan, best["seed"])
            row = {
                "clip": clip, "pass": number, "frame": start, "handler": handler,
                "lens": lens, "sunlight": sunlight, "release": anchor,
                "nominal": lens == "fixed" and sunlight == "both" and anchor == film["release"][1],
                "style": best["style"], "firstSighting": int(first[0]),
                "firstPair": int(marks[0, 0]), "status": attempt["status"],
            }
            if "shot" in attempt:
                shot = attempt["shot"]
                image = fly(best["style"], attempt["spin"], shot, [(first[0] - anchor) * RATE])
                row.update(
                    x=shot[0], y=shot[1], height=shot[2],
                    horizontalGap=norm(shot[:2] - handler_xy),
                    earliestRayGap=sight_gap(lens, first[1:3], image["path"][0]),
                    worst=attempt["worst"], bound=attempt["atBound"],
                    leastSquares=attempt["leastSquares"], peak=attempt["peak"],
                )
            yield row


if __name__ == "__main__":
    fits = json.loads((ROOT / "reports/whole-play-fits.json").read_text())
    rows = []
    with shots() as (config, fly):
        for fit in fits:
            for row in checks(config, fly, fit):
                rows.append(row)
                print(row["clip"], row["pass"], row["release"], row.get("horizontalGap"),
                      row.get("earliestRayGap"), row.get("worst"), flush=True)
    with (ROOT / "reports/whole-release.csv").open("w", newline="") as stream:
        fields = dict.fromkeys(k for row in rows for k in row)
        output = csv.DictWriter(stream, fieldnames=list(fields), lineterminator="\n")
        output.writeheader()
        output.writerows(rows)
