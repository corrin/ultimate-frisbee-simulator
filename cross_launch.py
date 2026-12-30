"""Transfer a fitted UFA launch unchanged between the two flight models."""

import json

import numpy as np
from numpy.linalg import norm

from fit_throw import ROOT, flight_evidence, sightlines
from pass_refit import candidates


def evidence(check):
    _, times, spots = flight_evidence(check)
    extra, centre, direction = sightlines(check)
    clock = np.sort(np.r_[times, extra])
    if np.any(np.diff(clock) <= 0):
        raise ValueError("Ambiguous pass clock")
    return clock, times, spots, extra, centre, direction


def grade(views, path):
    clock, times, spots, extra, centre, direction = views
    paired = norm(path[np.searchsorted(clock, times)] - spots, axis=1)
    other = path[np.searchsorted(clock, extra)] - centre
    ray = norm(np.cross(other, direction), axis=1)
    if np.any(np.sum(other * direction, axis=1) < 0):
        raise ValueError("Disc behind camera")
    values = np.empty(len(clock))
    values[np.searchsorted(clock, times)] = paired
    values[np.searchsorted(clock, extra)] = ray
    return dict(peak3D=max(paired), peakRay=max(ray), peak=max(values),
                rms=np.sqrt(np.mean(values**2)), errors=values.tolist())


def cross_launch():
    checks = json.loads((ROOT / "examples/airborne-checks.json").read_text())
    game = json.loads((ROOT / "reports/whole-play-fits.json").read_text())
    other = json.loads((ROOT / "reports/throw-ultrastar.json").read_text())
    with candidates() as (_, compare):
        for check, result in zip(checks, game, strict=True):
            key = check["clip"], check["pass"]
            if key != (result["clip"], result["number"]):
                raise ValueError("Different throw clock")
            views = evidence(check)
            pool = (r for r in other if (r["clip"], r["number"]) == key and r["status"] == "airborne")
            choices = dict(game=result["attempts"][result["choice"]],
                           TDisc=min(pool, key=lambda r: r["worst"]))
            for source, order in choices.items():
                comparison = {}
                opening = None
                for engine in ("game", "TDisc"):
                    run = compare("disc120" if engine == "game" else engine)
                    flight = run(order["style"], order["spin"], order["shot"], views[0])
                    if opening and flight["opening"] != opening:
                        raise ValueError("Changed release")
                    opening = flight["opening"]
                    ground = flight.get("ground", np.inf)
                    path = np.asarray(flight["path"])
                    raw = dict(height=path[:, 2].tolist(), seen=len(path),
                               positions=path[:, [0, 2, 1]].tolist())
                    if np.isfinite(ground):
                        comparison[engine] = dict(ground=ground, **raw)
                    else:
                        comparison[engine] = dict(**raw, **grade(views, path))
                np.testing.assert_allclose(comparison[source]["peak"], order["worst"], atol=1e-8, rtol=0)
                yield dict(clip=key[0], number=key[1], fit=source, order=order, opening=opening,
                           clock=views[0].tolist(), **comparison)


if __name__ == "__main__":
    runs = list(cross_launch())
    for r in runs:
        print(r["clip"], r["number"], r["fit"], r["game"].get("peak"), r["TDisc"].get("peak"))
    (ROOT / "reports/cross-launch.json").write_text(
        json.dumps(runs, allow_nan=False, indent=2) + "\n", encoding="utf8", newline="\n"
    )
