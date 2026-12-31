"""Choose a single set of directions across O10's pivot and the return to O6."""

import json
import os

if __name__ == "__main__":
    os.environ["OPENBLAS_NUM_THREADS"] = "1"

import numpy as np
from numpy.linalg import norm
from scipy.interpolate import make_interp_spline
from scipy.optimize import minimize

from arc_fit import RATE
from fit_cuts import LIMIT, cut_trials, fit_cutter
from pass_clock import CAMERAS
from registered_cuts import comparison, player_clock, registered_cut
from track_clock import ROOT

LEAD = 5
THROWER = 10
RATES = (120, 240)


def return_check(clock, xy, hz, length):
    times, raw, measured = comparison(clock, xy, hz, length)
    # Both the line-ups and the motor ticks repeat on a 100 ms shift.
    # The two endpoints of each interval can land on either grid.
    end = times[times >= 0.1]
    stations = np.r_[end - 0.1, end]
    target = make_interp_spline(clock, xy, k=1)(stations)
    ticks = np.arange(length * (hz // 10) + 1) / hz

    def compare(path):
        error, speed = measured(path)
        delta = make_interp_spline(ticks, path, k=1)(stations) - target
        rolling = norm(delta[len(end):] - delta[:len(end)], axis=1) * 10
        return error, speed, rolling

    return compare, times, raw, end


def handler(run, clock, squad, guess):
    def holding(order):
        return run(dict(order, hold=LEAD))

    base, status = fit_cutter(holding, guess, THROWER, 0, 0.66)
    film = next(c for c in CAMERAS if c["clip"] == 5)["passes"][1]["release"]
    # The earliest release visible in the footage gives the longest time
    # to accelerate after the pivot. Also score the nominal release.
    first = np.ceil((LEAD / 10 + (film[0] - film[1]) * RATE) * 120) / 120
    checks = {hz: return_check(clock, squad[:, THROWER - 1], hz, len(base["cuts"]))
              for hz in RATES}
    attempts = []

    def assess(plan, name, solver, at=None, chosen=False):
        trials = []
        for hz, (compare, times, raw, end) in checks.items():
            request = dict(plan, rate=hz, verify=True)
            if at is not None:
                request["releaseAt"] = at
            response = holding(request)
            gap, pace, rolling = compare(response["path"])
            trials.append(dict(hz=hz, opening=gap[0], worst=max(gap), at=times[gap.argmax()],
                               observed=max(gap[raw]), velocity=max(pace), interval=int(pace.argmax()),
                               rolling=max(rolling), until=end[rolling.argmax()],
                               interrupted=response.get("interrupted"),
                               gripReview=response.get("gripReview")))
        attempts.append(dict(id=THROWER, choice=name, status=solver, chosen=chosen,
                             release=at if at is not None else LEAD / 10, trials=trials))
        return response["runSpeed"]

    # Restrict the requested pace to the motor's standing carry. Keep the
    # same run-in and verify the animated grip independently of the request.
    ceiling = assess(base, "lineups", status) - 1e-5
    moves = np.array(base["cuts"])
    stance = moves[:LEAD]
    seed = np.r_[base["start"][:2], np.arctan2(*stance.T[::-1]),
                 np.minimum(norm(stance, axis=1), ceiling), moves[LEAD:].ravel()]

    def orders(q):
        angles = q[2:2 + LEAD]
        pace = q[2 + LEAD:2 + 2 * LEAD]
        cuts = np.c_[np.cos(angles), np.sin(angles)] * pace[:, None]
        return dict(base, start=q[:2].tolist() + base["start"][2:],
                    cuts=np.vstack((cuts, q[2 + 2 * LEAD:].reshape(-1, 2))).tolist())

    def route(q):
        request = dict(orders(q), releaseAt=first, dense=True)
        for hz, (compare, *_) in checks.items():
            yield compare(holding(dict(request, rate=hz)))

    def solve(start, cap=None):
        def margins(w):
            terms = []
            for gap, pace, rolling in route(w[:-1]):
                if cap is None:
                    terms.extend([100 * (LIMIT - gap), 10 * (w[-1] - rolling)])
                else:
                    terms.extend([100 * (w[-1] - gap), 10 * (cap - rolling), 10 * (0.50 - pace)])
            return np.concatenate(terms)

        bounds = [(None, None)] * (len(seed) + 1)
        bounds[2 + LEAD:2 + 2 * LEAD] = [(0, ceiling)] * LEAD
        bounds[-1] = (0, None)
        result = minimize(
            lambda w: w[-1] + 1e-6 * norm(w[:-1] - seed) ** 2, start,
            method="SLSQP", bounds=bounds, constraints={"type": "ineq", "fun": margins},
            options={"maxiter": 80, "ftol": 1e-8},
        )
        if not result.success or min(margins(result.x)) < -1e-6:
            raise ValueError(f"Unresolved return approach: {result.message}")
        return result.x[:-1], str(result.message)

    def worst(q):
        return max(max(rolling) for _, _, rolling in route(q))

    speed, message = solve(np.r_[seed, worst(seed)])
    assess(orders(speed), "rolling", message, first)
    site, message = solve(np.r_[speed, LIMIT], worst(speed) + 1e-6)
    plan = orders(site)
    assess(plan, "pivot", message, first, True)
    assess(plan, "middle exposure", message)
    if any(r["interrupted"] for a in attempts[-2:] for r in a["trials"]):
        raise ValueError("Disputed transition while holding")
    return plan, attempts


def pivot_approach():
    clock, squad, teams, guess = player_clock(5, 2, LEAD)
    orders, details = [], []
    with cut_trials() as native:
        for i in range(1, 15):
            if i == THROWER:
                order, trials = handler(native, clock, squad, guess)
            else:
                order, trials = registered_cut(native, clock, squad, teams, guess, i)
            orders.append(order)
            details.extend(trials)
            print(i, next(t["choice"] for t in trials if t["chosen"]), flush=True)
    return dict(clip=5, number=2, frame=63, lead=LEAD, holder=THROWER,
                lineupLag=clock[1], orders=orders), details


if __name__ == "__main__":
    play, evidence = pivot_approach()
    for path, doc in (
        ("examples/pivot-approach.json", play),
        ("reports/pivot-approach.json", evidence),
    ):
        (ROOT / path).write_text(
            json.dumps(doc, indent=2, allow_nan=False) + "\n", encoding="utf8", newline="\n"
        )
