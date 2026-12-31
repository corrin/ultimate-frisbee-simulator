"""How well can the inverse throw test recover a known Ultimate flight?"""

import json
from itertools import product

import numpy as np
from numpy.linalg import norm
from scipy.spatial.transform import Rotation

from arc_fit import shots
from fit_throw import ROOT, flight_evidence, search_orders


def launch(fly, case, times):
    return fly(case["style"], case["spin"], case["shot"], times, hand=case.get("hand", "R"))


def compare(fly, reference, candidate, times):
    # Check every physics step through the last paired exposure, including
    # the unobserved half of a short fit.
    ticks = np.arange(1 + int(np.floor(times[-1] * 120))) / 120
    clock = np.union1d(ticks, times)
    generated = launch(fly, reference, clock)
    attempt = launch(fly, candidate, clock)
    if generated.get("ground") is not None:
        raise ValueError("Grounded reference throw")
    if attempt.get("ground") is not None:
        return dict(ground=attempt["ground"])
    miss = norm(np.array(attempt["path"]) - generated["path"], axis=1)
    target = generated["opening"]
    actual = attempt["opening"]

    def normal(state):
        return Rotation.from_quat(state["orient"]).apply([0, 0, 1])

    angle = np.degrees(np.arccos(np.clip(normal(actual) @ normal(target), -1, 1)))
    return dict(
        worstCourse=max(miss), at=clock[miss.argmax()], ticks=len(ticks),
        startGap=norm(np.subtract(target["position"], actual["position"])),
        velocityGap=norm(np.subtract(target["velocity"], actual["velocity"])),
        spinGap=abs(target["omega"][2] - actual["omega"][2]), normalGap=angle,
    )


def controls():
    checks = json.loads((ROOT / "examples/airborne-checks.json").read_text())
    finals = json.loads((ROOT / "reports/whole-play-fits.json").read_text())
    with shots() as (settings, fly):
        for check, entry in zip(checks, finals, strict=True):
            if (check["clip"], check["pass"]) != (entry["clip"], entry["number"]):
                raise ValueError("Mismatched throw clock")
            _, times, _ = flight_evidence(check)
            ref = entry["attempts"][entry["choice"]]
            generated = launch(fly, ref, times)
            centre = np.array(generated["opening"]["position"])[[0, 2, 1]]
            sites = np.array(generated["path"])
            for count, fixed in product((len(times), len(times) // 2), (True, False)):
                fits = list(search_orders(settings, fly, times[:count], sites[:count],
                                          release_site=centre if fixed else None))
                best = min(fits, key=lambda r: r.get("worst", np.inf))
                flat = min((r for r in fits if r["bankSeed"] == 0),
                           key=lambda r: r.get("worst", np.inf))
                if best.get("shot") is None:
                    raise ValueError("No airborne candidate")
                yield dict(clip=check["clip"], number=check["pass"], count=count, total=len(times),
                           fixed=fixed, chosen=best, neutral=dict(
                               chosen=flat, **compare(fly, ref, flat, times)
                           ), **compare(fly, ref, best, times))


if __name__ == "__main__":
    cases = []
    for c in controls():
        cases.append(c)
        r = c["chosen"]
        print(c["clip"], c["number"], c["fixed"], c["count"], r["style"], r["hand"],
              r["worst"], c.get("worstCourse"), c.get("spinGap"), flush=True)
    (ROOT / "reports/recover-throw.json").write_text(
        json.dumps(cases, allow_nan=False, indent=2) + "\n", encoding="utf8", newline="\n"
    )
