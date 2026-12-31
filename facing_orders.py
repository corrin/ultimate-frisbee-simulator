"""Request turns from the UFA shirts and fit the chase without moving a body."""

import csv
import json
import os

if __name__ == "__main__":
    os.environ["OPENBLAS_NUM_THREADS"] = "1"

import numpy as np
from numpy.linalg import norm
from scipy.interpolate import make_interp_spline
from scipy.optimize import least_squares

from facing_review import records
from fit_cuts import LIMIT, command_parameters, cut_trials, issue
from registered_cuts import comparison, player_clock
from track_clock import ROOT


def face_order(actor, sightings, release=False, first=False):
    """Look across the cut at the field bearings suggested by the film."""
    rows = sorted(sightings, key=lambda r: int(r["tick"]))
    if not rows or any(r["source"] != "film" or r["supported"] != "True" or
                       int(r["id"]) != actor["id"] for r in rows):
        raise ValueError("Expected a supported view of the runner on film")
    t = np.array([int(r["tick"]) for r in rows]) / 120
    heading = np.unwrap([float(r["reference"]) for r in rows], period=360)
    dt = np.arange(len(actor["cuts"])) / actor["hz"]
    turns = np.interp(dt, t, heading) if not first else np.repeat(heading[0], len(dt))
    requests = np.round(np.c_[np.cos(np.deg2rad(turns)), np.sin(np.deg2rad(turns))], 10)
    return dict(actor, approachFace=requests[0].tolist(), faces=[
        None if release and when > t[-1] else direction.tolist()
        for when, direction in zip(dt, requests, strict=True)
    ])


def shape_cut(run, actor, track, space=0.645, *, within_track=False):
    """Fit directions for a mark and cutter who have to make room for each other."""
    clock, squad, _, guess = track
    player = actor["id"]
    cadence = actor["hz"]
    if cadence not in (10, 20) or (len(guess) - 1) * cadence != 10 * len(actor["cuts"]):
        raise ValueError("Unmatched cut and observation clocks")
    seed = command_parameters(actor)
    checks = {}
    for rate in (120, 240):
        tick, raw, _ = comparison(clock, squad[:, player - 1], rate, len(guess) - 1)
        # A camera-timed order can fall between the two 10 Hz lineups.
        slots = np.searchsorted(tick, np.arange(len(actor["cuts"])) / cadence)
        slots = slots[slots < len(tick)]
        time = tick[np.union1d(slots, raw)]
        expected = make_interp_spline(clock, squad, k=1)(time)
        nearby = expected[:, player - 1, None] - np.delete(expected, player - 1, axis=1)
        gap = norm(nearby, axis=2)
        if np.any(gap == 0):
            raise ValueError("Missing marking side")
        ind, rival = np.where(gap < space + 0.24)
        side = nearby[ind, rival] / gap[ind, rival, None]
        # Only the search shares the cost of a contradictory pair of marks.
        # Evaluation counts all of the error against each player.
        budget = np.maximum(0.095, (space - np.min(gap, axis=1)) / 2)
        desired = (space - gap[ind, rival]) / 2
        if within_track:
            # Request separation only up to the individual error budget.
            # Body intersections are judged on the resulting poses.
            budget = 0.095
            desired = np.minimum(desired, budget)
        checks[rate] = (time, np.searchsorted(time, clock[1:-1]), expected[:, player - 1],
                        ind, side, desired, budget)

    def residual(q):
        trial = issue(actor, q)
        terms = [0.03 * (q - seed)]
        for rate, (time, raw, target, ind, side, desired, budget) in checks.items():
            path = run(dict(trial, rate=rate, dense=True))
            t = np.arange(len(path)) / rate
            miss = make_interp_spline(t, path, k=1)(time) - target
            # Prefer rounded requests below Locomotion's 45 degree hard cut.
            # Check actual plants separately with the native runner.
            stride = rate // cadence
            travel = ((path[stride::stride] - path[stride - 1::stride]) * rate)[:-1]
            requested = np.array(trial["cuts"][1:])
            turn = (norm(travel, axis=1) * norm(requested, axis=1) * np.cos(np.deg2rad(42))
                    - np.sum(travel * requested, axis=1))
            terms.append(0.05 * np.maximum(0, turn))
            drift = np.diff(miss[raw], axis=0)
            room = np.sum(miss[ind] * side, axis=1) - desired
            terms.extend([miss.ravel(), drift.ravel(),
                          np.maximum(0, norm(drift, axis=1) - 0.047) * 15,
                          16 * np.maximum(0, norm(miss, axis=1) - budget),
                          20 * np.minimum(0, room)])
        return np.concatenate(terms)

    fit = least_squares(residual, seed, method="lm", max_nfev=60, diff_step=1e-5,
                        xtol=1e-6, ftol=1e-6)
    return issue(actor, fit.x), str(fit.message)


def rehearse_turns(plays, evidence, run):
    rows = []
    for play in plays:
        clip, number = play["clip"], play["number"]
        track = player_clock(clip, number)
        clock, squad = track[:2]
        for index, base in enumerate(play["orders"]):
            player = base["id"]
            sights = [r for r in evidence if r["source"] == "film" and r["supported"] == "True"
                      and (int(r["clip"]), int(r["number"]), int(r["id"])) == (clip, number, player)]
            if not any(abs(float(r["difference"])) > 90 for r in sights):
                continue
            checks = {rate: comparison(clock, squad[:, player - 1], rate, len(base["cuts"]))
                      for rate in (120, 240)}
            chase = clip == 2 and number == 4 and player in (7, 11)

            def test(name, actor, status=""):
                attempts = []
                for rate, (time, raw, check) in checks.items():
                    result = run(dict(actor, rate=rate, verify=True))
                    miss, pace = check(result["path"])
                    interrupted = result.get("interrupted")
                    attempts.append(dict(
                        clip=clip, number=number, id=player, hz=rate, choice=name, solver=status,
                        opening=miss[0], peak=max(miss), at=time[miss.argmax()],
                        observed=max(miss[raw]), velocity=max(pace),
                        fault=interrupted and interrupted["t"], selected=False,
                    ))
                rows.extend(attempts)
                return attempts

            def eligible(attempts):
                return all(r["fault"] is None and r["velocity"] <= 0.5 and
                           (chase or r["peak"] <= LIMIT) for r in attempts)

            test("track", base)
            test("first", face_order(base, sights, first=True))
            aim = face_order(base, sights, release=chase)
            chosen = test("turn", aim)
            if not eligible(chosen):
                direct = aim
                aim, status = shape_cut(run, direct, track)
                chosen = test("round", aim, status)
                if any(r["fault"] is not None for r in chosen):
                    # Near walking pace the requested cut can interrupt a planted foot.
                    # Reduce the change in orders until the stride holds at both rates.
                    for weight in range(9, 0, -1):
                        part = weight / 10
                        option = issue(direct, part * command_parameters(aim)
                                       + (1 - part) * command_parameters(direct))
                        attempt = test(f"round {part}", option)
                        if eligible(attempt):
                            aim, chosen = option, attempt
                            break
            if not eligible(chosen):
                raise ValueError(f"No supported turn for {clip} pass {number} player {player}")
            play["orders"][index] = aim
            for row in chosen:
                row["selected"] = True
                print(clip, number, player, row["choice"], row["hz"],
                      row["peak"], row["velocity"], flush=True)
    return rows


if __name__ == "__main__":
    trials = json.loads((ROOT / "examples/registered.json").read_text())
    with cut_trials() as native:
        cuts = rehearse_turns(trials, records("review"), native)
    with (ROOT / "reports/facing-cuts.csv").open("w", newline="") as out:
        writer = csv.DictWriter(out, fieldnames=list(cuts[0]), lineterminator="\n")
        writer.writeheader()
        writer.writerows(cuts)
    (ROOT / "examples/facing.json").write_text(
        json.dumps(trials, indent=2, allow_nan=False) + "\n", encoding="utf8", newline="\n"
    )
