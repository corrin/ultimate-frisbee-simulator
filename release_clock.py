"""Which UFA launch frames are compatible with the visible throwing arm?"""

import csv
import json
from functools import lru_cache

import numpy as np
from numpy.linalg import norm

from arc_fit import RATE, ROOT, shots
from opening_sights import EXITS, WINDOWS
from pass_clock import CAMERAS
from pass_sightlines import bearings
from sun_flight import measure, save
from sun_orders import HANDLER, best_commands, from_handler


@lru_cache
def launch_views():
    with (ROOT / "reports/release-poses.csv").open() as f:
        data = list(csv.DictReader(f))
    return data


@lru_cache
def wrist_lines(sequence, video, player, radial=False):
    parts = {}
    for part in ("Right Wrist", "Left Wrist", "Right Shoulder", "Left Shoulder"):
        readings = [r for r in launch_views() if (int(r["clip"]), int(r["pass"])) == sequence
                    and int(r["video"]) == video and int(r["id"]) == player and r["part"] == part]
        expected = {(model, offset) for model in ("body7", "soccer") for offset in (-2, 0, 2)}
        if len(readings) != 6 or {(r["model"], int(r["offset"])) for r in readings} != expected:
            raise ValueError("Missing view of the thrower's arm")
        uv = np.asarray([[float(r["u"]), float(r["v"])] for r in readings])
        if not np.isfinite(uv).all() or np.any(uv <= 0):
            raise ValueError("Invalid arm sighting")
        parts[part] = bearings(uv, radial)
    return parts


def arm_distances(sequence, video, player, site, radial=False):
    lines = wrist_lines(sequence, video, player, radial)
    evidence = {}
    for part, (camera, direction) in lines.items():
        delta = norm(np.cross(site - camera, direction), axis=1)
        prefix = part[0] + part.split()[1]
        evidence[prefix + "Min"] = min(delta)
        evidence[prefix + "Max"] = max(delta)
    return evidence


def launch_frames(settings, fly):
    # Include the original bracket and the additional opening sightings.
    for sequence, window in WINDOWS.items():
        clip, number = sequence
        film = next(c for c in CAMERAS if c["clip"] == clip)
        end = film["passes"][number - 1]["release"][-1]
        view = measure(sequence)
        for launch in range(window["plate"][0][0], end + 1):
            fits, choice = best_commands(settings, fly, view, "midpoint", view.video[-1], launch)
            yield dict(clip=clip, number=number, video=launch,
                       skipped=int(sum(view.video < launch)), attempts=fits, choice=choice)


def compare_frames(trials):
    for case in trials:
        clip, number = sequence = case["clip"], case["number"]
        view = measure(sequence)
        handler = HANDLER[sequence]
        n = case["video"]
        for i, fit in enumerate(case["attempts"]):
            row = dict(clip=clip, number=number, handler=handler, video=n,
                       skipped=case["skipped"], used=int(sum(view.video >= n)),
                       style=fit["style"], seed=fit["seed"], chosen=i == case["choice"],
                       status=fit["status"])
            if "shot" in fit:
                xyz = np.array(fit["shot"][:3])
                row.update(gap=norm(xyz[:2] - from_handler(sequence, n)), height=xyz[2],
                           peak=fit["worst"], atBound=fit["atBound"],
                           **arm_distances(sequence, n, handler, xyz))
            yield row


def challenge_windup(cases, fly):
    """An earlier launch must also account for any visible plate in the windup."""
    marks = np.genfromtxt(EXITS, delimiter=",", skip_header=1)
    for case in cases:
        if case["choice"] is None:
            continue
        clip, number = seq = case["clip"], case["number"]
        window = WINDOWS[seq]
        launch = case["video"]
        extra = marks[(marks[:, 0] == clip) & (marks[:, 1] == number) &
                      (marks[:, 2] >= launch) & (marks[:, 2] < window["trial"]) &
                      np.isfinite(marks[:, 3])]
        if not len(extra):
            continue
        choice = case["attempts"][case["choice"]]
        readings = (extra[:, 2] - launch) * RATE
        path = fly(choice["style"], choice["spin"], choice["shot"], readings)
        if path.get("ground") is not None:
            raise ValueError("Premature landing in the launch window")
        centre, rays = bearings(extra[:, 3:5])
        miss = norm(np.cross(path["path"] - centre, rays), axis=1)
        for video, error in zip(extra[:, 2], miss, strict=True):
            yield dict(clip=clip, number=number, launch=launch, style=choice["style"],
                       video=int(video), ambiguous=video in window["plateOverlap"],
                       peak=choice["worst"], minimum=error)


if __name__ == "__main__":
    cases = []
    with shots() as (settings, fly):
        for case in launch_frames(settings, fly):
            print(case["clip"], case["number"], case["video"], case["choice"], flush=True)
            cases.append(case)
    (ROOT / "reports/release-clock.json").write_text(
        json.dumps(cases, allow_nan=False, indent=2) + "\n", encoding="utf8", newline="\n"
    )
    save("release-clock", compare_frames(cases))
    with shots() as (_, fly):
        save("release-windup", challenge_windup(cases, fly))
