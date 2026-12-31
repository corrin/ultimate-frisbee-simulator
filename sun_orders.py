"""Choose one throw, then test it against the UFA plate and shadow separately."""

import argparse
import json
from functools import partial
from itertools import product

import numpy as np
from numpy.linalg import norm
from scipy.interpolate import make_interp_spline

from arc_fit import EARLY_PAIRS, RATE, ROOT
from fit_throw import trial
from opening_sights import WINDOWS
from pass_clock import CAMERAS
from pass_refit import candidates
from return_flight import views
from sun_flight import measure, save
from track_clock import runners


def best_commands(settings, fly, view, method, finish, launch=None):
    launch = view.trial if launch is None else launch
    cut = (view.points >= launch) & (view.points <= finish)
    points = view.points[cut]
    if len(points) < 5:
        raise ValueError("Insufficient UFA pairs")
    times = (points - launch) * RATE
    exposures = view.lines(launch, launch, finish)
    if method == "image":
        # Preserve all observations at shutter times with only one sighting.
        extra = ~np.isin(exposures[0], times)
        exposures = tuple(a[extra] for a in exposures)
        if not np.any(extra):
            exposures = None
    elif method not in {"lines", "midpoint"}:
        raise ValueError("Unknown release evidence")
    centres = (view.image if method == "image" else view.midpoint)[cut]
    attempts = []
    for style, seed in product(("forehand", "backhand", "push"), (0.16, 0.45)):
        result = trial(settings, fly, style, times, centres, seed, observations=exposures,
                       points=method != "lines")
        attempts.append(dict(style=style, seed=seed, **result))
    best = min(attempts, key=lambda r: r.get("worst", np.inf))
    return attempts, attempts.index(best) if "shot" in best else None


HANDLER = {(5, 1): 6, (2, 4): 12, (5, 2): 10, (5, 4): 10}


def from_handler(sequence, n):
    clip, _ = sequence
    order = next(p for p in CAMERAS if p["clip"] == clip)
    handler = HANDLER[sequence]
    xy = runners(clip)[:, handler - 1, :2]
    return make_interp_spline(order["offset"] + 3 * np.arange(len(xy)), xy, k=1)(n)


def metrics(rows):
    return {k: max((r[k] for r in rows if k in r), default=None)
            for k in ("worst", "plate", "shade", "image", "midpoint")}


def order_trials(settings, motor, source):
    for sequence in WINDOWS:
        clip, number = sequence
        view = measure(sequence)
        for method, early in product(("image", "lines", "midpoint"), (False, True)):
            end = int(EARLY_PAIRS[sequence][-1] if early else view.video[-1])
            attempts, index = best_commands(settings, motor, view, method, end)
            case = dict(clip=clip, number=number, model=source, method=method,
                        early=early, through=end, launch=view.trial, attempts=attempts, choice=index)
            if index is not None:
                best = attempts[index]
                case["gap"] = norm(from_handler(sequence, view.trial) - best["shot"][:2])
                times = (view.video - view.trial) * RATE
                case["flight"] = motor(best["style"], best["spin"], best["shot"], times)["opening"]
            yield case


def validation(case, engines):
    if case["choice"] is None:
        return
    clip, number = seq = case["clip"], case["number"]
    command = case["attempts"][case["choice"]]
    baseline = measure(seq)
    frames = baseline.video[baseline.video >= case["launch"]]
    times = (frames - case["launch"]) * RATE
    for model, motor in engines.items():
        flight = motor(command["style"], command["spin"], command["shot"], times)
        ground = flight.get("ground")
        reached = len(frames) if ground is None else int(np.sum(times < ground))
        path = np.asarray(flight["path"][:reached])
        for lens, light in views(clip):
            view = measure(seq, lens, light)
            rows = view.compare(frames[:reached], path) if reached else []
            for part, early in [("fit", True), ("later", False)]:
                expected = int(np.sum((frames <= case["through"]) == early))
                if not expected:
                    continue
                test = [r for r in rows if (r["video"] <= case["through"]) == early]
                complete = len(test) == expected
                yield dict(clip=clip, number=number, method=case["method"], fit=case["model"],
                           early=case["early"], model=model, part=part, lens=lens, light=light,
                           style=command["style"], through=case["through"], gap=case["gap"],
                           ground=None if complete else ground, count=len(test), expected=expected,
                           **metrics(test if complete else []))


def ultra(fly, style, spin, shot, times):
    result = fly(style, spin, shot, times)
    if result["ground"] == np.inf:
        result["ground"] = None
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--fit", choices=["disc120", "TDisc"])
    parser.add_argument("--score-only", action="store_true", help="Replay the recorded release orders")
    args = parser.parse_args()
    with candidates() as (settings, run):
        motors = {"disc120": run("disc120"), "disc240": partial(run("disc120"), half=True),
                  "TDisc": partial(ultra, run("TDisc"))}
        for name in [args.fit] if args.fit else ["disc120", "TDisc"]:
            path = ROOT / f"reports/sun-{name}-orders.json"
            if args.score_only:
                records = json.loads(path.read_text(encoding="utf8"))
            else:
                records = []
                for case in order_trials(settings, motors[name], name):
                    print(case["clip"], case["number"], name, case["method"], case["early"],
                          case.get("gap"), flush=True)
                    records.append(case)
                path.write_text(json.dumps(records, allow_nan=False, indent=2) + "\n",
                                encoding="utf8", newline="\n")
            save(f"sun-{name}-transfer", (row for case in records for row in validation(case, motors)))
