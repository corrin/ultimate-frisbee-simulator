"""Fit the two close marking pairs on the O12 to O9 cut."""

import json
import os

if __name__ == "__main__":
    os.environ["OPENBLAS_NUM_THREADS"] = "1"

from arc_fit import ROOT
from chase_orders import chase_reference
from facing_orders import shape_cut
from fit_cuts import cut_trials
from registered_cuts import comparison


def coverage(run, fits):
    if (fits["clip"], fits["number"]) != (2, 4):
        raise ValueError("Missing O12 release")
    track, _ = chase_reference(fits["releaseVideo"])
    clock, squad, _, guess = track
    for player in (3, 5, 7, 11):
        runner, = [r for r in fits["runners"] if r["id"] == player]
        direct, = [fit for fit in runner["attempts"] if fit["name"] == "direct"]
        order, solver = shape_cut(run, direct["order"], track, within_track=True)
        scores = []
        for hz in (120, 240):
            times, raw, review = comparison(clock, squad[:, player - 1], hz, len(guess) - 1)
            result = run(dict(order, rate=hz, verify=True))
            error, velocity = review(result["path"])
            scores.append(dict(hz=hz, peak=max(error), at=times[error.argmax()],
                               observed=max(error[raw]), velocity=max(velocity),
                               interrupted=result.get("interrupted")))
        print(player, solver, max(r["peak"] for r in scores), flush=True)
        yield dict(id=player, solver=solver, scores=scores, order=order)


if __name__ == "__main__":
    source = json.loads((ROOT / "reports/opening-cuts.json").read_text())
    with cut_trials() as run:
        pairs = list(coverage(run, source))
    (ROOT / "reports/coverage-cuts.json").write_text(
        json.dumps(pairs, indent=2, allow_nan=False) + "\n", encoding="utf8", newline="\n"
    )
