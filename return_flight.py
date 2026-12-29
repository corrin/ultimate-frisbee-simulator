"""Predict three additional UFA passes from the first visible flight segment."""

import argparse
import csv
import json
from functools import lru_cache
from itertools import product

import numpy as np

from arc_fit import EARLY_PAIRS, RATE
from camera_flight import FILM, ROOT, camera
from optitrack import PLATE, airborne
from pass_clock import CAMERAS, MARKS
from pass_forecast import reception, rms
from pass_refit import candidates, fit
from shadow_pass import geometry, pass_pixels, sites, sunlight
from shadow_pass import observations as opener

CLIP2 = json.loads((ROOT / "examples/clip2-sun.json").read_text())
LATE_PAIRS = {
    (2, 4): np.r_[422, 424:436],
    (5, 2): np.r_[421, 424, 426:429],
    (5, 4): np.r_[587:598],
}


@lru_cache
def additional_throws():
    a = np.genfromtxt(MARKS, delimiter=",", skip_header=1)
    if not np.isfinite(a[:, [0, 1, 2, 3, 4, 7]]).all() or not np.array_equal(
        np.isnan(a[:, [5, 6, 8]]), np.repeat(np.isnan(a[:, 5:6]), 3, axis=1)
    ):
        raise ValueError("Incomplete short pass sightings")
    return a


def observations(sequence):
    c, j = sequence
    a = additional_throws()
    points = a[(a[:, 0] == c) & (a[:, 1] == j), 2:]
    if not np.all(np.diff(points[:, 0]) > 0):
        raise ValueError("Unordered pass sightings")
    return points


def split_pass(sequence):
    marks = observations(sequence)
    paired = marks[np.isfinite(marks).all(axis=1)]
    early, late = EARLY_PAIRS[sequence], LATE_PAIRS[sequence]
    if not np.array_equal(paired[:, 0], np.r_[early, late]):
        raise ValueError("Unexpected gaps in the UFA flight")
    return paired[: len(early)], marks[marks[:, 0] > early[-1]]


@lru_cache
def lighting(clip, lens, group):
    if clip == 5 or group == "camera4":
        return geometry(
            lens == "radial", 0 if group in ("both", "camera4") else int(group)
        )
    p, _ = camera(FILM, lens == "radial")
    players = np.array(CLIP2["players"], float)
    if group != "both":
        players = players[players[:, 0] == int(group)]
    return p, sunlight(p, players)


def views(clip):
    yield "fixed", "both"
    yield "radial", "both"
    for n in ["165", "390", "camera4"] if clip == 2 else ["240", "264"]:
        yield "fixed", n


def camera_sites():
    for film in CAMERAS:
        clip = film["clip"]
        for lens, group in views(clip):
            p, s = lighting(clip, lens, group)
            for j in range(1, 6):
                if (clip, j) == (5, 1):
                    tail = reception()
                    data = np.vstack((opener(), tail[tail[:, 0] < 333]))
                else:
                    data = observations((clip, j))
                paired = data[np.isfinite(data).all(axis=1)]
                if not len(paired):
                    continue
                for row, xyz in zip(paired, sites(p, s, paired), strict=True):
                    yield {
                        "clip": clip,
                        "pass": j,
                        "lens": lens,
                        "calibration": group,
                        "video": int(row[0]),
                        "track": (row[0] - film["offset"]) / 3,
                        "x": xyz[0],
                        "y": xyz[1],
                        "height": xyz[2],
                        "reprojection": xyz[3],
                    }


def check_lighting():
    checks = np.array(CLIP2["checks"], float)
    for lens, group in views(2):
        project, sun = lighting(2, lens, group)
        found = sites(project, sun, checks)
        feet = project(found[:, :3] * [1, 1, 0])
        for row, point, foot in zip(checks, found, feet, strict=True):
            yield {
                "lens": lens,
                "group": group,
                "u": int(row[1]),
                "v": int(row[2]),
                "sunX": sun[0],
                "sunY": sun[1],
                "headHeight": point[2],
                "reprojection": point[3],
                "footMiss": np.linalg.norm(foot - row[5:7]),
            }


def grade(project, sun, late, start, launch):
    # A visible disc without a clear shadow can check the projected image only.
    paired = np.isfinite(late).all(axis=1)
    observed = sites(project, sun, late[paired])[:, :3]
    times = np.r_[0, (late[:, 0] - start) * RATE]
    for engine, poses, rotations, landing in airborne(launch, times):
        np.testing.assert_allclose(poses[0], launch[0], atol=1e-9)
        np.testing.assert_allclose(
            rotations[0].apply(PLATE), launch[2].apply(PLATE), atol=1e-9
        )
        path = poses[1:, [0, 2, 1]]
        complete = len(path) == len(late)
        visible = paired[: len(path)].sum()
        enough = visible == len(observed)
        pixels = pass_pixels(project, sun, path) if len(path) else None
        if enough:
            matched = paired[: len(path)]
            error = path[matched] - observed
            shadow = pixels[matched, 2:] - late[paired, 3:5]
        yield {
            "engine": engine,
            "ground": landing,
            "visiblePairs": visible,
            "pairedRms": rms(error) if enough else None,
            "endGap": np.linalg.norm(error[-1]) if enough else None,
            "endHeightError": error[-1, 2] if enough else None,
            "shadowPx": rms(shadow) if enough else None,
            "platePx": rms(pixels[:, :2] - late[:, 1:3]) if complete else None,
        }


def comparisons(*, airspeed=False):
    with candidates(airspeed=airspeed) as (settings, trial):
        for seq in LATE_PAIRS:
            early, late = split_pass(seq)
            for lens, group in views(seq[0]):
                p, s = lighting(seq[0], lens, group)
                spins = [settings["spin"]]
                if lens == "fixed" and group == "both":
                    spins += [0.5, 0.0]
                for spin, style, engine in product(
                    spins,
                    ["forehand", "backhand", "push"],
                    ["disc120", "TDisc", "FrisPy"],
                ):
                    details, launch = fit(
                        settings, engine, trial(engine), style, spin, p, s, early, seq
                    )
                    for row in grade(p, s, late, int(early[0, 0]), launch):
                        if row["engine"] == engine:
                            print(
                                *seq,
                                lens,
                                group,
                                style,
                                round(spin, 3),
                                engine,
                                details["success"],
                                details["atBound"],
                                row["pairedRms"],
                                flush=True,
                            )
                        yield {
                            "clip": seq[0],
                            "pass": seq[1],
                            "lens": lens,
                            "calibration": group,
                            "start": int(early[0, 0]),
                            "through": int(early[-1, 0]),
                            "scoreThrough": int(late[-1, 0]),
                            **details,
                            **row,
                        }


def report(name, records):
    rows = list(records)
    with (ROOT / "reports" / (name + ".csv")).open("w", newline="") as stream:
        out = csv.DictWriter(stream, fieldnames=rows[0], lineterminator="\n")
        out.writeheader()
        out.writerows(rows)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--air-speed",
        action="store_true",
        help="Estimate flight speed independently of the release preset",
    )
    if parser.parse_args().air_speed:
        report("return-speeds", comparisons(airspeed=True))
    else:
        report("return-arc", camera_sites())
        report("clip2-shadows", check_lighting())
        report("return-forecasts", comparisons())
