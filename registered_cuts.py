"""Fit the UFA cuts from camera release, keeping the player clock independent."""

import json
import os

if __name__ == "__main__":
    # The choice of approach for O9 depends on floating point reduction order.
    os.environ["OPENBLAS_NUM_THREADS"] = "1"

import numpy as np
from numpy.linalg import norm
from scipy.interpolate import make_interp_spline
from scipy.optimize import minimize

from arc_fit import RATE
from fit_cuts import LIMIT, command_parameters, cut_candidates, cut_trials, issue, pass_track
from pass_clock import CAMERAS
from track_clock import ROOT, runners


def player_clock(clip, number, lead=0, *, launch=None):
    first, xy, teams = pass_track(clip, number)
    camera = next(c for c in CAMERAS if c["clip"] == clip)
    end = first + len(xy)
    if launch is None:
        launch = camera["passes"][number - 1]["release"][1]
    else:
        first = int(np.ceil((launch - camera["offset"]) / 3))
        if not 0 < first < end - 1:
            raise ValueError("Incomplete roster for this throw time")
    lag = (camera["offset"] + 3 * first - launch) * RATE
    if not 0 <= lag < 0.1:
        raise ValueError("Release outside the UFA line-up interval")
    # The last order can extend beyond the holder tag. Use adjacent
    # observations to form a starting guess, never to extend the score.
    if not isinstance(lead, int) or not 0 <= lead < first:
        raise ValueError("Missing UFA lead-in")
    squad = runners(clip)[first - lead - 1:end + 1, :, :2]
    clock = np.arange(-1, end - first + lead + 1) / 10 + lag
    guess = make_interp_spline(clock, squad, k=1)(np.arange(len(clock) - 2 + int(lag > 0)) / 10)
    return clock, squad, teams, guess


def comparison(clock, recorded, rate, length):
    """Compare both sets of knots, including track samples between physics ticks."""
    t = np.arange(length * (rate // 10) + 1) / rate
    measured = clock[1:-1]
    times = np.union1d(t[t <= measured[-1]], measured)
    raw = np.searchsorted(times, measured)
    target = make_interp_spline(clock, recorded, k=1)(times)

    def compare(path):
        err = make_interp_spline(t, path, k=1)(times) - target
        speed = norm(np.diff(err[raw], axis=0), axis=1) * 10
        return norm(err, axis=1), speed

    return times, raw, compare


def refine(run, plan, checks, velocity):
    seed = command_parameters(plan)

    def margins(q):
        command = issue(plan, q[:-1])
        terms = []
        for rate, (_, _, compare) in checks.items():
            error, speed = compare(run(dict(command, rate=rate, dense=True)))
            if velocity:
                terms.extend([100 * (LIMIT - error), 10 * (q[-1] - speed)])
            else:
                terms.append(100 * (q[-1] - error))
        return np.concatenate(terms)

    def objective(q):
        return q[-1] + 1e-6 * norm(q[:-1] - seed) ** 2

    start = -min(margins(np.r_[seed, 0])) / (10 if velocity else 100)
    result = minimize(
        objective,
        np.r_[seed, start],
        method="SLSQP",
        constraints=[{"type": "ineq", "fun": margins}],
        options={"maxiter": 90, "ftol": 2e-7},
    )
    return issue(plan, result.x[:-1]), str(result.message)


def registered_cut(run, clock, squad, teams, guess, player, approach=None):
    plan, initial = cut_candidates(run, guess, player, teams[player], 0.66)
    if approach is not None:
        plan["runInTicks"] = approach
    checks = {
        rate: comparison(clock, squad[:, player - 1], rate, len(guess) - 1)
        for rate in (120, 240)
    }
    trials = []

    def attempt(name, orders, solver):
        results = []
        for rate, (times, raw, compare) in checks.items():
            result = run(dict(orders, verify=True, rate=rate))
            error, speed = compare(result["path"])
            results.append({
                "hz": rate, "opening": error[0], "worst": max(error),
                "at": times[error.argmax()], "observed": max(error[raw]),
                "velocity": max(speed), "interval": int(speed.argmax()),
                "interrupted": result.get("interrupted"),
            })
        failure = any(r["interrupted"] for r in results)
        miss = max(r["worst"] for r in results)
        pace = max(r["velocity"] for r in results)
        score = (failure, max(0, miss - LIMIT), max(0, pace - 0.5), miss)
        trials.append((
            score, orders, dict(id=player, choice=name, status=solver, trials=results)
        ))
        return miss, pace

    error, speed = attempt("lineups", plan, next(t["status"] for t in initial if t["chosen"]))
    # The joint room constraint between a cutter and a nearby mark has
    # priority over the individual peak for each of the two runners.
    during = np.concatenate((guess[:1], squad[1:-1]))
    gap = norm(during[:, player - 1, None] - np.delete(during, player - 1, 1), axis=2)
    if gap.min() >= 0.66 and (error > LIMIT or speed > 0.5):
        if error > LIMIT:
            attempt("position", *refine(run, plan, checks, False))
        attempt("velocity", *refine(run, min(trials, key=lambda t: t[0])[1], checks, True))
    best = min(trials, key=lambda t: t[0])
    if best[0][0]:
        raise ValueError(f"All registered cuts for {player} contain a disputed step")
    return best[1], [dict(row, chosen=row is best[2]) for _, _, row in trials]


def launch_orders(plays):
    fits = json.loads((ROOT / "reports/whole-play-fits.json").read_text())
    for plan, fit in zip(plays, fits, strict=True):
        if any(plan[k] != fit[k] for k in ["clip", "number", "frame"]):
            raise ValueError("Wrong throw for this cut sequence")
        choice = fit["attempts"][fit["choice"]]
        x, y, height, heading, power, angle, bank, nose = choice["shot"]
        if plan.pop("flight")["position"] != [x, height, y]:
            raise ValueError("The selected throw starts at a different site")
        plan["launch"] = dict(
            position=[x, height, y],
            order=dict(type=choice["style"], hand="R", heading=heading, power=power,
                       angle=angle, bank=bank, nose=nose, spin=choice["spin"]),
        )
    return plays


def registered_plays():
    plays = json.loads((ROOT / "examples/cued.json").read_text())
    details = []
    for plan in plays:
        clip, number = plan["clip"], plan["number"]
        clock, squad, teams, guess = player_clock(clip, number)
        plan["lineupLag"] = lag = clock[1]
        if lag == 0:
            continue
        trial = []
        with cut_trials() as run:
            for i, old in enumerate(plan["orders"]):
                order, attempts = registered_cut(
                    run, clock, squad, teams, guess, old["id"], old.get("runInTicks")
                )
                plan["orders"][i] = order
                trial.extend(attempts)
                chosen = next(a for a in attempts if a["chosen"])
                print(clip, number, old["id"], chosen["choice"],
                      max(t["worst"] for t in chosen["trials"]), flush=True)
        details.append(dict(clip=clip, number=number, lag=lag, cuts=trial))
    return launch_orders(plays), details


if __name__ == "__main__":
    plays, details = registered_plays()
    for name, data in [
        ("examples/registered.json", plays), ("reports/registered-cuts.json", details)
    ]:
        (ROOT / name).write_text(
            json.dumps(data, indent=2, allow_nan=False) + "\n", encoding="utf8", newline="\n"
        )
