"""Compare free-flight models with the camera windows in Hummel Fig. 3-6."""

import csv
import json
import subprocess
import sys

import numpy as np
from scipy.spatial.transform import Rotation

from flight import Disc, ROOT

# Table 3-3 and the MATLAB listing round the fitted state differently.
# Coordinates are forward, right, down. Rates are Euler derivatives in rad/s.
LAUNCHES = {
    "table": (
        -0.90,
        -0.63,
        -0.91,
        13.42,
        -0.41,
        0.001,
        -0.07,
        0.21,
        5.03,
        -14.94,
        -1.48,
        54.25,
    ),
    "appendix": (
        -0.903,
        -0.633,
        -0.913,
        13.4,
        -0.411,
        0.00112,
        -0.0711,
        0.211,
        5.03,
        -14.9,
        -1.48,
        54.3,
    ),
}
# Approximate readings from the position plot. The middle of the flight was unobserved.
OBSERVED = {0.15: (1.1, -0.7, -0.9), 1.4: (14.4, -1.3, -0.5)}


def release(launch):
    x, y, z, vx, vy, vz, roll, pitch, phase, dr, dp, ds = launch
    disc = Disc(
        x=x,
        y=-y,
        z=-z,
        vx=vx,
        vy=-vy,
        vz=-vz,
        phi=roll,
        theta=-pitch,
        gamma=-phase,
        dphi=dr,
        dtheta=-dp,
        dgamma=-ds,
    )

    def landing(t, state):
        return state[2]

    landing.terminal = True
    times = list(OBSERVED)
    _, sol = disc.compute_trajectory(
        flight_time=max(times), t_eval=times, events=landing, rtol=1e-9, atol=1e-11
    )
    if not sol.success:
        raise ValueError(sol.message)

    # FrisPy returns the disc frame without axial phase. Spin about the normal
    # is included in w_prime. Both models treat the disc as axisymmetric.
    g = disc.eom.geometric_quantities(
        disc.phi,
        disc.theta,
        np.array([disc.vx, disc.vy, disc.vz]),
        np.array([disc.dphi, disc.dtheta, disc.dgamma]),
    )
    lab_to_motor = Rotation.from_euler("x", -90, degrees=True)
    body_to_lab = Rotation.from_matrix(g["rotation_matrix"]).inv()
    request = dict(
        position=[x, -z, y],
        velocity=[vx, -vz, vy],
        orient=(lab_to_motor * body_to_lab).as_quat().tolist(),
        omega=g["w_prime"].tolist(),
        times=times,
    )
    return disc, request, body_to_lab, sol


def compare_launch(launch, include_tdisc=False):
    disc, request, body_to_lab, sol = release(launch)
    times = list(OBSERVED)
    runs = json.loads(
        subprocess.check_output(
            ["node", "play/measured-flight.js"],
            input=json.dumps(request),
            text=True,
            cwd=ROOT,
        )
    )
    for run in runs:
        for t, p in zip(times, run["samples"], strict=True):
            yield (
                "disc",
                run["dt"],
                t,
                run["ground"],
                None if p is None else (p[0], p[2], -p[1]),
            )
    for i, t in enumerate(times):
        if i >= len(sol.t):
            yield "FrisPy", None, t, sol.t_events[0][0], None
        else:
            yield "FrisPy", None, t, None, sol.y[:3, i] * [1, -1, -1]

    if include_tdisc:
        # Both distributions import as frispy and require separate interpreters.
        state = [
            disc.x,
            disc.y,
            disc.z,
            disc.vx,
            disc.vy,
            disc.vz,
            *body_to_lab.as_quat(),
            *request["omega"],
        ]
        samples = json.loads(
            subprocess.check_output(
                [sys.executable, "tdisc_flight.py"],
                input=json.dumps([state, times]),
                text=True,
                cwd=ROOT,
            )
        )
        for t, (ground, p) in zip(times, samples, strict=True):
            yield (
                "TDisc",
                None,
                t,
                ground,
                None if p is None else np.array(p[:3]) * [1, -1, -1],
            )


if __name__ == "__main__":
    results = {
        name: list(compare_launch(launch, True)) for name, launch in LAUNCHES.items()
    }
    with (ROOT / "reports/f2302.csv").open("w", newline="") as out:
        rows = csv.writer(out, lineterminator="\n")
        rows.writerow(
            ["launch", "engine", "dt", "time", "ground", "x", "y", "z", "error"]
        )
        for name, runs in results.items():
            for engine, dt, t, ground, p in runs:
                error = (
                    None if p is None else np.linalg.norm(np.subtract(p, OBSERVED[t]))
                )
                rows.writerow(
                    [
                        name,
                        engine,
                        dt,
                        t,
                        ground,
                        *(p if p is not None else [None] * 3),
                        error,
                    ]
                )
