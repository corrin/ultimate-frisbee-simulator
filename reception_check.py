"""Score one O12 release at a time against the unseen UFA broadcast."""

import json
from functools import lru_cache, partial
from itertools import product

import numpy as np
from numpy.linalg import norm

from arc_fit import RATE, ROOT
from cross_field import camera_pair
from pass_refit import candidates
from pass_sightlines import bearings
from reception_clock import clock_range
from reception_flight import PANS, SEQUENCE, plates, rig, right_throw
from return_flight import observations
from sun_flight import save
from sun_orders import metrics, ultra


@lru_cache
def broadcast_view(source, pan, threshold, delay):
    pair = rig(source, pan)
    f, rim = plates(threshold)
    video = (f - delay) / 2
    centre, lines = bearings(rim, film=pair[0][0])
    marks = observations(SEQUENCE)
    both = np.isin(video, marks[:, 0])
    other = marks[np.isin(marks[:, 0], video), 1:3]
    stereo = camera_pair(rim[both], other, pair)
    return f, video, centre, lines, both, stereo


def judge(fit, motor, run):
    if fit["choice"] is None:
        return
    command = fit["attempts"][fit["choice"]]
    run_throw = partial(run, command["style"], command["spin"], command["shot"])
    source = fit["source"]
    view = right_throw(source)
    if fit["launch"] != view.trial:
        raise ValueError("Inconsistent release times")
    times = (view.video - view.trial) * RATE
    right = run_throw(times)
    measured = dict(source=source, segment=fit["segment"], fit=fit["model"], replay=motor,
                    style=command["style"], atBound=command["atBound"], seed=command["seed"],
                    through=fit["through"], startGap=fit["gap"])
    if right.get("ground") is not None:
        yield dict(measured, ground=right["ground"])
        return
    rows = view.compare(view.video, np.asarray(right["path"]))
    right_fit = metrics([p for p in rows if p["video"] <= fit["through"]])
    right_check = metrics([p for p in rows if p["video"] > fit["through"]])
    forecasts = {}
    for pan, threshold, delay in product(PANS, (142, 165), clock_range()):
        f, video, origin, lines, paired, sites = broadcast_view(source, pan, threshold, delay)
        when = (video - view.trial) * RATE
        if delay not in forecasts:
            forecasts[delay] = run_throw(when)
        flight = forecasts[delay]
        key = dict(measured, pan=pan, threshold=threshold, delay=delay, right=right_fit["worst"],
                   rightHeld=right_check["worst"], ground=flight.get("ground"))
        if flight.get("ground") is not None:
            yield key
            continue
        path = np.asarray(flight["path"])
        by_ray = norm(np.cross(path - origin, lines), axis=1)
        by_site = norm(path[paired] - sites, axis=1)
        # Exposure 3117 is the last separate rim. Report the preceding nine
        # separately because the receiver's hands could already touch it here.
        used = (video <= fit["through"]) & (fit["segment"] == "paired")
        yield dict(key, exposures=len(f), high=max(by_ray), free=max(by_ray[:-1]),
                   highUsed=sum(used), highHeld=max(by_ray[~used], default=None),
                   pairs=len(by_site), stereo=max(by_site), median=np.median(by_site),
                   height=max(abs(path[paired, 2] - sites[:, 2])))


def results(motors):
    for name in ("disc120", "TDisc"):
        fits = json.loads((ROOT / f"reports/reception-{name}-orders.json").read_text())
        for fit, (motor, run) in product(fits, motors.items()):
            yield from judge(fit, motor, run)


if __name__ == "__main__":
    with candidates() as (_, engines):
        motors = {"disc120": engines("disc120"), "disc240": partial(engines("disc120"), half=True),
                  "TDisc": partial(ultra, engines("TDisc"))}
        save("reception-check", results(motors))
