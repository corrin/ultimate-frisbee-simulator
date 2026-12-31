"""Offline TDisc trajectories for the two-angle spectator comparison."""

import json

import numpy as np

from cross_field import ROOT, TICK, evidence
from optitrack import ultrastar_air, ultrastar_passes
from pass_forecast import state


def passes(times):
    with ultrastar_passes() as worker:
        for source in ("disc120", "TDisc"):
            trials = json.loads((ROOT / f"reports/cross-{source}-orders.json").read_text())
            for trial in trials:
                if trial["choice"] is None:
                    continue
                initial = trial["flight"]
                locations, _, ground = ultrastar_air(state(initial), times, worker)
                expected = len(times) if ground is None else np.count_nonzero(times < ground)
                if len(locations) != expected or not np.isfinite(locations).all():
                    raise ValueError("Missing airborne samples in the O2 replay")
                samples = locations.tolist() + [None] * (len(times) - len(locations))
                yield dict(source=source, method=trial["method"], early=trial["early"],
                           flight=initial, ground=ground, samples=samples)


if __name__ == "__main__":
    clock = np.r_[0, np.unique(evidence().tick) * TICK]
    output = dict(clock=clock.tolist(), passes=list(passes(clock)))
    (ROOT / "examples/cross-tdisc.json").write_text(
        json.dumps(output, allow_nan=False, separators=(",", ":")) + "\n",
        newline="\n", encoding="utf8",
    )
    print(len(output["passes"]), "crossing orders in TDisc")
