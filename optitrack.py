"""Predict a short UTAFrisbee throw from the observed early rigid-body state."""

import csv
import json
import subprocess
import sys
from contextlib import contextmanager
from itertools import product

import numpy as np
from scipy.optimize import root
from scipy.signal import savgol_filter
from scipy.spatial.transform import Rotation, RotationSpline

from flight import ROOT, Disc
from plate_contact import clearance, frispy_grass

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


def airborne(state, times, tdisc=True):
    """Return each engine's uninterrupted air segment and first ground time."""
    position, velocity, attitude, omega = state
    request = {
        "position": position.tolist(),
        "velocity": velocity.tolist(),
        "orient": attitude.as_quat().tolist(),
        "omega": omega.tolist(),
        "times": times.tolist(),
    }
    if len(times) < 2 or times[0] != 0 or not np.all(np.diff(times) > 0):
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
        a = np.array([s for s in run["samples"] if s is not None]).reshape(-1, 7)
        yield (
            "disc" + str(round(1 / run["dt"])),
            a[:, :3],
            Rotation.from_quat(a[:, 3:]),
            run["ground"],
        )

    for vacuum in [False, True]:
        yield "gravity" if vacuum else "FrisPy", *frispy_air(state, times, vacuum)
    if tdisc:
        yield "TDisc", *ultrastar_air(state, times)


def frispy_air(state, times, vacuum=False):
    if clearance(state[0][1], LAB * state[2]) <= 0:
        return np.empty((0, 3)), Rotation.from_quat(np.empty((0, 4))), 0.0
    if len(times) == 1 and times[0] == 0:
        return np.array([state[0]]), Rotation.from_quat([state[2].as_quat()]), None
    disc = frispy_state(*state)
    if vacuum:
        disc.air_density = 0
    # FrisPy reads every solver channel even when the first camera exposure
    # follows touchdown. Include the launch to keep that call well defined.
    include_launch = int(times[0] > 0)
    _, sol = disc.compute_trajectory(
        flight_time=times[-1],
        t_eval=np.r_[0, times] if include_launch else times,
        rtol=1e-9,
        atol=1e-11,
        events=frispy_grass,
    )
    ground = sol.t_events[0][0] if len(sol.t_events[0]) else None
    end = np.searchsorted(sol.t, ground) if ground is not None else len(sol.t)
    samples = sol.y[:, include_launch:end]
    if not sol.success or (samples[2] <= 0).any():
        raise ValueError("Incomplete FrisPy flight")
    return (
        LAB.inv().apply(samples[:3].T),
        LAB.inv() * Rotation.from_euler("XYZ", samples[6:9].T),
        ground,
    )


@contextmanager
def ultrastar_passes():
    # The two aerodynamic packages both import as frispy.
    with subprocess.Popen(
        [sys.executable, "tdisc_flight.py", "--passes"],
        cwd=ROOT,
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        text=True,
    ) as worker:
        try:
            yield worker
        finally:
            worker.stdin.close()
    if worker.returncode:
        raise RuntimeError("UltraStar prediction failed")


def ultrastar_air(state, times, worker=None, *, markers=False):
    position, velocity, attitude, omega = state
    initial = [
        *LAB.apply(position),
        *LAB.apply(velocity),
        *(LAB * attitude).as_quat(),
        *omega.tolist(),
    ]
    request = json.dumps([initial, times.tolist(), markers], allow_nan=False)
    if worker is None:
        samples = json.loads(
            subprocess.check_output(
                [sys.executable, "tdisc_flight.py"],
                cwd=ROOT,
                input=request,
                text=True,
            )
        )
    else:
        print(request, file=worker.stdin, flush=True)
        samples = json.loads(worker.stdout.readline())
    a = np.array([s for _, s in samples if s is not None]).reshape(-1, 7)
    return (
        LAB.inv().apply(a[:, :3]),
        LAB.inv() * Rotation.from_quat(a[:, 3:]),
        samples[-1][0],
    )


def predict(state, times, tdisc=True):
    for name, locations, poses, ground in airborne(state, times, tdisc):
        if ground is not None or len(locations) != len(times):
            raise ValueError(f"Premature landing in {name}")
        yield name, locations, poses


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
