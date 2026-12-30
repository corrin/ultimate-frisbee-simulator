"""Choose a single set of directions across O10's pivot and the return to O6."""

import json

from fit_cuts import cut_trials
from registered_cuts import player_clock, registered_cut
from track_clock import ROOT

LEAD = 5
THROWER = 10


def pivot_approach():
    clock, squad, teams, guess = player_clock(5, 2, LEAD)
    orders, details = [], []
    with cut_trials() as native:
        def request(arg):
            if arg["id"] == THROWER:
                arg = dict(arg, hold=LEAD * (arg["hz"] // 10))
            return native(arg)

        for i in range(1, 15):
            order, trials = registered_cut(request, clock, squad, teams, guess, i)
            orders.append(order)
            details.extend(trials)
    return dict(clip=5, number=2, frame=63, lead=LEAD, holder=THROWER,
                lineupLag=clock[1], orders=orders), details


if __name__ == "__main__":
    play, evidence = pivot_approach()
    for path, doc in (
        ("examples/pivot-approach.json", play),
        ("reports/pivot-approach.json", evidence),
    ):
        (ROOT / path).write_text(
            json.dumps(doc, indent=2, allow_nan=False) + "\n", encoding="utf8", newline="\n"
        )
