"""Can each disc model recover an O6 pass from the same 23 early pairs?"""

import csv
from contextlib import contextmanager
from itertools import product

import numpy as np

from arc_fit import FIRST, FIT_THROUGH, RATE, fit_flight, shots
from camera_flight import ROOT
from optitrack import frispy_air, ultrastar_air, ultrastar_passes
from pass_forecast import PARAMETERS, grade, reference, rms, state
from shadow_pass import pass_pixels


@contextmanager
def candidates(*, airspeed=False):
    with ultrastar_passes() as worker, shots(airspeed=airspeed) as (settings, fly):

        def trial(engine):
            if engine == "disc120":
                return fly

            def path(style, spin, shot, times):
                opening = fly(style, spin, shot, [])["opening"]
                start = state(opening)
                if engine == "TDisc":
                    poses, _, ground = ultrastar_air(start, times, worker)
                elif engine == "FrisPy":
                    poses, _, ground = frispy_air(start, times)
                else:
                    raise ValueError("Unknown engine")
                return {
                    "opening": opening,
                    "path": poses[:, [0, 2, 1]],
                    "ground": np.inf if ground is None else ground,
                }

            return path

        yield settings, trial


def fit(settings, engine, run, style, spin, p, s, early, sequence=(5, 1)):
    estimate = fit_flight(settings, run, early, p, s, style, spin, sequence=sequence)
    result = run(style, spin, estimate.x, (early[:, 0] - early[0, 0]) * RATE)
    if result.get("ground", np.inf) < np.inf:
        raise ValueError("Premature landing on the fitted arc")
    launch = state(result["opening"])
    pts = np.asarray(result["path"])
    errors = pass_pixels(p, s, pts) - early[:, 1:5]
    params = dict(zip(PARAMETERS, estimate.x, strict=True))
    if settings["airspeed"]:
        np.testing.assert_allclose(
            params.pop("power"), np.linalg.norm(launch[1]), atol=1e-9
        )
    return {
        "fitEngine": engine,
        "type": style,
        "spin": spin,
        "success": estimate.success,
        "atBound": bool(estimate.active_mask.any()),
        "evaluations": estimate.nfev,
        "earlyPlatePx": rms(errors[:, :2]),
        "earlyShadowPx": rms(errors[:, 2:]),
        "speed": np.linalg.norm(launch[1]),
        "axial": launch[3][2],
        **params,
    }, launch


def compare():
    from shadow_pass import observations

    early = observations()
    early = early[early[:, 0] <= FIT_THROUGH]
    with candidates() as (settings, trial):
        for lens, cal in product(["fixed", "radial"], ["both", "240", "264"]):
            p, s, _, _, late, pos = reference(lens, cal)
            spins = (
                [settings["spin"], 0.5, 0.0] if cal == "both" else [settings["spin"]]
            )
            for spin, style, engine in product(
                spins, ["forehand", "backhand"], ["disc120", "TDisc", "FrisPy"]
            ):
                entry, launch = fit(
                    settings, engine, trial(engine), style, spin, p, s, early
                )
                for score in grade(p, s, late, pos[:, :3], FIRST, launch):
                    row = {"lens": lens, "calibration": cal, **entry, **score}
                    if score["engine"] == engine:
                        print(
                            lens,
                            cal,
                            engine,
                            style,
                            round(spin, 3),
                            entry["success"],
                            entry["atBound"],
                            score["lateRms"],
                            score["extensionRms"],
                            flush=True,
                        )
                    yield row


if __name__ == "__main__":
    rows = list(compare())
    with (ROOT / "reports/clip5-refits.csv").open("w", newline="") as out:
        writer = csv.DictWriter(out, fieldnames=rows[0].keys(), lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)
