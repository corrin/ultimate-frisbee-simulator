"""Fit the O6 turn and D7's brake opposite O11 on the high pass."""

import json
import os

if __name__ == "__main__":
    os.environ["OPENBLAS_NUM_THREADS"] = "1"

import numpy as np
from numpy.linalg import norm
from scipy.interpolate import make_interp_spline
from scipy.optimize import least_squares

from chase_orders import chase_reference
from fit_cuts import command_parameters, cut_trials, issue
from registered_cuts import comparison
from track_clock import ROOT


def pace_cut(run, order, track):
    """Use the same 20 Hz cut requests on both motor clocks."""
    clock, squad, _, guess = track
    player = order["id"]
    if player not in (6, 7) or order["hz"] != 20:
        raise ValueError("Expected O6 or D7 on the O12 throw")
    seed = command_parameters(order)
    recorded = squad[:, player - 1]
    chord = make_interp_spline(clock, recorded, k=1)
    runs = {}
    for rate in (120, 240):
        path = run(dict(order, rate=rate, dense=True))
        t = np.arange(len(path)) / rate
        _, _, compare = comparison(clock, recorded, rate, len(guess) - 1)
        runs[rate] = path, t, chord(t), compare

    def windows(path, t, target, rate):
        delta = (path - target)[t <= clock[-2]]
        stride = rate // 10
        return 10 * norm(delta[stride:] - delta[:-stride], axis=1)

    # D7 closes on O11 around 0.175 s. Keep that part of the approach
    # close to the screened run while asking for enough braking to turn.
    def residual(q, all_windows):
        requests = issue(order, q)
        limit = 0.47 if player == 7 else 0.465
        terms = [0.002 * (q - seed)]
        for rate, (base, t, target, compare) in runs.items():
            path = run(dict(requests, rate=rate, dense=True))
            error, pace = compare(path)
            near = (t > 0.118) & (t < 0.21) if all_windows else t < 0.205
            if all_windows:
                sliding = windows(path, t, target, rate)
                terms.append(0.32 * np.maximum(sliding - limit, 0))
            weight = (0.26 if player == 7 else 0.06) if all_windows else 0.4
            terms.extend([
                (path[near] - base[near]).ravel() * weight,
                (path - base).ravel() * (0.02 if all_windows else 0.06),
                4 * np.maximum(error - (0.097 if all_windows else 0.098), 0),
                np.maximum(pace - limit, 0) * (0.48 if all_windows else 0.45),
            ])
        return np.concatenate(terms)

    stages = []
    q = seed
    for sliding in ([False, True] if player == 7 else [True]):
        fit = least_squares(residual, q, args=(sliding,), method="trf", diff_step=3e-5,
                            max_nfev=74 if sliding else 50, ftol=1e-7, xtol=1e-8)
        q = fit.x
        stages.append(dict(sliding=sliding, evaluations=fit.nfev, status=str(fit.message)))

    candidate = issue(order, q)
    scores = []
    for rate, (_, t, target, compare) in runs.items():
        result = run(dict(candidate, rate=rate, verify=True))
        path = np.asarray(result["path"])
        error, pace = compare(path)
        drift = windows(path, t, target, rate)
        scores.append(dict(hz=rate, peak=max(error), measured=max(pace), first=drift[0],
                           rolling=max(drift), interrupted=result.get("interrupted")))
        if result.get("interrupted") or not (max(error) <= 0.10 and max(*pace, *drift) <= 0.5):
            raise ValueError(f"Rejected approach for player {player} at {rate} Hz")
    return dict(id=player, stages=stages, order=candidate, scores=scores)


if __name__ == "__main__":
    plan, = json.loads((ROOT / "examples/coverage.json").read_text())
    track, _ = chase_reference(plan["releaseVideo"])
    with cut_trials() as run:
        trials = [pace_cut(run, order, track) for order in plan["orders"] if order["id"] in (6, 7)]
    for trial in trials:
        print(trial["id"], trial["scores"])
    (ROOT / "reports/pace-cuts.json").write_text(
        json.dumps(trials, indent=2, allow_nan=False) + "\n", encoding="utf8", newline="\n"
    )
