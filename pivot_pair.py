"""How much room can D8 and O14 make for one another before O10 releases?"""

import json

import numpy as np
from numpy.linalg import norm
from scipy.interpolate import make_interp_spline
from scipy.optimize import minimize

from fit_cuts import command_parameters, cut_trials, fit_cutter, issue
from pivot_approach import LEAD
from registered_cuts import ROOT, comparison, player_clock


def pair_orders(run, player, opponent, lead=LEAD, space=0.655):
    clock, squad, teams, guess = player_clock(5, 2, lead)
    plan, _ = fit_cutter(run, guess, player, teams[player], 0.66)
    geometry = {}
    for hz in (120, 240):
        times, _, _ = comparison(clock, squad[:, player - 1], hz, len(guess) - 1)
        expected = make_interp_spline(clock, squad, k=1)(times)
        relative = expected[:, player - 1] - expected[:, opponent - 1]
        near = norm(relative, axis=1) < 1
        side = relative[near] / norm(relative[near], axis=1)[:, None]
        midpoint = (expected[near, player - 1] + expected[near, opponent - 1]) / 2
        ticks = np.arange((len(guess) - 1) * (hz // 10) + 1) / hz
        geometry[hz] = (times, ticks, expected[:, player - 1], side, midpoint, near)

    seed = command_parameters(plan)

    def objective(q):
        return q[-1] + 1e-6 * norm(q[:-1] - seed) ** 2

    def margins(q):
        trial = issue(plan, q[:-1])
        out = []
        # Reserve half the marking space on each side of the recorded
        # midpoint. The joint run checks clearance between actual limbs.
        for hz, (times, ticks, target, side, midpoint, near) in geometry.items():
            solved = run(dict(trial, dense=True, rate=hz))
            path = make_interp_spline(ticks, solved, k=1)(times)
            out.extend([
                q[-1] - norm(path - target, axis=1),
                np.sum((path[near] - midpoint) * side, axis=1) - space / 2,
            ])
        return 100 * np.concatenate(out)

    result = minimize(
        objective, np.r_[seed, 0.3], method="SLSQP",
        constraints=[{"type": "ineq", "fun": margins}],
        options={"maxiter": 55, "ftol": 2e-7},
    )
    order = issue(plan, result.x[:-1])
    return dict(
        order=order, space=space, lead=lead, status=str(result.message),
        trialPeak=result.x[-1], slackCm=float(min(margins(result.x))),
    )


if __name__ == "__main__":
    with cut_trials() as simulate:
        rows = [pair_orders(simulate, *pair) for pair in [(8, 14), (14, 8)]]
    (ROOT / "reports/pivot-pair.json").write_text(
        json.dumps(rows, indent=2, allow_nan=False) + "\n", encoding="utf8", newline="\n"
    )
