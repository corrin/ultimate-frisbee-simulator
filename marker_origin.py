"""Check the release velocity inferred from UTAFrisbee's spinning marker set."""

from itertools import product

import cv2
import numpy as np
from scipy.spatial.transform import Rotation

from flight_heading import cases, residual
from optitrack import airborne, capture, compare, launch, plate_frame
from return_flight import report


def disc_offset(take):
    row = take[159]
    orient = Rotation.from_quat(row[2:6])
    plate = plate_frame(take, "markers")
    markers = row[10:22].reshape(3, 4)[:, :3]
    local = (orient * plate).inv().apply(markers - row[6:9])
    np.testing.assert_allclose(local[:, 2], 0, atol=2e-6)
    centre, r = cv2.minEnclosingCircle(np.ascontiguousarray(local[:, :2], np.float32))
    np.testing.assert_allclose(
        np.linalg.norm(local[:, :2] - centre, axis=1), r, atol=2e-4
    )
    return plate.apply([*centre, 0])


def as_centre(take, offset):
    # The offset stays in the recorded body's axes through every rotation.
    adjusted = take.copy()
    measured = np.isfinite(take[:, 2:9]).all(axis=1)
    adjusted[measured, 6:9] += Rotation.from_quat(take[measured, 2:6]).apply(offset)
    return adjusted


def marker_phase():
    for label, start, times in cases():
        control = {name: result for name, *result in airborne(start, times)}
        p, v, r, w = start
        for degrees in [45, 90, 180]:
            turn = Rotation.from_euler("Z", degrees, degrees=True)
            trial = p, v, r * turn, turn.inv().apply(w)
            for name, *result in airborne(trial, times):
                if name == "FrisPy":
                    continue
                yield {
                    "throw": label,
                    "phase": degrees,
                    "engine": name,
                    **residual(control[name], result, Rotation.identity()),
                }


def forecasts(take):
    offset = disc_offset(take)
    for name, sign in [("reported", 0), ("ring", 1), ("opposite", -1)]:
        data = as_centre(take, sign * offset)
        for frame, degree, calibration in product(
            [165, 169], [2, 1], ["markers", "rest"]
        ):
            plate = plate_frame(take, calibration)
            reference = launch(take, frame, degree, plate)
            shifted = launch(data, frame, degree, plate)
            pos, velocity = shifted[:2]
            np.testing.assert_allclose(shifted[3], reference[3], atol=1e-8)
            for row in compare(data, frame, degree, calibration):
                if row["engine"] == "FrisPy":
                    continue
                yield {
                    "centre": name,
                    "shiftM": np.linalg.norm(pos - reference[0]),
                    "deltaMps": np.linalg.norm(velocity - reference[1]),
                    "vx": velocity[0],
                    "vy": velocity[1],
                    "vz": velocity[2],
                    **row,
                }
        print(name, flush=True)


if __name__ == "__main__":
    report("marker-phase", marker_phase())
    report("marker-origin", forecasts(capture()))
