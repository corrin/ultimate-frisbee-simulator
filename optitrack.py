"""Predict a short UTAFrisbee throw from the observed early rigid-body state."""

import csv
import json
import subprocess
import sys
from itertools import product

import numpy as np
from scipy.optimize import root
from scipy.signal import savgol_filter
from scipy.spatial.transform import Rotation, RotationSpline

from flight import ROOT, Disc

TAKE = ROOT / "upstream/UTAFrisbee/Assets/FrisbeeAssets/HyvaHeitto.csv"
CHECK = np.r_[171:191, 199:203]
UP = [0, 1, 0]
PLATE = [0, 0, 1]
# OptiTrack and DiscPhysics are Y-up. Both Python engines use Z-up.
LAB = Rotation.from_euler("x", 90, degrees=True)


def capture(path=TAKE):
    with path.open() as f:
        reader = csv.reader(f)
        meta = next(reader)
        headers = [next(reader) for _ in range(6)]
    fields = dict(zip(meta[::2], meta[1::2], strict=True))
    if (
        float(fields["Export Frame Rate"]) != 100
        or fields["Rotation Type"] != "Quaternion"
        or headers[-1][10:22] != ["X", "Y", "Z", ""] * 3
        or headers[-1][:9] != ["Frame", "Time", "X", "Y", "Z", "W", "X", "Y", "Z"]
        or headers[-2][2:9] != ["Rotation"] * 4 + ["Position"] * 3
    ):
        raise ValueError("Expected the 100 Hz Motive rigid body export")
    data = np.genfromtxt(path, delimiter=",", skip_header=7, usecols=range(22))
    if (
        data.shape != (431, 22)
        or not np.array_equal(data[:, 0], np.arange(431))
        or not np.allclose(data[:, 1], data[:, 0] / 100, rtol=0, atol=1e-8)
    ):
        raise ValueError("Unexpected HyvaHeitto clock")
    sample = data[np.r_[159:170, CHECK]]
    markers = sample[:, 10:22].reshape(-1, 3, 4)[:, :, :3]
    if not np.allclose(markers.mean(axis=1), sample[:, 6:9], atol=2e-6, rtol=0):
        raise ValueError("Rigid-body origin is not the three-marker centroid")
    return data


def plate_frame(data, calibration):
    # The Motive body's Y axis is tilted relative to the disc face.
    if calibration == "markers":
        row = data[159]
        markers = row[10:22].reshape(3, 4)[:, :3]
        normal = np.linalg.svd(markers - markers.mean(axis=0))[2][-1]
        if normal[1] < 0:
            normal = -normal
        local = Rotation.from_quat(row[2:6]).inv().apply(normal)
    elif calibration == "rest":
        local = Rotation.from_quat(data[317:331, 2:6]).mean().inv().apply(UP)
    else:
        raise ValueError("Unknown plate calibration")
    return Rotation.align_vectors(local, PLATE)[0]


def launch(data, frame, degree, plate):
    window = data[frame - 6 : frame + 1, :10]
    if len(window) != 7 or not np.isfinite(window).all():
        raise ValueError("Incomplete launch window")
    rotations = Rotation.from_quat(window[:, 2:6]) * plate
    omega = RotationSpline(window[:, 1], rotations)(window[-1, 1], 1)
    velocity = savgol_filter(
        window[:, 6:9], 7, degree, deriv=1, delta=0.01, axis=0, mode="interp"
    )[-1]
    return window[-1, 6:9], velocity, rotations[-1], omega


def frispy_state(position, velocity, attitude, omega):
    (x, y, z), (vx, vy, vz) = LAB.apply([position, velocity])
    body = LAB * attitude
    phi, theta, gamma = body.as_euler("XYZ")
    disc = Disc(x=x, y=y, z=z, vx=vx, vy=vy, vz=vz, phi=phi, theta=theta, gamma=gamma)
    eom = disc.eom_class(
        model=disc.model,
        area=disc.area,
        I_xx=disc.I_xx,
        I_zz=disc.I_zz,
        mass=disc.mass,
        air_density=disc.air_density,
        g=disc.g,
    )

    # FrisPy takes Euler derivatives. Invert its own lab-rate conversion.
    def mismatch(rates):
        q = eom.geometric_quantities(phi, theta, np.array([vx, vy, vz]), rates)
        return q["w_lab"] - body.apply(omega)

    rates = root(mismatch, np.zeros(3))
    if not np.allclose(mismatch(rates.x), 0, atol=1e-8):
        raise ValueError("Inconsistent FrisPy rotation rate")
    disc.dphi, disc.dtheta, disc.dgamma = rates.x
    return disc


def predict(state, times, tdisc=True):
    position, velocity, attitude, omega = state
    request = {
        "position": position.tolist(),
        "velocity": velocity.tolist(),
        "orient": attitude.as_quat().tolist(),
        "omega": omega.tolist(),
        "times": times.tolist(),
    }
    if times[0] < 0 or not np.all(np.diff(times) > 0):
        raise ValueError("Flight clock must increase")
    runs = json.loads(
        subprocess.check_output(
            ["node", "play/measured-flight.js"],
            cwd=ROOT,
            input=json.dumps(request),
            text=True,
        )
    )
    for run in runs:
        if run["ground"] is not None:
            raise ValueError("Premature landing in DiscPhysics")
        a = np.array(run["samples"])
        yield "disc" + str(round(1 / run["dt"])), a[:, :3], Rotation.from_quat(a[:, 3:])
    for vacuum in [False, True]:
        disc = frispy_state(*state)
        if vacuum:
            disc.air_density = 0
        _, sol = disc.compute_trajectory(
            flight_time=times[-1], t_eval=times, rtol=1e-9, atol=1e-11
        )
        if not sol.success or (sol.y[2] <= 0).any():
            raise ValueError("Incomplete FrisPy flight")
        yield (
            "gravity" if vacuum else "FrisPy",
            LAB.inv().apply(sol.y[:3].T),
            LAB.inv() * Rotation.from_euler("XYZ", sol.y[6:9].T),
        )
    if tdisc:
        initial = [
            *LAB.apply(position),
            *LAB.apply(velocity),
            *(LAB * attitude).as_quat(),
            *omega,
        ]
        samples = json.loads(
            subprocess.check_output(
                [sys.executable, "tdisc_flight.py"],
                cwd=ROOT,
                input=json.dumps([initial, times.tolist()]),
                text=True,
            )
        )
        if any(at is not None for at, _ in samples):
            raise ValueError("Premature landing in TDisc")
        a = np.array([s for _, s in samples])
        yield (
            "TDisc",
            LAB.inv().apply(a[:, :3]),
            LAB.inv() * Rotation.from_quat(a[:, 3:]),
        )


def compare(data, frame, degree, calibration, tdisc=True):
    plate = plate_frame(data, calibration)
    state = launch(data, frame, degree, plate)
    if frame >= CHECK[0]:
        raise ValueError("Launch overlaps scoring window")
    if not np.isfinite(data[CHECK, :10]).all():
        raise ValueError("Missing observed pose")
    observed = data[CHECK, 6:9]
    normals = (Rotation.from_quat(data[CHECK, 2:6]) * plate).apply(PLATE)
    times = data[CHECK, 1] - data[frame, 1]
    # Include launch to verify the coordinate and handedness conventions.
    for engine, positions, poses in predict(state, np.r_[0, times], tdisc):
        np.testing.assert_allclose(positions[0], state[0], atol=1e-9)
        np.testing.assert_allclose(
            poses[0].apply(PLATE), state[2].apply(PLATE), atol=1e-9
        )
        residual = positions[1:] - observed
        angle = np.degrees(
            np.arccos(np.clip(np.sum(poses[1:].apply(PLATE) * normals, axis=1), -1, 1))
        )
        errors = np.linalg.norm(residual, axis=1)
        yield {
            "start": frame,
            "degree": degree,
            "plate": calibration,
            "engine": engine,
            "speed": np.linalg.norm(state[1]),
            "spin": state[3][2],
            "wobble": np.linalg.norm(state[3][:2]),
            "rms": np.sqrt(np.mean(errors**2)),
            "worst": errors.max(),
            "worstFrame": CHECK[errors.argmax()],
            "normalRMS": np.sqrt(np.mean(angle**2)),
            "normalWorst": angle.max(),
            "lastX": residual[-1, 0],
            "lastHeight": residual[-1, 1],
            "lastZ": residual[-1, 2],
            "earlyRMS": np.sqrt(np.mean(errors[:20] ** 2)),
            "lateRMS": np.sqrt(np.mean(errors[20:] ** 2)),
        }


if __name__ == "__main__":
    take = capture()
    rows = []
    for config in product([165, 169], [2, 1], ["markers", "rest"]):
        rows.extend(compare(take, *config))
    with (ROOT / "reports/optitrack.csv").open("w", newline="") as out:
        writer = csv.DictWriter(out, fieldnames=rows[0].keys(), lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)
