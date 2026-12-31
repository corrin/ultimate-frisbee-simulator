"""Fit the fourteen approach runs beginning at O12's first isolated disc sighting."""

import csv
import json
import os

if __name__ == "__main__":
    os.environ["OPENBLAS_NUM_THREADS"] = "1"

import numpy as np

from arc_fit import RATE, ROOT
from chase_orders import chase_reference, repeat_order
from facing_orders import shape_cut
from fit_cuts import cut_trials
from opening_sights import WINDOWS
from registered_cuts import comparison, refine, registered_cut
from sun_flight import measure


def shift_face(order, source, lead):
    """Keep the filmed turn requests at their closest original times."""
    if source["hz"] != order["hz"]:
        raise ValueError("Inconsistent turn cadence")
    if source.get("faces"):
        prior = np.rint(np.arange(len(order["cuts"])) - lead * order["hz"]).astype(int)
        order["faces"] = [source["faces"][i] for i in prior.clip(0, len(source["faces"]) - 1)]
    if "approachFace" in source:
        order["approachFace"] = source["approachFace"]


def refit(run, track, actor, lead):
    player = actor["id"]
    clock, squad, _, guess = track
    checks = {hz: comparison(clock, squad[:, player - 1], hz, len(guess) - 1) for hz in (120, 240)}
    attempts = []

    def compare(name, order, solver=None):
        scores = []
        for hz, (times, raw, check) in checks.items():
            result = run(dict(order, rate=hz, verify=True))
            error, drift = check(result["path"])
            scores.append(dict(hz=hz, peak=max(error), at=times[error.argmax()],
                               observed=max(error[raw]), velocity=max(drift),
                               interrupted=result.get("interrupted")))
        attempts.append(dict(name=name, scores=scores, solver=solver, order=order))

    base, options = registered_cut(run, *track, player, actor.get("runInTicks"))
    direct = repeat_order(base)
    shift_face(direct, actor, lead)
    compare("direct", direct)
    # Screen both marking pairs, the filmed turn cues, the receiver and the thrower.
    if direct.get("faces") or player in (3, 5, 9, 12):
        shaped, status = shape_cut(run, direct, track)
        compare("room", shaped, status)
        compare("pace", *refine(run, shaped, checks, True))
    return dict(id=player, individual=options, attempts=attempts)


def opening():
    video = WINDOWS[2, 4]["trial"]
    view = measure((2, 4))
    track, rows = chase_reference(video)
    team, = json.loads((ROOT / "examples/chase.json").read_text())
    orders = []
    with cut_trials() as run:
        for actor in team["orders"]:
            fit = refit(run, track, actor, (view.nominal - video) * RATE)
            orders.append(fit)
            print(actor["id"], len(fit["attempts"]), flush=True)
    with (ROOT / "examples/opening-reference.csv").open("w", newline="") as out:
        table = csv.DictWriter(out, fieldnames=list(rows[0]), lineterminator="\n")
        table.writeheader()
        table.writerows(rows)
    return dict(clip=2, number=4, frame=int(rows[0]["frame"]) + int(track[0][1] > 0),
                lineupLag=track[0][1], releaseVideo=video, runners=orders)


if __name__ == "__main__":
    (ROOT / "reports/opening-cuts.json").write_text(
        json.dumps(opening(), indent=2, allow_nan=False) + "\n", encoding="utf8", newline="\n"
    )
