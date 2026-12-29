"""Check the change of direction attributed to D10 in the fourth UFA clip."""

import csv
import hashlib
import json
import sys
from itertools import product
from pathlib import Path

import cv2
import numpy as np
from scipy.stats import linregress

from camera_flight import FILM, ROOT, camera
from shadow_pass import MARKS, geometry, sites, sunlight
from track_clock import runners

FILM4 = json.loads((ROOT / "examples/clip4-d10.json").read_text())
CAPS = ROOT / "examples/clip4-cap.csv"
SITES = ROOT / "examples/clip4-sites.json"


def d10_images(path):
    if hashlib.sha256(Path(path).read_bytes()).hexdigest() != FILM4["sha256"]:
        raise ValueError("Expected the original right camera 4 file")
    video = cv2.VideoCapture(str(path))
    times, centre = np.array(FILM4["boxes"]).T
    video.set(cv2.CAP_PROP_POS_FRAMES, int(times[0]))
    try:
        for n in range(times[0], times[-1] + 1):
            ok, image = video.read()
            if not ok or image.shape[:2] != (1080, 1920):
                raise ValueError("Missing D10 frame")
            if n % FILM4["videoStep"] == 0:
                yield int(n), int(np.interp(n, times, centre)), image
    finally:
        video.release()


def measure_cap(path):
    for n, u, image in d10_images(path):
        tile = cv2.cvtColor(image[410:425, u - 15 : u + 16], cv2.COLOR_BGR2GRAY)
        mask = cv2.threshold(tile, 110, 255, cv2.THRESH_BINARY)[1]
        _, _, stats, centres = cv2.connectedComponentsWithStats(mask)
        areas = stats[1:, cv2.CC_STAT_AREA]
        if len(areas) == 0 or areas.max() < 3 or (areas == areas.max()).sum() != 1:
            raise ValueError(f"Check cap at camera frame {n}")
        x, y = centres[1 + np.argmax(areas)] + [u - 15, 410]
        yield n, round(float(x), 1), round(float(y), 1), int(areas.max())


def observations():
    caps = np.loadtxt(CAPS, delimiter=",", skiprows=1)
    if not np.array_equal(caps[:, 0], np.r_[150:211:3]) or not np.isfinite(caps).all():
        raise ValueError("Missing cap mark")
    tips = {n: (u, v) for n, u, v in FILM4["shadows"]}
    return np.array([[n, u, v, *tips[n]] for n, u, v, _ in caps if n in tips])


def field_only():
    # Static circle and cone marks are also visible at camera frame zero.
    view, _ = camera(dict(FILM, calibration={"feet": {}}))
    heads = np.asarray(FILM4["light"])
    if heads[:, 0].max() >= FILM4["boxes"][0][0]:
        raise ValueError("Late sun calibration")
    return view, sunlight(view, heads)


def track_frame(n):
    return int(n // FILM4["videoStep"] + FILM4["firstTrack"])


def timing(view, group, track):
    for shift in range(-3, 4):
        errors = []
        for n, feet in FILM4[group]:
            ids, u, v = np.array(feet).T
            pos = track[track_frame(n) + shift, ids - 1, :2]
            ground = np.column_stack((pos, np.zeros(len(pos))))
            errors.extend(view(ground) - np.column_stack((u, v)))
        yield shift, *np.sqrt(np.mean(np.square(errors), axis=0))


def compare(view, sun, marks, track):
    # A cap site estimates the horizontal position of the head. Lean,
    # gait phase and height separate this from a pelvis or a planted foot.
    paired = sites(view, sun, marks)
    plants = {n: v for n, _, v in FILM4["plants"]}
    for (n, *_), (x, y, height, residual) in zip(marks, paired, strict=True):
        f = track_frame(n)
        tx, ty = track[f, FILM4["player"] - 1, :2]
        track_v, head_v = view([[tx, ty, 0], [x, y, 0]])[:, 1]
        yield {
            "frame": f,
            "video": int(n),
            "x": round(x, 6),
            "y": round(y, 6),
            "height": round(height, 6),
            "residual": round(residual, 4),
            "trackX": tx,
            "trackY": ty,
            "trackV": round(track_v, 2),
            "siteV": round(head_v, 2),
            "plantV": plants.get(n),
        }


def incoming_velocity(rows, f):
    history = [row for row in rows if f - 4 <= row["frame"] <= f]
    time = np.array([p["frame"] for p in history])
    if not np.array_equal(time, np.arange(f - 4, f + 1)):
        raise ValueError("Incomplete D10 approach")
    return np.array(
        [linregress(time / 10, [p[k] for p in history]).slope for k in ["x", "y"]]
    )


def calibrations(marks):
    view, sun = field_only()
    yield "field", view, sun, marks
    early = np.array(FILM4["light"])
    yield "openingSun", view, sunlight(view, early[early[:, 0] == 0]), marks
    for radial in [False, True]:
        yield "laterRadial" if radial else "later", *geometry(radial), marks
    for axis, name in enumerate(["capU", "capV", "tipU", "tipV"], start=1):
        for shift in [-2, 2]:
            changed = marks.copy()
            changed[:, axis] += shift
            yield name + str(shift), view, sun, changed


def mark_sensitivity(view, sun, marks):
    # Early high y and late low y minimise the line's slope. Reverse
    # those choices for the fastest run towards the near sideline.
    seconds = np.arange(-4, 1) / 10
    for cap, shadow in [(0.5, 1), (1, 2), (2, 2)]:
        offsets = product([0], *[(-a, a) for a in (cap, cap, shadow, shadow)])
        positions = np.array([sites(view, sun, marks + d) for d in offsets])
        for i in range(4, len(marks)):
            if marks[i, 0] - marks[i - 4, 0] != 4 * FILM4["videoStep"]:
                continue
            y = positions[:, i - 4 : i + 1, 1]
            low, high = y.min(axis=0), y.max(axis=0)
            minimum = linregress(seconds, np.where(seconds < -0.2, high, low))
            maximum = linregress(seconds, np.where(seconds < -0.2, low, high))
            yield [
                cap,
                shadow,
                track_frame(marks[i, 0]),
                low[-1],
                high[-1],
                minimum.slope,
                maximum.slope,
            ]


def run(video=None):
    if FILM4["sha256"] != MARKS["sha256"] or FILM4["camera"] != FILM["camera"]:
        raise ValueError("Field marks from a different camera")
    if video:
        points = list(measure_cap(video))
        with CAPS.open("w", newline="") as stream:
            out = csv.writer(stream, lineterminator="\n")
            out.writerow(["video", "u", "v", "pixels"])
            out.writerows(points)
    track = runners(4)
    view, sun = field_only()
    with (ROOT / "reports/d10-pixels.csv").open("w", newline="") as stream:
        out = csv.writer(stream, lineterminator="\n")
        out.writerow(["capPx", "tipPx", "frame", "lowY", "highY", "lowVy", "highVy"])
        out.writerows(mark_sensitivity(view, sun, observations()))
    for group in ["early", "later"]:
        print(group, np.array(list(timing(view, group, track))).round(2))
    with (ROOT / "reports/d10-sensitivity.csv").open("w", newline="") as stream:
        out = csv.writer(stream, lineterminator="\n")
        out.writerow(
            [
                "calibration",
                "frame",
                "x",
                "y",
                "vx",
                "vy",
                "height",
                "residual",
                "trackX",
                "trackY",
                "trackV",
                "siteV",
                "plantV",
            ]
        )
        for name, project, sun, marks in calibrations(observations()):
            rows = list(compare(project, sun, marks, track))
            if name == "field":
                samples = [{k: row[k] for k in ("frame", "x", "y")} for row in rows]
                SITES.write_text(json.dumps(samples, indent=2) + "\n", encoding="utf-8")
            for i, r in enumerate(rows):
                f = r["frame"]
                v = (
                    incoming_velocity(rows, f).round(6)
                    if i >= 4 and rows[i - 4]["frame"] == f - 4
                    else ("", "")
                )
                out.writerow(
                    [
                        name,
                        f,
                        r["x"],
                        r["y"],
                        *v,
                        r["height"],
                        r["residual"],
                        r["trackX"],
                        r["trackY"],
                        r["trackV"],
                        r["siteV"],
                        r["plantV"],
                    ]
                )


if __name__ == "__main__":
    run(*sys.argv[1:])
