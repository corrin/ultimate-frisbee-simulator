"""Fit current direction and pace requests to an entire recorded Ultimate pass."""

import csv
import json
import subprocess
from contextlib import contextmanager

import numpy as np
from numpy.linalg import norm
from scipy.interpolate import CubicSpline, make_interp_spline
from scipy.optimize import least_squares, minimize
from scipy.signal import savgol_filter

from airborne_slices import pass_timing
from fit_throw import launches
from track_clock import ROOT, runners

LIMIT = 0.10  # metres per runner and for the 3-D disc centre


def pass_track(clip, number):
    _, window = pass_timing((clip, number))
    first = window["release"][1]
    tag = window["tag"]
    track = runners(clip)[first : tag + 1, :, :2]
    with (ROOT / "data" / f"2_{clip}.csv").open() as f:
        players = {
            int(row["id"]): int(row["class"] == "defense")
            for row in csv.DictReader(f)
            if row["class"] != "disc" and int(row["frame"]) == first
        }
    if len(players) != 14 or sum(players.values()) != 7 or len(track) != tag - first + 1:
        raise ValueError("Incomplete seven-a-side pass")
    return first, track, players


@contextmanager
def cut_trials():
    with subprocess.Popen(
        ["node", "play/fit-cut.js"],
        cwd=ROOT,
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        text=True,
    ) as native:

        def run(plan):
            print(json.dumps(plan, allow_nan=False), file=native.stdin, flush=True)
            result = json.loads(native.stdout.readline())
            return result if plan.get("verify") or plan.get("moving") else np.asarray(result)

        try:
            yield run
        finally:
            native.stdin.close()
    if native.returncode:
        raise RuntimeError("Cut rehearsal failed")


def fit_cutter(run, xy, player, team, space, hz=10, effort=32):
    """Optimize instructions alone. Every candidate gets a fresh native approach."""
    if hz not in (10, 20):
        raise ValueError("Unsupported rehearsal rate")
    time = np.arange(len(xy)) / 10
    issue = np.arange((len(xy) - 1) * (hz // 10) + 1) / hz
    reference = make_interp_spline(time, xy, k=1)(issue)
    target = reference[:, player - 1]
    request = CubicSpline(time, savgol_filter(xy[:, player - 1], 5, 2, axis=0), axis=0)
    seed = np.r_[target[0], request(issue, 1).ravel()]
    # Split responsibility for making room between a cutter and the nearby
    # mark. This cost only influences their orders. World contact stays active.
    relative = target[:, None] - np.delete(reference, player - 1, axis=1)
    gap = norm(relative, axis=-1)
    if np.any(gap == 0):
        raise ValueError("Coincident track points have no known marking side")
    near = gap < space + 2 * LIMIT
    line = relative[near] / gap[near, None]
    row = np.where(near)[0]

    def commands(q):
        return dict(
            id=player,
            team=team,
            hz=hz,
            start=q[:4].tolist(),
            cuts=q[4:].reshape(-1, 2).tolist(),
        )

    def residual(q, peak):
        miss = run(commands(q)) - target
        room = np.sum(miss[row] * line, axis=1) + (gap[near] - space) / 2
        return np.concatenate((
            miss.ravel(),
            0.003 * (q - seed),
            10 * np.minimum(0, room),
            peak * np.sum(miss**2, axis=1) / LIMIT,
        ))

    solution = least_squares(residual, seed, args=(0,), method="lm", max_nfev=effort)
    focus = least_squares(residual, solution.x, args=(2,), method="lm", max_nfev=effort)
    return commands(focus.x), [str(solution.message), str(focus.message)]


def command_parameters(plan):
    return np.r_[plan["start"], np.ravel(plan["cuts"])]


def issue(plan, q):
    return dict(plan, start=q[:4].tolist(), cuts=q[4:].reshape(-1, 2).tolist())


def check_cut(run, plan, target):
    # Between two 10 Hz positions this measures agreement with the chord.
    # Only the endpoints are observations of the runner.
    reference = make_interp_spline(np.arange(len(target)), target, k=1)
    trials = []
    for rate in (120, 240):
        attempt = run(dict(plan, verify=True, rate=rate))
        path = np.asarray(attempt["path"])
        if len(path) != (len(target) - 1) * (rate // 10) + 1:
            raise ValueError("Missing cut samples")
        error = norm(path - reference(np.arange(len(path)) * 10 / rate), axis=1)
        trials.append({
            "rate": rate,
            "opening": error[0],
            "worst": max(error),
            "time": int(error.argmax()) / rate,
            "observed": max(error[::rate // 10]),
            "interrupted": attempt.get("interrupted"),
        })
    return trials


def peak_cut(run, plan, target):
    """Ask for the smallest worst miss attainable with the same orders at both clocks."""
    seed = command_parameters(plan)

    def objective(a):
        return a[-1] + 1e-6 * norm(a[:-1] - seed) ** 2

    def margin(a):
        orders = issue(plan, a[:-1])
        errors = [norm(run(dict(orders, rate=k)) - target, axis=1) for k in (120, 240)]
        return 100 * (a[-1] - np.concatenate(errors))

    starting = -min(margin(np.r_[seed, 0])) / 100
    result = minimize(
        objective,
        np.r_[seed, starting],
        method="SLSQP",
        constraints=[{"type": "ineq", "fun": margin}],
        options={"maxiter": 90, "ftol": 2e-7},
    )
    return issue(plan, result.x[:-1]), str(result.message)


def rounding_cut(run, plan, target, pace):
    """Try moving through a reversal when stopping interrupts a plant."""
    seed = command_parameters(plan)

    def residual(q):
        orders = issue(plan, q)
        terms = []
        for rate in (120, 240):
            result = run(dict(orders, rate=rate, moving=pace))
            miss = result["path"] - target
            terms.extend([
                miss.ravel(),
                5 * np.array(result["stalls"]),
                np.sum(miss**2, axis=1) / LIMIT,
            ])
        return np.concatenate([*terms, 0.01 * (q - seed)])

    fit = least_squares(residual, seed, method="lm", max_nfev=40)
    return issue(plan, fit.x), str(fit.message)


def cut_candidates(run, xy, player, team, space):
    target = xy[:, player - 1]
    initial, solver = fit_cutter(run, xy, player, team, space)
    trials = []

    def attempt(name, plan, status):
        checked = check_cut(run, plan, target)
        failed = any(r["interrupted"] is not None for r in checked)
        worst = max(r["worst"] for r in checked)
        trials.append((
            (failed, worst),
            plan,
            dict(id=player, choice=name, trials=checked, status=status),
        ))
        return failed, worst

    interrupted, miss = attempt("direction", initial, solver)
    if interrupted:
        for pace in (1, 1.5):
            attempt(f"keep moving {pace}", *rounding_cut(run, initial, target, pace))
    # An independent peak fit does not reserve space for an opponent.
    neighbouring = np.delete(xy, player - 1, axis=1)
    close = np.min(norm(target[:, None] - neighbouring, axis=2)) < space
    if miss > LIMIT and not close:
        attempt("minimax", *peak_cut(run, initial, target))
    best = min(trials, key=lambda t: t[0])
    if best[0][0]:
        raise ValueError(f"All cuts for player {player} contain a disputed step")
    return best[1], [dict(row, chosen=row is best[2]) for _, _, row in trials]


def fit_roster(clip, number, space=0.66):
    first, xy, teams = pass_track(clip, number)
    orders, record = [], []
    with cut_trials() as run:
        for i in range(1, 15):
            plan, attempts = cut_candidates(run, xy, i, teams[i], space)
            orders.append(plan)
            record.extend(attempts)
    return dict(clip=clip, number=number, frame=first, orders=orders), record


def whole_play():
    plays, details = [], []
    for throw in launches():
        clip, number = throw["clip"], throw["number"]
        case, trials = fit_roster(clip, number)
        if case["frame"] != throw["frame"]:
            raise ValueError("Release and opening disagree")
        plays.append(dict(case, flight=throw.pop("flight")))
        details.append(dict(throw, cuts=trials))
        print(clip, number, "individual trials", len(trials), flush=True)
    return plays, details


if __name__ == "__main__":
    plays, details = whole_play()
    for path, data in [
        ("examples/whole-play.json", plays),
        ("reports/whole-play-fits.json", details),
    ]:
        (ROOT / path).write_text(
            json.dumps(data, indent=2, allow_nan=False) + "\n", encoding="utf8", newline="\n"
        )
