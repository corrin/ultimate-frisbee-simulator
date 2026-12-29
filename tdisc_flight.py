"""Replay an observed release in TDisc's UltraStar model."""

import json
import sys
from pathlib import Path

from scipy.integrate import solve_ivp

sys.path.insert(0, str(Path(__file__).resolve().parent / "upstream/tdisc"))
from frispy.disc import Disc
from frispy.discs import Discs


def landing(t, state):
    return state[2]


if __name__ == "__main__":
    state, times = json.load(sys.stdin)
    disc = Disc(model=Discs.ultrastar)
    disc.initial_conditions.update(
        zip(disc.ordered_coordinate_names, state, strict=True)
    )
    landing.terminal = True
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
    json.dump(
        [
            (None, sol.y[[0, 1, 2, 6, 7, 8, 9], i].tolist())
            if i < len(sol.t)
            else (sol.t_events[0][0], None)
            for i in range(len(times))
        ],
        sys.stdout,
    )
