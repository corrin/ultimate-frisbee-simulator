"""Rehearse O12 to O9 with the alternative camera estimate for the three crossing players."""

import csv
import json
import os

if __name__ == "__main__":
    os.environ["OPENBLAS_NUM_THREADS"] = "1"

import numpy as np
from scipy.interpolate import make_interp_spline

from chase_camera import PLAY, excursion, journeys
from facing_orders import shape_cut
from fit_cuts import cut_trials, pass_track
from registered_cuts import comparison, player_clock, refine, registered_cut
from facing_review import wrap
from track_clock import ROOT, runners


def chase_reference(launch=None):
    first, published, _ = pass_track(2, 4)
    clock, measured, teams, initial = player_clock(2, 4, launch=launch)
    stop = first + len(published) + 1
    samples = np.arange(stop - len(measured), stop)
    squad = measured.copy()
    rows = []
    for player, bracket in journeys():
        if player == PLAY["control"]:
            continue
        k = player - 1
        shift = excursion(runners(2)[:, k, :2], bracket)
        squad[:, k] += shift[samples]
        for i, frame in enumerate(samples[:-1]):
            rows.append(dict(frame=frame, id=player, originalX=measured[i, k, 0],
                             originalY=measured[i, k, 1], x=squad[i, k, 0], y=squad[i, k, 1]))
    guess = make_interp_spline(clock, squad, k=1)(np.arange(len(initial)) / 10)
    return (clock, squad, teams, guess), rows


def repeat_order(actor):
    if actor["hz"] != 10:
        raise ValueError("Expected a UFA order every tenth of a second")
    result = dict(actor, hz=20, cuts=np.repeat(actor["cuts"], 2, axis=0).tolist())
    if actor.get("faces"):
        result["faces"] = [r for r in actor["faces"] for _ in range(2)]
    return result


def turn_on_the_cut(run, track, actor, candidate):
    """O6 turns towards the mark and continues the run after his change of direction."""
    if actor["id"] != 6 or any(f != actor["faces"][0] for f in actor["faces"]):
        raise ValueError("Expected one measured shirt direction for O6")
    clock, squad, _, guess = track
    checks = {hz: comparison(clock, squad[:, 5], hz, len(guess) - 1) for hz in (120, 240)}
    trials = []
    # Limit the test to the shirt used to choose the turn at exposure 426.
    bearing = np.degrees(np.arctan2(*actor["faces"][0][::-1]))

    def inspect(label, orders, status):
        scores = []
        for hz, (_, _, compare) in checks.items():
            trial = run(dict(orders, rate=hz, verify=True, shirtTicks=[100 * hz // 120]))
            delta, speed = compare(trial["path"])
            scores.append(dict(hz=hz, peak=max(delta), speed=max(speed),
                               error=abs(wrap(trial["shirt"][0] - bearing)),
                               interrupted=trial.get("interrupted")))
        trials.append(dict(attempt=label, status=status, results=scores))
        return scores

    steady = dict(candidate, approachFace=actor["approachFace"], faces=actor["faces"])
    inspect("full turn", *shape_cut(run, steady, track))
    late = dict(candidate, faces=[r if 7 <= i < 9 else None for i, r in enumerate(actor["faces"])])
    inspect("late turn", *shape_cut(run, late, track))
    # Aim ten degrees past the shirt estimate during the reversal. At 20 Hz
    # this requests the turn from 0.65 until 0.95 s, with no change of gait limits.
    base = repeat_order(candidate)
    angle = np.deg2rad(10)
    directions = np.repeat(actor["faces"], 2, axis=0) @ np.array([
        [np.cos(angle), np.sin(angle)], [-np.sin(angle), np.cos(angle)]
    ])
    base["faces"] = [r if 13 <= i < 19 else None for i, r in enumerate(directions.tolist())]
    curved, status = shape_cut(run, base, track)
    inspect("20 Hz turn", curved, status)
    choice, status = refine(run, curved, checks, True)
    final = inspect("20 Hz pace", choice, status)
    if any(r["interrupted"] or r["peak"] > 0.10 or r["speed"] > 0.50
           or r["error"] > 22.5 for r in final):
        raise ValueError(f"O6 cannot execute the approach with this turn {final}")
    return choice, trials


def chase(run, track):
    clock, squad = track[:2]
    plays = json.loads((ROOT / "examples/facing.json").read_text())
    plan = next(p for p in plays if p["clip"] == 2 and p["number"] == 4)
    trials = []
    for i, actor in enumerate(plan["orders"]):
        player = actor["id"]
        if player not in {r["id"] for r in PLAY["leavesAndReturns"]}:
            plan["orders"][i] = repeat_order(actor)
            continue
        candidate, options = registered_cut(run, *track, player, actor.get("runInTicks"))
        solver = []
        if "faces" in actor:
            candidate, solver = turn_on_the_cut(run, track, actor, candidate)
        else:
            candidate = repeat_order(candidate)
        summary = []
        for rate in (120, 240):
            time, _, evaluate = comparison(clock, squad[:, player - 1], rate, len(track[3]) - 1)
            result = run(dict(candidate, verify=True, rate=rate))
            miss, speed = evaluate(result["path"])
            summary.append(dict(hz=rate, worst=max(miss), at=time[miss.argmax()],
                                speed=max(speed), interrupted=result.get("interrupted")))
        print(player, summary, flush=True)
        plan["orders"][i] = candidate
        trials.append(dict(id=player, options=options, facing=solver, selected=summary))
    return [plan], trials


if __name__ == "__main__":
    inputs, rows = chase_reference()
    with cut_trials() as native:
        plans, trials = chase(native, inputs)
    with (ROOT / "examples/chase-reference.csv").open("w", newline="") as out:
        writer = csv.DictWriter(out, fieldnames=list(rows[0]), lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)
    for name, records in [("reports/chase-cuts", trials), ("examples/chase", plans)]:
        (ROOT / f"{name}.json").write_text(
            json.dumps(records, allow_nan=False, indent=2) + "\n", encoding="utf8", newline="\n"
        )
