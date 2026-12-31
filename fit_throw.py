"""Choose a single launch for the measured portion of a recorded Ultimate throw."""

import json
from functools import partial
from itertools import product

import numpy as np
from numpy.linalg import norm
from scipy.optimize import least_squares, minimize

from airborne_slices import pass_timing
from arc_fit import shots
from pass_sightlines import sightlines
from plate_contact import LandingDuringFit, airborne_probes
from track_clock import ROOT


def flight_evidence(check):
    _, window = pass_timing((check["clip"], check["pass"]))
    release = window["release"][1]
    times = np.array([p["t"] for p in check["pairs"]]) - release / 10
    sites = np.array([[p["x"], p["y"], p["height"]] for p in check["pairs"]])
    if (
        len(times) < 5
        or not np.isfinite(times).all()
        or not np.all(np.diff(times) > 0)
        or times[0] < 0
        or times[-1] > (window["tag"] - release) / 10
        or not np.isfinite(sites).all()
    ):
        raise ValueError("Incomplete release or camera measurements")
    return release, times, sites


def trial(settings, fly, style, times, sites, power, rays=None, *, release_site=None,
          spin_seed=0.8, bank_seed=0.0, observations=None, points=True):
    # All measurements inform the throw. The disc engine receives one launch.
    initial = (sites[4] - sites[0]) / (times[4] - times[0])
    start = sites[0] - initial * times[0]
    heading = np.arctan2(initial[1], initial[0])
    low = np.r_[[0, 0, 0], settings["low"], 0]
    high = np.r_[[109.73, 48.77, np.inf], settings["high"], 1]
    for end in [low, high]:
        end[3] += heading
    guess = np.r_[start, heading, power, 0.15, bank_seed, 0, spin_seed]
    if release_site is not None:
        if np.shape(release_site) != (3,) or not np.isfinite(release_site).all():
            raise ValueError("Missing measured release")
        guess, low, high = guess[3:], low[3:], high[3:]

    def shot_at(p):
        return p[:-1] if release_site is None else np.r_[release_site, p[:-1]]

    if not points and observations is None:
        raise ValueError("Missing plate and shadow lines")
    clock = times
    if rays is not None:
        if observations is not None:
            raise ValueError("Use a single set of disc sightlines")
        if np.any(np.diff(np.sort(np.r_[times, rays[0]])) <= 0):
            raise ValueError("Repeated camera exposure")
        observations = rays
    paired = len(times) if points else 0
    count = paired
    if observations is not None:
        # The illuminated plate and its ground shadow have separate lines
        # of sight but the game reaches their exposure only once.
        moment, source, bearing = observations
        if (not len(moment) or np.shape(moment) != (len(moment),) or
                not np.isfinite(moment).all() or np.min(moment) < 0 or
                np.shape(source) not in {(3,), (len(moment), 3)} or not np.isfinite(source).all() or
                np.shape(bearing) != (len(moment), 3) or not np.allclose(norm(bearing, axis=1), 1)):
            raise ValueError("Invalid disc or shadow sightline")
        clock = np.union1d(clock, moment)
        measured = np.searchsorted(clock, moment)
        count += len(moment)
    positions = np.searchsorted(clock, times)

    def offsets(p):
        shot = fly(style, p[-1], shot_at(p), clock)
        if shot.get("ground") is not None:
            return np.full((count, 3), np.inf)
        path = np.array(shot["path"])
        if path.shape != (len(clock), 3) or not np.isfinite(path).all():
            raise ValueError("Missing disc exposure")
        if observations is None:
            return path - sites
        offset = path[measured] - source
        depth = np.maximum(0, np.sum(offset * bearing, axis=1))
        delta = offset - depth[:, None] * bearing
        return np.vstack((path[positions] - sites, delta)) if points else delta

    def misses(p):
        return norm(offsets(p), axis=1)

    def room(q):
        # Ground before the final sighting makes this step infeasible.
        # SLSQP can shorten the step while retaining the last airborne order.
        return q[-1] - misses(q[:-1])

    if np.any(guess < low) or np.any(guess > high) or not np.isfinite(offsets(guess)).all():
        return {"status": "invalid launch seed"}
    try:
        fit = least_squares(
            lambda p: offsets(p).ravel(),
            guess,
            bounds=(low, high),
            max_nfev=120,
            workers=airborne_probes,
        )
    except LandingDuringFit:
        return {"status": "ground during fit"}
    best = fit.x
    peak = minimize(
        lambda q: q[-1],
        np.r_[best, max(misses(best))],
        method="SLSQP",
        bounds=list(zip([*low, 0], [*high, np.inf], strict=True)),
        constraints=[{"type": "ineq", "fun": room}],
        options={"maxiter": 60, "ftol": 1e-7},
    )
    # An iteration limit can still yield a runnable candidate. Rank only
    # the actual resimulated path, never the optimizer's proposed bound.
    if max(misses(peak.x[:-1])) < max(misses(best)):
        best = peak.x[:-1]
    result = str(peak.message)
    miss = misses(best)
    return {
        "status": "airborne",
        "leastSquares": str(fit.message),
        "peak": result,
        "shot": shot_at(best).tolist(),
        "spin": best[-1],
        "atBound": bool(np.any(np.isclose(best, low) | np.isclose(best, high))),
        "worst": max(miss),
        "peak3D": max(miss[:paired], default=None),
        "peakRay": max(miss[paired:], default=None),
        "rms": np.sqrt(np.mean(miss**2)),
    }


def search_orders(settings, fly, times, sites, rays=None, *, release_site=None, hands="RL"):
    # Keep the two neutral starts as controls. The low-spin starts
    # approach steeply banked throws from both turning directions.
    for style, hand in product(("forehand", "backhand", "push"), hands):
        for power, spin, bank in ((0.16, 0.8, 0), (0.45, 0.8, 0), (0.45, 0, -0.5), (0.45, 0, 0.5)):
            result = trial(settings, partial(fly, hand=hand), style, times, sites, power, rays,
                           release_site=release_site, spin_seed=spin, bank_seed=bank)
            yield dict(style=style, hand=hand, seed=power, spinSeed=spin, bankSeed=bank, **result)


def fit_throw(settings, fly, check):
    release, times, sites = flight_evidence(check)
    rays = sightlines(check)
    controls, attempts = [[
        dict(style=style, seed=power, **trial(settings, fly, style, times, sites, power, sight))
        for style in ("forehand", "backhand", "push")
        for power in (0.16, 0.45)
    ] for sight in (None, rays)]
    best = min(attempts, key=lambda a: a.get("worst", np.inf))
    if "shot" not in best:
        raise ValueError(f"No airborne launch for {check['clip']}/{check['pass']}")
    state = fly(best["style"], best["spin"], best["shot"], [0])
    return dict(
        clip=check["clip"], number=check["pass"], frame=release,
        flight=state["opening"], choice=attempts.index(best), attempts=attempts, controls=controls
    )


def launches():
    checks = json.loads((ROOT / "examples/airborne-checks.json").read_text())
    with shots() as (settings, fly):
        return [fit_throw(settings, fly, check) for check in checks]
