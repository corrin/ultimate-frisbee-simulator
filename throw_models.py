"""Can an independent UltraStar model fit the same UFA launch orders?"""

import json

import numpy as np

from fit_throw import ROOT, flight_evidence, sightlines, trial
from pass_refit import candidates


def comparisons():
    records = json.loads((ROOT / "examples/airborne-checks.json").read_text())
    fits = json.loads((ROOT / "reports/whole-play-fits.json").read_text())
    with candidates() as (limits, model):
        def ultrastar(style, spin, shot, times):
            step = model("TDisc")(style, spin, shot, times)
            # The forecast adapter uses infinity for a fully airborne window.
            if step["ground"] == np.inf:
                step["ground"] = None
            return step

        for check, fit in zip(records, fits, strict=True):
            clip, number = check["clip"], check["pass"]
            if (clip, number) != (fit["clip"], fit["number"]):
                raise ValueError("Different UFA launch")
            frame, times, xyz = flight_evidence(check)
            rays = sightlines(check)
            for case in fit["attempts"]:
                style = case["style"]
                power = case["seed"]
                result = trial(limits, ultrastar, style, times, xyz, power, rays)
                yield dict(clip=clip, number=number, frame=frame, style=style, seed=power, **result)


if __name__ == "__main__":
    rows = []
    for entry in comparisons():
        rows.append(entry)
        print(entry["clip"], entry["number"], entry["style"], entry["seed"],
              entry["status"], entry.get("worst"), flush=True)
    (ROOT / "reports/throw-ultrastar.json").write_text(
        json.dumps(rows, allow_nan=False, indent=2) + "\n", encoding="utf8", newline="\n"
    )
