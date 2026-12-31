"""Which O12 braking orders can lead into the pass to O9?"""

import json
import os

if __name__ == "__main__":
    os.environ["OPENBLAS_NUM_THREADS"] = "1"

import numpy as np

from fit_cuts import cut_trials, fit_cutter
from opening_sights import WINDOWS
from registered_cuts import player_clock
from track_clock import ROOT

STEPS = json.loads((ROOT / "examples/handler-steps.json").read_text())
HANDLER = STEPS["approach"]
SEQUENCE = HANDLER["clip"], HANDLER["pass"]
PLAYER = HANDLER["id"]
LAUNCH = WINDOWS[SEQUENCE]["trial"]


def carry_plays(run):
    # Treat every exposure of the glove overlap as a possible opening
    # in possession. The motor gets a running approach before each one.
    first, last = STEPS["arrival"]
    for video in range(first, last + 1):
        count = (LAUNCH - video + 2) // 3
        _, _, teams, guess = player_clock(*SEQUENCE, launch=video)
        route = guess[:count + 1]
        if len(route) != count + 1 or teams[PLAYER] != 0:
            raise ValueError("Incomplete route into O12's throw")

        def holding(order):
            return run(dict(order, hold=len(order["cuts"])))

        orders = []
        for i, xy in enumerate(route.transpose(1, 0, 2), 1):
            pace = np.diff(xy, axis=0) * 10
            if i == PLAYER:
                free, status = fit_cutter(run, route, i, teams[i], 0.66)
                carry, held_status = fit_cutter(holding, route, i, teams[i], 0.66)
                orders.append(free)
            else:
                orders.append(dict(id=i, team=teams[i], hz=10,
                                   start=[*xy[0], *pace[0]], cuts=pace.tolist()))
        yield dict(video=video, release=LAUNCH, clip=SEQUENCE[0], number=SEQUENCE[1],
                   holder=PLAYER, orders=orders, status=status, carry=carry, heldStatus=held_status)


if __name__ == "__main__":
    with cut_trials() as native:
        plays = list(carry_plays(native))
    path = ROOT / "reports/carry-orders.json"
    path.write_text(json.dumps(plays, allow_nan=False, separators=(",", ":")) + "\n", newline="\n")
    print(len(plays), "openings for O12")
