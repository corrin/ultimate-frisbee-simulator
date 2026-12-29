"""Check whether changing field heading alters the same Ultimate pass in still air."""

import json

import numpy as np
from scipy.spatial.transform import Rotation

from arc_fit import RATE, ROOT, shots
from optitrack import CHECK, PLATE, airborne, capture, launch, plate_frame
from pass_forecast import state
from release_limits import CLOCK, commands, groups, mean_pose, variants
from return_flight import report


def cases():
    take = capture()
    yield (
        "UTA165",
        launch(take, 165, 2, plate_frame(take, "markers")),
        np.r_[0, take[CHECK, 1] - take[165, 1]],
    )
    games = json.loads((ROOT / "examples/game-flights.json").read_text())
    example = next(m for m in games if (m["clip"], m["pass"]) == (5, 1))
    opening = next(
        r["opening"]
        for r in example["runs"]
        if r["type"] == "forehand" and r["fit"] == "disc120"
    )
    yield "O6", state(opening), np.arange(31) * RATE
    with shots() as (settings, fly):
        for row, w, _ in groups():
            if row["study"] == "Sasakawa2018" and row["group"] == "skilled":
                start = mean_pose(settings, fly, row, commands(fly, row, w))
                for label, trial in variants(start, row, w):
                    if label != "studySpin":
                        yield "skilled-" + label, trial, CLOCK


def turn_pass(start, yaw):
    # Angular velocity uses the disc's body axes. Only world vectors and
    # the body-to-field transformation turn with the pitch.
    p, v, r, w = start
    return yaw.apply(p), yaw.apply(v), yaw * r, w


def residual(reference, rotated, yaw):
    common = min(len(reference[0]), len(rotated[0]))
    delta = reference[0][:common] - yaw.inv().apply(rotated[0][:common])
    original = reference[1][:common].apply(PLATE)
    other = (yaw.inv() * rotated[1][:common]).apply(PLATE)
    np.testing.assert_allclose(delta[0], 0, atol=1e-9)
    np.testing.assert_allclose(original[0], other[0], atol=1e-9)
    tilt = np.arctan2(
        np.linalg.norm(np.cross(original, other), axis=1),
        (original * other).sum(axis=1),
    )
    return {
        "common": common,
        "ground": reference[2],
        "turnedGround": rotated[2],
        "maxPositionM": np.linalg.norm(delta, axis=1).max(),
        "maxHeightM": np.abs(delta[:, 1]).max(),
        "maxNormalDeg": np.rad2deg(tilt).max(),
    }


def compare():
    for label, start, times in cases():
        control = {name: result for name, *result in airborne(start, times)}
        for heading in [45, 90, 180]:
            yaw = Rotation.from_euler("y", heading, degrees=True)
            for name, *prediction in airborne(turn_pass(start, yaw), times):
                check = residual(control[name], prediction, yaw)
                print(
                    label,
                    heading,
                    name,
                    check["maxPositionM"],
                    check["maxNormalDeg"],
                    flush=True,
                )
                yield {"throw": label, "heading": heading, "engine": name, **check}


if __name__ == "__main__":
    report("flight-heading", compare())
