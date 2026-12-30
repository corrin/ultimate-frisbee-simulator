"""Infer O12's release on each surveyed pitch, without the broadcast."""

import argparse
import json
from functools import partial
from itertools import product

import numpy as np
from numpy.linalg import norm

from arc_fit import EARLY_PAIRS, ROOT
from pass_refit import candidates
from reception_flight import RIGHT_VIEWS, SEQUENCE, right_throw
from sun_orders import best_commands, from_handler, ultra


def orders(settings, run, motor):
    for source, segment in product(RIGHT_VIEWS, ("whole", "early")):
        view = right_throw(source)
        last = int(view.video[-1] if segment == "whole" else EARLY_PAIRS[SEQUENCE][-1])
        trials, selected = best_commands(settings, run, view, "midpoint", last)
        case = dict(clip=2, number=4, source=source, model=motor, segment=segment,
                    launch=view.trial, through=last, attempts=trials, choice=selected)
        if selected is not None:
            command = trials[selected]
            style, spin, shot = command["style"], command["spin"], command["shot"]
            case["gap"] = norm(from_handler(SEQUENCE, view.trial) - shot[:2])
            case["flight"] = run(style, spin, shot, np.array([0.]))["opening"]
        yield case


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("motor", choices=["disc120", "TDisc"])
    motor = parser.parse_args().motor
    path = ROOT / f"reports/reception-{motor}-orders.json"
    records = []
    with candidates() as (settings, engine):
        run = engine(motor)
        if motor == "TDisc":
            run = partial(ultra, run)
        for case in orders(settings, run, motor):
            print(motor, case["source"], case["segment"], case["choice"], case.get("gap"),
                  flush=True)
            records.append(case)
    path.write_text(json.dumps(records, indent=2, allow_nan=False) + "\n",
                    encoding="utf8", newline="\n")
