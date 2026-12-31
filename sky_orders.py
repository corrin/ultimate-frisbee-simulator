"""Script O9's high cut from the crown and shadow, then inspect the native leap."""

import csv
import json
import os

if __name__ == "__main__":
    os.environ["OPENBLAS_NUM_THREADS"] = "1"

import numpy as np
from numpy.linalg import norm
from scipy.interpolate import make_interp_spline
from scipy.linalg import lstsq
from scipy.optimize import least_squares

from fit_cuts import cut_trials
from sky_camera import RATE, RELEASE, ROOT, SIGHTS
from sun_flight import save

REQUESTS = (None, 0.95, 1, 1.05, 1.10, 1.15)
LAST = 432


def read_heads():
    with (ROOT / "reports/sky-camera.csv").open() as f:
        rows = [row for row in csv.DictReader(f) if (row["part"], row["lens"], row["sun"]) ==
                ("head", "fixed", "both")]
    if [int(r["video"]) for r in rows] != [r[0] for r in SIGHTS["head"]]:
        raise ValueError("Missing crown on O9's approach")
    time = np.array([float(row["t"]) for row in rows])
    path = np.array([[float(row[k]) for k in ("x", "y")] for row in rows])
    return time, path


def command(order, jump_at, hz, **details):
    attempt = dict(order, rate=hz, **details)
    if jump_at is not None:
        attempt["jumpAt"] = jump_at
    return attempt


def estimate(run, base, jump_at, time, path):
    # Test the projection beneath the head as a proxy for O9's cut.
    # The first five head readings precede the pass. Leave the hip,
    # shoe, wrist and late head sightings out of the movement request.
    early = time < 0
    if sum(early) != 5 or time[early][-1] >= 0:
        raise ValueError("Missing O9 run-in")
    origin, velocity = lstsq(np.c_[np.ones(5), time[early]], path[early])[0]
    training = (time >= 0) & (time <= (LAST - RELEASE) * RATE)
    seed = dict(base, start=[*origin, *velocity])
    count = len(base["cuts"])
    through = (LAST - RELEASE) * RATE
    active = min(round(jump_at * base["hz"]) + 1 if jump_at is not None else count,
                 int(np.ceil(through * base["hz"])))
    cuts = np.tile(velocity, (count, 1))
    # Let the coach call for a change in pace or direction every 100 ms.
    # After takeoff no later call contributes to the fitted jump.
    q0 = cuts[:active:2].copy()

    def make(q):
        choices = cuts.copy()
        choices[:active] = np.repeat(q.reshape(-1, 2), 2, axis=0)[:active]
        choices[active:] = choices[active - 1]
        return dict(seed, cuts=choices.tolist())

    def errors(q):
        target = make(q)
        calls = q.reshape(-1, 2)
        terms = [0.005 * (calls - q0).ravel(), 0.012 * np.diff(calls, axis=0).ravel()]
        for hz in (120, 240):
            xy = run(command(target, jump_at, hz, dense=True))
            predicted = make_interp_spline(np.arange(len(xy)) / hz, xy, k=1)(time[training])
            terms.append((predicted - path[training]).ravel())
        return np.concatenate(terms)

    fit = least_squares(errors, q0.ravel(), method="lm", max_nfev=80)
    return make(fit.x), str(fit.message)


def recovery(run, name, order, jump_at, hz, time, path):
    # A lone receiver with no disc can complete the gather and landing.
    # Keep these steps outside the shared play and every possession test.
    after = order["cuts"] + [[0, 0]] * order["hz"]
    result = run(command(dict(order, cuts=after), jump_at, hz, verify=True))
    xy = np.asarray(result["path"])
    issue = result.get("interrupted")
    score = time >= 0
    sample = make_interp_spline(np.arange(len(xy)) / hz, xy, k=1)
    error = norm(sample(time[score]) - path[score], axis=1)
    early = time[score] <= (LAST - RELEASE) * RATE
    attempt = dict(route=name, jumpAt=jump_at, hz=hz,
                   training=None if issue else max(error[early]),
                   late=None if issue else max(error[~early]), stop=issue,
                   status="running" if jump_at is None else "jump")
    if issue:
        attempt.update(status="interrupted")
        return attempt
    if jump_at is not None:
        samples = np.array(result["leaps"])
        moving = np.flatnonzero(samples[:, 0])
        if not len(moving):
            attempt.update(status="rejected")
            return attempt
        if np.any(np.diff(moving) != 1) or moving[-1] == len(xy) - 1:
            raise ValueError("O9 jump incomplete")
        begin, end = int(moving[0]), int(moving[-1]) + 1
        speed = samples[moving, 2:]
        attempt.update(takeoff=begin / hz, apex=samples[:, 1].argmax() / hz,
                       lift=max(samples[:, 1]), land=end / hz, travel=norm(xy[end] - xy[begin]),
                       airborneChange=max(norm(speed - speed[0], axis=1)),
                       before=norm(samples[round(jump_at * hz), 2:]), launch=norm(speed[0]))
    return attempt


def study():
    opening, = json.loads((ROOT / "examples/opening.json").read_text())
    base, = [p for p in opening["orders"] if p["id"] == 9]
    time, path = read_heads()
    decisions, comparisons = [], []
    with cut_trials() as run:
        for hold in REQUESTS:
            order, solver = estimate(run, base, hold, time, path)
            decisions.append(dict(jumpAt=hold, order=order, solver=solver))
            for label, directions in (("track", base), ("crown", order)):
                for rate in (120, 240):
                    row = recovery(run, label, directions, hold, rate, time, path)
                    comparisons.append(row)
            print(hold, solver, comparisons[-1], flush=True)
    save("sky-recovery", comparisons)
    (ROOT / "reports/sky-cuts.json").write_text(
        json.dumps(decisions, indent=2, allow_nan=False) + "\n", encoding="utf8", newline="\n"
    )


if __name__ == "__main__":
    study()
