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
          spin_seed=0.8, bank_seed=0.0):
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

    clock = times
    if rays is not None:
        extra, origin, direction = rays
        clock = np.sort(np.r_[times, extra])
        positions, views = np.searchsorted(clock, times), np.searchsorted(clock, extra)
        if np.any(np.diff(clock) <= 0):
            raise ValueError("Repeated camera exposure")

    def offsets(p):
        shot = fly(style, p[-1], shot_at(p), clock)
        if shot.get("ground") is not None:
            return np.full((len(clock), 3), np.inf)
        path = np.array(shot["path"])
        if path.shape != (len(clock), 3) or not np.isfinite(path).all():
            raise ValueError("Missing disc exposure")
        if rays is None:
            return path - sites
        offset = path[views] - origin
        depth = np.maximum(0, np.sum(offset * direction, axis=1))
        return np.vstack((path[positions] - sites, offset - depth[:, None] * direction))

    def misses(p):
        return norm(offsets(p), axis=1)

    def room(q):
        gaps = misses(q[:-1])
        if not np.isfinite(gaps).all():
            raise LandingDuringFit("Landed while minimizing the peak miss")
        return q[-1] - gaps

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
    try:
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
    except LandingDuringFit:
        result = "grounded peak probe"
    miss = misses(best)
    return {
        "status": "airborne",
        "leastSquares": str(fit.message),
        "peak": result,
        "shot": shot_at(best).tolist(),
        "spin": best[-1],
        "atBound": bool(np.any(np.isclose(best, low) | np.isclose(best, high))),
        "worst": max(miss),
        "peak3D": max(miss[:len(times)]),
        "peakRay": max(miss[len(times):], default=None),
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
