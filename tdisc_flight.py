"""Replay an observed release in TDisc's UltraStar model."""

import json
import sys
from pathlib import Path

import numpy as np
from scipy.integrate import solve_ivp
from scipy.spatial.transform import Rotation

from plate_contact import clearance, disc_volume

SOURCE = Path(__file__).resolve().parent / "upstream/tdisc"
sys.path.insert(0, str(SOURCE))
import frispy

if Path(frispy.__file__).resolve() != (SOURCE / "frispy/__init__.py").resolve():
    raise ImportError("The UltraStar comparison requires upstream/tdisc")
from frispy.disc import Disc
from frispy.discs import Discs
from frispy.environment import Environment


def landing(t, state):
    if state[2] > disc_volume()[1]:
        return state[2]
    return clearance(state[2], Rotation.from_quat(state[6:10]))


landing.terminal = True


def flat_crossing(speed, height, spin, plane, vacuum):
    disc = Disc(
        model=Discs.ultrastar,
        initial_conditions={"vx": speed, "z": height, "dgamma": spin},
        environment=Environment(air_density=0, g=9.81) if vacuum else Environment(),
    )
    velocity = np.array([speed, 0.0, 0.0])
    forces = disc.eom.compute_forces(
        Rotation.identity(), velocity, np.array([0.0, 0.0, spin])
    )
    if not vacuum and forces["F_drag"] @ velocity >= 0:
        raise ValueError("Drag fails the still-air check")

    def arrival(t, state):
        return state[0] - plane

    arrival.terminal = True
    sol = solve_ivp(
        disc.eom.compute_derivatives,
        (0, 5),
        disc.initial_conditions_as_ordered_list,
        events=(arrival, landing),
        rtol=1e-9,
        atol=1e-11,
    )
    if not sol.success or not any(map(len, sol.t_events)):
        raise ValueError("No resolved crossing or landing")
    if not len(sol.t_events[0]):
        return None
    return sol.t_events[0][0], sol.y_events[0][0][2]


def trajectory(state, times, markers=False):
    if landing(0, state) <= 0:
        return [(0.0, None) for _ in times]
    disc = Disc(model=Discs.ultrastar)
    disc.initial_conditions.update(
        zip(disc.ordered_coordinate_names, state, strict=True)
    )
    # SciPy has no sampled columns on a zero-duration flight. The
    # release is the initial plate pose in TDisc coordinates.
    if len(times) == 1 and times[0] == 0:
        return [(None, [*state[:3], *state[6:10]])]
    if markers:
        # TDisc's rot includes spin phase. The solver's bare quaternions
        # only specify the moving disc plane. Use every 100 Hz exposure.
        if times[0] != 0 or not np.allclose(np.diff(times), 0.01, rtol=0, atol=1e-9):
            raise ValueError("Expected the full UTA clock")
        motion = disc.compute_trajectory(max(times), t_eval=times, rtol=1e-9, atol=1e-11)
        if len(motion.times) != len(times) or min(motion.z) <= disc_volume()[1]:
            raise ValueError("Incomplete or low UTA flight")
        return [(None, [*p, *r.as_quat()]) for p, r in zip(motion.pos, motion.rot, strict=True)]
    sol = solve_ivp(
        disc.eom.compute_derivatives,
        (0, max(times)),
        disc.initial_conditions_as_ordered_list,
        events=landing,
        t_eval=times,
        rtol=1e-9,
        atol=1e-11,
    )
    if not sol.success:
        raise ValueError(sol.message)
    ground = sol.t_events[0][0] if len(sol.t_events[0]) else None
    return [
        (None, sol.y[[0, 1, 2, 6, 7, 8, 9], i].tolist())
        if ground is None or time < ground
        else (ground, None)
        for i, time in enumerate(times)
    ]


if __name__ == "__main__":
    if sys.argv[1:] == ["--flat"]:
        json.dump(flat_crossing(*json.load(sys.stdin)), sys.stdout, allow_nan=False)
    elif sys.argv[1:] == ["--passes"]:
        for line in sys.stdin:
            print(
                json.dumps(trajectory(*json.loads(line)), allow_nan=False), flush=True
            )
    else:
        json.dump(trajectory(*json.load(sys.stdin)), sys.stdout, allow_nan=False)
