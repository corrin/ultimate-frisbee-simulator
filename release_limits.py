"""Can the game issue the releases reported in Ultimate throwing experiments?"""

import csv
import math

import numpy as np
from scipy.optimize import brentq, least_squares

from arc_fit import ROOT, shots
from optitrack import PLATE, airborne
from pass_forecast import state

# The release point is unreported. Compare the first second in the air
# from the same 1.29 m grip height as the opening O6 drill.
GRIP = [0, 0, 1.29, 0]
CLOCK = np.array([0, 0.25, 0.5, 0.75, 1.0])


def groups():
    with (ROOT / "examples/release-studies.csv").open() as f:
        for row in csv.DictReader(f):
            factor = {"rev/s": math.tau, "rad/s": 1.0}[row["spinUnit"]]
            yield row, float(row["meanSpin"]) * factor, float(row["sdSpin"]) * factor


def commands(fly, row, spin):
    style = row["throw"]

    def start(power, rotation):
        return state(fly(style, rotation, [*GRIP, power, 0, 0, 0], [])["opening"])

    slow, fast = start(0, 0), start(1, 1)
    speed = float(row["meanSpeedMps"])
    low, high = np.linalg.norm(slow[1]), np.linalg.norm(fast[1])
    floor, ceiling = abs(slow[3][2]), abs(fast[3][2])
    power = brentq(
        lambda p: np.linalg.norm(start(p, 0)[1]) - np.clip(speed, low, high), 0, 1
    )
    setting = brentq(
        lambda s: abs(start(power, s)[3][2]) - np.clip(spin, floor, ceiling), 0, 1
    )
    selected = start(power, setting)
    return {
        "speedFloor": low,
        "speedCeiling": high,
        "spinFloor": floor,
        "spinCeiling": ceiling,
        "power": power,
        "spin": setting,
        "gameMps": np.linalg.norm(selected[1]),
        "gameRadSec": selected[3][2],
        "missMps": speed - np.linalg.norm(selected[1]),
        "missRadSec": spin - abs(selected[3][2]),
    }


def plate_angles(launch):
    # Sasakawa 2018, chapter 2. The study frame is right, forward, up.
    # DiscPhysics body X is forward and body Y points left.
    _, v, attitude, _ = launch
    forward, left, normal = attitude.as_matrix().T
    nose = np.arccos(np.clip(forward[0], -1, 1)) * np.sign(forward[1])
    bank = np.arccos(np.clip(-left[2], -1, 1)) * np.sign(left[1])
    attack = -np.arcsin(np.clip(v @ normal / np.linalg.norm(v), -1, 1))
    return np.rad2deg([nose, bank, attack])


def mean_pose(settings, fly, row, limits):
    observed = np.array(
        [float(row[k]) for k in ("meanNoseDeg", "meanBankDeg", "meanAttackDeg")]
    )

    def pose(angles):
        shot = [*GRIP, limits["power"], *angles]
        return state(fly("forehand", limits["spin"], shot, [])["opening"])

    # Translate the study's angle convention using the fork's own release frame.
    estimate = least_squares(
        lambda a: plate_angles(pose(a)) - observed,
        np.deg2rad(observed),
        bounds=(settings["low"][2:], settings["high"][2:]),
    )
    np.testing.assert_allclose(plate_angles(pose(estimate.x)), observed, atol=1e-6)
    return pose(estimate.x)


def variants(launch, row, spin):
    pos, vel, pose, _ = launch
    yield "command", launch
    yield "studySpin", (pos, vel, pose, np.array([0.0, 0.0, spin]))
    # Positive roll is about the forward axis, pitch about the right axis.
    yield (
        "studyRates",
        (
            pos,
            vel,
            pose,
            np.array(
                [float(row["meanRollRadSec"]), -float(row["meanPitchRadSec"]), spin]
            ),
        ),
    )


def comparison():
    with shots() as (settings, fly):
        for row, spin, sd in groups():
            limits = commands(fly, row, spin)
            scenario = {
                "study": row["study"],
                "group": row["group"],
                "type": row["throw"],
            }
            yield (
                "release-range",
                {
                    **scenario,
                    "observedMps": float(row["meanSpeedMps"]),
                    "observedRadSec": spin,
                    "sdRadSec": sd,
                    **limits,
                },
            )
            if not row["meanPitchRadSec"]:
                continue
            launch = mean_pose(settings, fly, row, limits)
            baseline = {}
            for method, start in variants(launch, row, spin):
                for name, path, orient, ground in airborne(start, CLOCK):
                    if ground is None and len(path) != len(CLOCK):
                        raise ValueError("Incomplete airborne forecast")
                    np.testing.assert_allclose(path[0], start[0], atol=1e-9)
                    normals = orient.apply(PLATE)
                    np.testing.assert_allclose(
                        normals[0], start[2].apply(PLATE), atol=1e-9
                    )
                    if method == "command":
                        baseline[name] = path, normals
                    reference, direction = baseline[name]
                    common = min(len(reference), len(path))
                    turn = np.rad2deg(
                        np.arccos(
                            np.clip(
                                (normals[:common] * direction[:common]).sum(axis=1),
                                -1,
                                1,
                            )
                        )
                    )
                    for i, t in enumerate(CLOCK[1:], 1):
                        yield (
                            "release-rates",
                            {
                                **scenario,
                                "method": method,
                                "engine": name,
                                "t": t,
                                "ground": ground,
                                "forward": path[i, 0] if i < len(path) else None,
                                "right": path[i, 2] if i < len(path) else None,
                                "height": path[i, 1] if i < len(path) else None,
                                "distanceFromCommand": np.linalg.norm(
                                    path[i] - reference[i]
                                )
                                if i < common
                                else None,
                                "tiltFromCommand": turn[i] if i < common else None,
                            },
                        )


if __name__ == "__main__":
    from return_flight import report

    rows = list(comparison())
    for name in ["release-range", "release-rates"]:
        report(name, [r for n, r in rows if n == name])
