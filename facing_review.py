"""Can the simulated mark and receiver be facing the filmed direction?"""

import csv
from collections import defaultdict

import numpy as np
from scipy.stats import circmean

from jersey_check import facing_group
from pass_sightlines import ROOT, bearings


def records(name, batch="facing"):
    with (ROOT / f"reports/{batch}-{name}.csv").open() as f:
        return list(csv.DictReader(f))


def key(row):
    return tuple(int(row[k]) for k in ("clip", "video", "id"))


def wrap(angle):
    return (angle + 180) % 360 - 180


def assigned(hit):
    return (hit["mutual"] == "True" and bool(hit["gapFraction"])
            and float(hit["gapFraction"]) < 0.25)


def direction(hits):
    group = [r for r in hits if r["window"] == "group" and assigned(r)]
    if {r["model"] for r in group} != {"s", "l"}:
        return len(group), None, None
    angles = np.array([float(r["angle"]) for r in group])
    angle = circmean(angles, high=360)
    return len(group), angle, max(abs(wrap(angles - angle)))


def jersey(poses, part):
    if {r["model"] for r in poses} != {"soccer", "body7"} or len(poses) != 2:
        raise ValueError("Missing comparison model")
    return np.array([(float(r[f"right_{part}U"]) - float(r[f"left_{part}U"])) /
                     float(r["projectedHeight"]) for r in poses])


def score(batch="facing"):
    roster = records("frames", batch)
    hits, bodies = defaultdict(list), defaultdict(list)
    for group, rows in [(hits, records("detections", batch)), (bodies, records("poses", batch))]:
        for r in rows:
            group[key(r), r["source"]].append(r)
    film = [r for r in roster if r["footU"]]
    _, rays = bearings([[float(r["footU"]), float(r["footV"])] for r in film])
    axes = dict(zip(map(key, film), np.rad2deg(np.arctan2(rays[:, 1], rays[:, 0])), strict=True))
    for player in roster:
        k = key(player)
        clip, video, runner = k
        for source in ["sim", "film"]:
            if source == "film" and k not in axes:
                continue
            sight = k, source
            axis = float(player["axis"]) if source == "sim" else axes[k]
            if len(hits[sight]) != 6:
                raise ValueError("Incomplete facing comparison")
            count, direction_deg, spread = direction(hits[sight])
            shoulders = jersey(bodies[sight], "shoulder")
            hips = jersey(bodies[sight], "hip")
            torso = float(player["shoulders"])
            visible = np.r_[shoulders, hips]
            side = 1 if np.all(visible > 0) else -1 if np.all(visible < 0) else 0
            separation = min(abs(visible)) if side else 0
            agreed = spread is not None and spread <= 22.5
            # The authors draw zero pointing away, 90 degrees to image left.
            # A positive right-minus-left shoulder width also suggests away.
            heading = wrap(axis - direction_deg) if agreed else None
            supports = agreed and side * np.cos(np.deg2rad(direction_deg)) > 0
            yield dict(
                clip=clip, number=player["number"], video=video, source=source, id=runner,
                tick=player["tick"], axis=axis, samples=count, cameraAngle=direction_deg,
                spread=spread, agreed=agreed, reference=heading, separation=separation, side=side,
                shoulders=wrap(torso), hips=wrap(float(player["hips"])),
                simulatedSide=np.sign(np.cos(np.deg2rad(float(player["axis"]) - torso))),
                difference=wrap(torso - heading) if agreed else None,
                supported=bool(supports and separation >= 0.07),
            )


if __name__ == "__main__":
    batch = facing_group()
    rows = list(score(batch))
    with (ROOT / f"reports/{batch}-review.csv").open("w", newline="") as out:
        writer = csv.DictWriter(out, fieldnames=list(rows[0]), lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)
    for view in ["sim", "film"]:
        for group in ["agreed", "supported"]:
            errors = np.abs([r["difference"] for r in rows if r["source"] == view and r[group]])
            print(view, group, len(errors), np.median(errors), sum(errors > 90))
