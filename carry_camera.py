"""Compare O12's shoes and hips with the approach to a running backhand trial."""

import json
from functools import lru_cache
from itertools import product

import numpy as np
from numpy.linalg import norm
from scipy.interpolate import make_interp_spline
from scipy.spatial.distance import cdist

from arc_fit import RATE
from carry_orders import LAUNCH, PLAYER, SEQUENCE, STEPS
from fit_cuts import LIMIT, cut_trials
from pass_clock import CAMERAS
from reception_flight import RIGHT_VIEWS, turf
from sun_flight import save
from team_sightlines import hip_miss, read
from track_clock import ROOT, runners

OFFSET = next(c["offset"] for c in CAMERAS if c["clip"] == SEQUENCE[0])
LENSES = {"lines": "field", "feet": "fixed"}


@lru_cache
def reference():
    xy = runners(SEQUENCE[0])[:, PLAYER - 1, :2]
    return make_interp_spline(OFFSET + 3 * np.arange(len(xy)), xy, k=1)


def shoe_rows():
    offsets = np.array(list(product([0, -1, 1], [0, -1, 1])))
    for name in RIGHT_VIEWS:
        first = None
        for i, (start, end, side, u, v) in enumerate(STEPS["soles"], 1):
            sites = turf(RIGHT_VIEWS[name], offsets + [u, v])
            if first is None:
                first = sites
            d = cdist(first, sites) if i > 1 else np.zeros((1, 1))
            yield dict(view=name, step=i, side=side, start=start, end=end,
                       x=sites[0, 0], y=sites[0, 1],
                       local=max(norm(sites - sites[0], axis=1)),
                       tag=norm(sites[0] - reference()((start + end) / 2)),
                       travel=d[0, 0], low=d.min(), high=d.max())


@lru_cache
def hip_rays():
    poses = np.concatenate([read("carry"), read("release")])
    clip, number = SEQUENCE
    group = poses[(poses["clip"] == clip) & (poses["pass"] == number) &
                  (poses["id"] == PLAYER) & (poses["part"] == "Center of Hips")]
    group.sort(order=["video", "model", "offset"])
    needed = list(product(range(STEPS["approach"]["top"][0][0], STEPS["release"][-1] + 1),
                          ("body7", "soccer"), (-2, 0, 2)))
    group = group[group["video"] <= STEPS["release"][-1]]
    if list(zip(group["video"], group["model"], group["offset"], strict=True)) != needed:
        raise ValueError("Missing or duplicate hip observations at O12's approach")
    uv = np.c_[group["u"], group["v"]]
    if not np.isfinite(uv).all():
        raise ValueError("Missing O12 hip coordinates")
    return group["video"], uv


def hip_checks(xy, exposures):
    n, uv = hip_rays()
    choose = np.isin(n, exposures)
    if not np.array_equal(n[choose], np.repeat(exposures, 6)):
        raise ValueError("Missing O12 exposure")
    if np.shape(xy) != (len(exposures), 2):
        raise ValueError("Incomplete handler history")
    return {name: abs(hip_miss(uv[choose], np.repeat(xy, 6, axis=0), lens)).reshape(-1, 6)
            for name, lens in LENSES.items()}


def pose_rows():
    n = np.unique(hip_rays()[0])
    for name, err in hip_checks(reference()(n), n).items():
        for frame, e in zip(n, err, strict=True):
            yield dict(video=frame, view=name, minMiss=e.min(), maxMiss=e.max(),
                       body7=np.median(e[:3]), soccer=np.median(e[3:]))


def route_errors(video, hz, xy):
    """The roster runs at 10 Hz. Keep the off-grid roster times in the check."""
    ticks = np.arange(len(xy))
    t = ticks / hz
    end = t[-1]
    tag = np.arange(OFFSET, LAUNCH + 1, 3)
    tag = tag[(tag >= video) & (tag <= video + end * 30 + 1e-9)]
    times = (tag - video) / 30
    sim = make_interp_spline(t, xy, k=1)
    misses = norm(xy - reference()(video + t * 30), axis=1)
    values = dict(peakTicks=max(misses), opening=misses[0], end=misses[-1])
    errors = np.r_[t[misses > LIMIT]]
    if len(tag):
        delta = sim(times) - reference()(tag)
        offset = norm(delta, axis=1)
        values["peakTags"] = max(offset)
        errors = np.r_[errors, times[offset > LIMIT]]
        if len(tag) > 1:
            values["between"] = max(norm(np.diff(delta, axis=0), axis=1)) * 10
    if len(errors):
        values["breach"] = errors.min()
    if end >= 0.1:
        # An interval's difference is piecewise linear. Its maximum norm
        # lies on the union of both sets of knots and their shifted copies.
        clock = np.union1d(t, times)
        seeds = np.union1d(clock, clock - 0.1)
        start = seeds[(seeds >= 0) & (seeds <= end - 0.1)]
        shift = lambda s: sim(s) - reference()(video + s * 30)
        speed = norm(shift(start + 0.1) - shift(start), axis=1) * 10
        values.update(rolling=max(speed), first=speed[0])
    return values


def player_trial(trial, order):
    video, hz, call = (trial[k] for k in ("video", "hz", "call"))
    result = dict(video=video, hz=hz, call=call)
    if trial.get("interrupted"):
        return dict(result, reason="Interrupted stance", step=trial["interrupted"]["gap"])
    rows = trial["rows"]
    t = np.array([p["t"] for p in rows])
    release = round((LAUNCH - video) * hz * RATE)
    if (not len(t) or len(t) > release + 1 or not np.allclose(t, np.arange(len(t)) / hz)
            or (not trial["blocker"] and len(t) <= release)):
        raise ValueError("Missing O12 stride")
    xy = np.array([p["xy"] for p in rows])
    result.update(through=t[-1], vx=rows[0]["v"][0], vy=rows[0]["v"][1],
                  **route_errors(video, hz, xy))
    if not np.isfinite(xy).all():
        raise ValueError("Invalid O12 path")
    if call in ("hold", "swing"):
        free = order[video, hz]
        result["firstChange"] = next((r["t"] for i, r in enumerate(rows)
                                      if norm(xy[i] - free[i]) > 1e-8), None)
        result["freeGap"] = norm(xy[-1] - free[len(t) - 1])

    # Compare only the nearest physics tick to a filmed exposure. Keep the
    # clock residual in the report. No fitted time shift enters this check.
    n = np.arange(video, LAUNCH + 1)
    ticks = np.rint((n - video) * RATE * hz).astype(int)
    if ticks[-1] != release:
        raise ValueError("Misaligned launch")
    n, ticks = n[ticks < len(t)], ticks[ticks < len(t)]
    hip = np.array([rows[i]["hip"] for i in ticks])[:, [0, 2]]
    ray = np.column_stack(list(hip_checks(hip, n).values()))
    result.update(views=len(n), timeResidual=max(abs(t[ticks] - (n - video) * RATE)),
                  worstHip=max(ray.min(axis=1)), finalHip=ray[-1].min(),
                  finalHipHigh=ray[-1].max())

    def first(predicate):
        return next((row["t"] for row in rows if predicate(row)), None)

    lock = first(lambda p: p.get("lock") is not None)
    rise = first(lambda p: p.get("blocked") == "Review airborne pivot")
    drag = first(lambda p: p.get("blocked") == "Travel")
    animation = first(lambda p: p["support"]["pivot"])
    blocker = trial["blocker"]
    if blocker and abs(t[-1] - blocker["t"]) > 1e-8:
        raise ValueError("Motion continued after a disputed cut")
    end = rows[-1]
    warning = (blocker and blocker.get("kind", "Contact")) or end.get("blocked")
    if not warning and call != "hold" and trial["speed"] is None:
        warning = "Review animated pivot"
    change = end.get("carryFault", {})
    disputed = [v for v in (rise, drag, change.get("t"), t[-1] if blocker else None)
                if v is not None]
    result.update(gripReview=end.get("gripReview"), motor=lock, airborne=rise, drag=drag, animated=animation,
                  dispute=min(disputed) if disputed else None, reason=warning,
                  grip=trial["gap"], exitSpeed=trial["speed"], spin=trial["spin"],
                  velocityError=trial["velocityError"], change=change.get("t"),
                  jump=change.get("gap"), mount=trial.get("mount"),
                  mountError=trial.get("mountError"))
    if trial["speed"] is not None and (warning or disputed or call == "hold"):
        raise ValueError("Exit velocity based on an unavailable pivot")
    if end.get("lock"):
        result["pivotX"], result["pivotY"] = end["lock"]
        pin = end["support"]["foot"]
        if pin:
            result["pinShift"] = norm(np.array(pin)[[0, 2]] - end["lock"])
    return result


def compare(plays, trials, run):
    first, last = STEPS["arrival"]
    openings = range(first, last + 1)
    rates = (120, 240)
    calls = ("hold", "swing", "aim", "refit", *[f"brake{i}" for i in range(6)])
    expected = set(product(openings, rates, calls))
    if ([p["video"] for p in plays] != list(openings) or len(trials) != len(expected)
            or {(r["video"], r["hz"], r["call"]) for r in trials} != expected):
        raise ValueError("Missing catch clock, braking order or physics rate")
    free = {}
    for p, hz in product(plays, rates):
        n = p["video"]
        order, = [o for o in p["orders"] if o["id"] == PLAYER]
        trace = run(dict(order, rate=hz, verify=True))
        through = round((LAUNCH - n) * hz * RATE)
        xy = np.array(trace["path"][:through + 1])
        warning = trace.get("interrupted")
        if len(xy) != through + 1 or (warning and warning["t"] <= through / hz):
            raise ValueError("Invalid control run for O12")
        free[n, hz] = xy
        yield dict(video=n, hz=hz, call="free", through=through / hz,
                   **route_errors(n, hz, xy))
    for trial in trials:
        yield player_trial(trial, free)


if __name__ == "__main__":
    plays = json.loads((ROOT / "reports/carry-orders.json").read_text())
    trials = json.loads((ROOT / "artifacts/carry-runs.json").read_text())
    with cut_trials() as run:
        rows = list(compare(plays, trials, run))
    save("carry-soles", shoe_rows())
    save("carry-hips", pose_rows())
    save("carry", rows)
