"""Can the UFA lineups and photographed hip locations describe the same play?"""

import csv
import json

import numpy as np
from numpy.linalg import norm
from scipy.interpolate import make_interp_spline
from scipy.optimize import linear_sum_assignment, lsq_linear

from pass_clock import CAMERAS
from pass_sightlines import FILM, ROOT, bearings
from track_clock import runners


def hip_miss(sights, xy, lens):
    """Signed perpendicular distance in metres, allowing any hip height."""
    film = dict(FILM, calibration={"feet": {}}) if lens == "field" else FILM
    origin, rays = bearings(sights, lens == "radial", film)
    # For every possible height, the point under the hips must be on
    # this line. Dropping depth makes the absolute miss a lower bound.
    transverse = rays[:, [1, 0]] * [1, -1]
    return np.sum((xy - origin[:2]) * transverse, axis=-1) / norm(transverse, axis=1)


def read(name):
    return np.genfromtxt(ROOT / f"reports/{name}-poses.csv", delimiter=",", names=True,
                        dtype=None, encoding="utf8")


def d8_rows():
    poses = read("d8")
    camera = next(c for c in CAMERAS if c["clip"] == 5)
    frames, part = divmod(poses["video"] - camera["offset"], 3)
    if np.any(part) or set(frames) != set(range(62, 72)):
        raise ValueError("Wrong D8 clock")
    xy = runners(5)[frames, 7, :2]
    sites = np.column_stack((poses["hipsU"], poses["hipsV"]))
    for lens in ("fixed", "radial", "field"):
        for p, frame, error in zip(poses, frames, hip_miss(sites, xy, lens), strict=True):
            yield {
                "frame": frame, "video": p["video"], "model": p["model"],
                "crop": p["offset"], "lens": lens, "signedMiss": error,
            }


def team_rows(test=False, observations=None):
    poses = read("check" if test else "team")
    views = json.loads((ROOT / "examples/whole-view.json").read_text()) if test else CAMERAS
    for camera, view in zip(CAMERAS, views, strict=True):
        clip = camera["clip"]
        if view["clip"] != clip:
            raise ValueError("Wrong camera")
        if test and set(n for n, _ in view["feet"]) & set(n for n, _ in camera["feet"]):
            raise ValueError("Camera check repeats an exposure")
        xy = runners(clip)[:, :, :2]
        passage = make_interp_spline(np.arange(len(xy)), xy, k=1)
        for model in ("soccer", "body7"):
            group = poses[(poses["clip"] == clip) & (poses["model"] == model)]
            expected = [(n, player) for n, marks in view["feet"] for player, _, _ in marks]
            if expected != list(zip(group["video"], group["id"], strict=True)):
                raise ValueError("Incomplete UFA pose series")
            sites = np.column_stack((group["hipsU"], group["hipsV"]))
            upright = (
                (group["headV"] < group["shouldersV"])
                & (group["shouldersV"] < group["hipsV"])
                & (group["hipsV"] < np.minimum(group["leftAnkleV"], group["rightAnkleV"]))
            )
            off_disc = ~np.isin(group["id"], camera["handlers"])
            for shift in range(-3, 4):
                # Apply the same candidate offset to the whole clip.
                indices = (group["video"] - camera["offset"] - shift) / 3
                points = passage(indices)[np.arange(len(group)), group["id"] - 1]
                for lens in ("fixed", "radial", "field"):
                    errors = hip_miss(sites, points, lens)
                    if observations is not None:
                        for (n, player), miss, good in zip(expected, errors, upright, strict=True):
                            observations.setdefault((clip, n, player), []).append(
                                (miss, good, model, lens, shift)
                            )
                    for label, mask in [
                        ("all", np.ones_like(upright)), ("upright", upright),
                        ("offDisc", off_disc & upright),
                    ]:
                        distances = abs(errors[mask])
                        i = distances.argmax()
                        worst = group[mask][i]
                        yield {
                            "clip": clip, "model": model, "lens": lens, "group": label,
                            "shift": shift, "players": len(distances),
                            "above": np.sum(distances > 0.10),
                            "meanSigned": errors[mask].mean(),
                            "median": np.median(distances),
                            "rms": np.sqrt(np.mean(distances**2)), "worst": distances[i],
                            "video": worst["video"], "id": worst["id"],
                        }


def sighting_ranges(observations):
    for (clip, n, player), readings in observations.items():
        if len(readings) != 42:
            raise ValueError("Missing model, clock or lens at a UFA exposure")
        nominal = [abs(m) for m, _, _, lens, shift in readings if lens == "fixed" and shift == 0]
        signed = [r[0] for r in readings]
        # Each runner can take its own most favourable lens, model and
        # clock here. Even this cannot bring every track to the film.
        yield dict(
            clip=clip, video=n, id=player, upright=all(r[1] for r in readings),
            nominalBest=min(nominal), nominalWorst=max(nominal),
            best=min(map(abs, signed)), low=min(signed), high=max(signed),
        )


def sprint_intervals():
    """Compare 1.2 s of the O9 cut with both ends of the photographed D1 chase."""
    poses = read("check")
    view = next(c for c in CAMERAS if c["clip"] == 2)
    xy = runners(2)[:, :, :2]
    track = make_interp_spline(np.arange(len(xy)), xy, k=1)
    time = 36 / 30  # twelve intervals on the nominal 10 Hz roster clock
    for model in ("soccer", "body7"):
        for player in range(1, 15):
            pair = poses[(poses["clip"] == 2) & (poses["model"] == model) &
                         (poses["id"] == player) & np.isin(poses["video"], [402, 438])]
            if not np.array_equal(pair["video"], [402, 438]):
                raise ValueError("Missing player in the O9 pursuit")
            sights = np.column_stack((pair["hipsU"], pair["hipsV"]))
            for lens in ("fixed", "radial", "field"):
                film = dict(FILM, calibration={"feet": {}}) if lens == "field" else FILM
                origin, rays = bearings(sights, lens == "radial", film)
                slope = rays[:, :2] / rays[:, 2:]
                ground = origin[:2] - slope * origin[2]
                relative = np.column_stack((-slope[0], slope[1]))
                for shift in range(-3, 4):
                    sample = (pair["video"] - view["offset"] - shift) / 3
                    start, end = track(sample)[:, player - 1]
                    # Allow each hip height to vary independently between
                    # grass and the default rig's full standing reach.
                    delta = end - start
                    fit = lsq_linear(relative, delta - (ground[1] - ground[0]),
                                     bounds=(0, 1.83 * 1.30))
                    if not fit.success:
                        raise ValueError("Unresolved D1 pursuit")
                    yield {
                        "id": player, "model": model, "lens": lens, "shift": shift,
                        "elapsed": time, "trackSpeed": norm(delta) / time,
                        "minimumVelocityError": norm(fit.fun) / time,
                        "startHeight": fit.x[0], "endHeight": fit.x[1],
                    }


def assignments():
    """How many players must miss even with a fresh lineup assignment at each exposure?"""
    poses = read("check")
    for camera in CAMERAS:
        clip = camera["clip"]
        group = poses[poses["clip"] == clip]
        with (ROOT / f"data/2_{clip}.csv").open() as f:
            teams = {int(p["id"]): p["class"] for p in csv.DictReader(f)
                     if p["frame"] == "0" and p["class"] != "disc"}
        sides = np.array([teams[i] for i in range(1, 15)])
        opponent = sides[:, None] != sides[None, :]
        xy = runners(clip)[:, :, :2]
        track = make_interp_spline(np.arange(len(xy)), xy, k=1)
        for n in np.unique(group["video"]):
            # Rows are recorded paths. Columns are photographed players.
            potential = []
            for model in ("soccer", "body7"):
                pack = group[(group["model"] == model) & (group["video"] == n)]
                if not np.array_equal(pack["id"], np.arange(1, 15)):
                    raise ValueError("Need each runner exactly once per view")
                sites = np.column_stack((pack["hipsU"], pack["hipsV"]))
                for shift in range(-3, 4):
                    points = track((n - camera["offset"] - shift) / 3)
                    for lens in ("fixed", "field", "radial"):
                        potential.append(abs(hip_miss(sites, points[:, None], lens)))
            # Permit different clocks, lenses and models even within one
            # lineup to obtain the most generous possible exclusion test.
            best = np.min(potential, axis=0)
            for label, cost in [("any", best), ("team", np.where(opponent, np.inf, best))]:
                penalty = np.where(np.isfinite(cost), (cost > 0.10).astype(float), np.inf)
                matches = linear_sum_assignment(penalty)
                nearest = cost.min(axis=0)
                yield {
                    "clip": clip, "video": n, "group": label,
                    "outside": int(penalty[matches].sum()),
                    "worstUnmatched": max(nearest),
                    "sighting": int(nearest.argmax() + 1),
                }


if __name__ == "__main__":
    holdout = {}
    for name, results in [
        ("d8", d8_rows()), ("team", team_rows()),
        ("check", team_rows(test=True, observations=holdout)), ("player", sighting_ranges(holdout)),
        ("assignment", assignments()),
        ("pursuit", sprint_intervals()),
    ]:
        rows = list(results)
        with (ROOT / f"reports/{name}-sightlines.csv").open("w", newline="") as stream:
            output = csv.DictWriter(stream, fieldnames=rows[0], lineterminator="\n")
            output.writeheader()
            output.writerows(rows)
