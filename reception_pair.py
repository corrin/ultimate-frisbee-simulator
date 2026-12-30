"""Use both UFA sightlines in one free-flight reconstruction of O12's pass."""

import json
from dataclasses import replace
from functools import partial
from itertools import product

import numpy as np
from numpy.linalg import norm

from arc_fit import ROOT, shots
from reception_check import broadcast_view, judge
from reception_flight import RIGHT_VIEWS, SEQUENCE, right_throw
from sun_flight import save
from sun_orders import best_commands, from_handler

PAN, DELAY = 3418, 2241


def combined(source, threshold):
    view = right_throw(source)
    _, video, centre, rays, _, _ = broadcast_view(source, PAN, threshold, DELAY)
    return replace(view, exposure=np.r_[view.exposure, video],
                   source=np.vstack((view.source, np.broadcast_to(centre, rays.shape))),
                   direction=np.vstack((view.direction, rays)),
                   shadows=np.r_[view.shadows, np.zeros(len(video), bool)])


def attempts(settings, run):
    # n435 is the final isolated turf shadow. The early fit includes four
    # broadcast sightings. Leave the other six and the final three right views out.
    for source, threshold, last in product(RIGHT_VIEWS, (142, 165), (435, 438)):
        view = combined(source, threshold)
        trials, selected = best_commands(settings, run, view, "midpoint", last)
        case = dict(clip=2, number=4, model="disc120", source=source, segment="paired",
                    rim=threshold, launch=view.trial, through=last, attempts=trials,
                    choice=selected)
        if selected is not None:
            command = trials[selected]
            style, spin, shot = command["style"], command["spin"], command["shot"]
            case["gap"] = norm(from_handler(SEQUENCE, view.trial) - shot[:2])
            case["flight"] = run(style, spin, shot, [0])["opening"]
        yield case


if __name__ == "__main__":
    with shots() as (settings, run):
        orders = list(attempts(settings, run))
        (ROOT / "reports/reception-paired.json").write_text(
            json.dumps(orders, allow_nan=False, indent=2) + "\n", encoding="utf8", newline="\n"
        )
        for hz, motor in [(120, run), (240, partial(run, half=True))]:
            save(f"reception-paired-{hz}",
                 (dict(row, rim=fit["rim"]) for fit in orders
                  for row in judge(fit, f"disc{hz}", motor)))
