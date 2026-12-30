"""Can one launch account for O2's crossing pass and forecast its finish?"""

import argparse
import json
from functools import partial
from itertools import product

import numpy as np

from cross_field import PASS, RIGS, ROOT, SHIFT, SIDES, TICK, evidence
from fit_throw import trial
from pass_refit import candidates
from sun_flight import save
from sun_orders import ultra


def fit_cross(settings, motor, method, end):
    view = evidence()
    if method not in {"rays", "depth", *SIDES}:
        raise ValueError("Unknown views of the pass")
    side = method if method in SIDES else None
    observations = view.lines(end, side)
    if side:
        # A single camera may start from an assumed shoulder height.
        # Neither the other camera nor the reception supplies the seed.
        times, c, d = observations
        sites = c + d * ((1.7 - c[:, 2]) / d[:, 2])[:, None]
    else:
        use = (view.paired >= 0) & (view.paired <= end)
        times = view.paired[use] * TICK
        sites = view.site[use]
    attempts = []
    for style, power in product(("forehand", "backhand", "push"), (0.16, 0.45)):
        candidate = trial(settings, motor, style, times, sites, power,
                          observations=observations, points=method == "depth")
        attempts.append(dict(style=style, seed=power, **candidate))
    airborne = [i for i, r in enumerate(attempts) if "shot" in r]
    best = min(airborne, key=lambda i: attempts[i]["worst"], default=None)
    return dict(clip=PASS["clip"], number=PASS["number"], method=method, through=end,
                attempts=attempts, choice=best)


def recover(settings, motor, model):
    for method in ["depth", "rays", *SIDES]:
        for early in (False, True):
            # The 60th left-camera interval ends at 1.001 seconds.
            end = int(1 / TICK) if early else int(evidence().tick.max())
            case = fit_cross(settings, motor, method, end)
            case.update(model=model, early=early)
            if case["choice"] is not None:
                best = case["attempts"][case["choice"]]
                case["flight"] = motor(best["style"], best["spin"], best["shot"],
                                       np.array([TICK]))["opening"]
            print(model, method, early, case["choice"],
                  [round(float(a.get("worst", np.inf)), 4) for a in case["attempts"]], flush=True)
            yield case


def play(view, motor, best):
    clock = np.unique(view.tick[view.tick >= 0])
    times = clock * TICK
    flight = motor(best["style"], best["spin"], best["shot"], times)
    ground = flight.get("ground")
    count = len(clock) if ground is None else int(np.sum(times < ground))
    path = np.asarray(flight["path"][:count])
    observed = view.distance(clock[:count], path) if count else []
    return clock, ground, observed, path


def assess(case, motors):
    if case["choice"] is None:
        return
    best = case["attempts"][case["choice"]]
    for model, motor in motors.items():
        for shift in range(SHIFT - 2, SHIFT + 3):
            clock, ground, original, path = play(evidence("field", shift), motor, best)
            for rig in RIGS if shift == SHIFT else ["field"]:
                view = evidence(rig, shift)
                rows = original
                if rig != "field" and len(path):
                    rows = view.distance(clock[:len(path)], path)
                for label in ("fit", "later"):
                    end = case["through"]
                    inside = label == "fit"
                    expected = int(np.sum((clock <= end) == inside))
                    if not expected:
                        continue
                    part = [r for r in rows if (r["tick"] <= end) == inside]
                    stopped = len(part) != expected
                    scores = {key: max((r[key] for r in part if key in r), default=None)
                              if not stopped else None for key in ("left", "right", "space")}
                    yield dict(method=case["method"], early=case["early"], fit=case["model"],
                               model=model, rig=rig, shift=shift, part=label, style=best["style"],
                               through=end, ground=ground if stopped else None, count=len(part),
                               expected=expected, **scores)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--fit", choices=["disc120", "TDisc"])
    parser.add_argument("--score-only", action="store_true")
    args = parser.parse_args()
    with candidates() as (settings, run):
        motors = dict(disc120=run("disc120"), disc240=partial(run("disc120"), half=True),
                      TDisc=partial(ultra, run("TDisc")))
        for source in [args.fit] if args.fit else ["disc120", "TDisc"]:
            path = ROOT / f"reports/cross-{source}-orders.json"
            if args.score_only:
                cases = json.loads(path.read_text(encoding="utf8"))
            else:
                cases = list(recover(settings, motors[source], source))
                path.write_text(json.dumps(cases, indent=2, allow_nan=False) + "\n",
                                encoding="utf8", newline="\n")
            save(f"cross-{source}-transfer", (r for case in cases for r in assess(case, motors)))
