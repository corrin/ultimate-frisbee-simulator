"""Check which of D7's arms trails O11 on the approach to the high catch."""

import csv
import json
from collections import defaultdict
from functools import lru_cache

import numpy as np
from numpy.linalg import norm
from scipy.interpolate import make_interp_spline

from pass_sightlines import bearings
from reception_clock import clock_range
from reception_cut import PAN, RELEASE
from reception_flight import RATE, ROOT, broadcast, rig
from sun_flight import save

DUEL = json.loads((ROOT / "examples/mark-run.json").read_text())
FIELDS = ("lines", "feet")


@lru_cache
def marks(group, side, n):
    shot, = [r for r in DUEL[side] if r[0] == n]
    points = np.reshape(shot[1:], (-1, 2))
    if side == "high":
        points = broadcast(n, points)
    field, radial = rig(group, PAN)[0 if side == "high" else 1]
    eye, rays = bearings(points, radial, field)
    return eye, rays


def measure(rows, end):
    parts = ("head", "upperArm_L", "upperArm_R", "hand_L", "hand_R")
    pair = []
    for player in (DUEL["defender"], DUEL["cutter"]):
        frames = [r for r in rows if int(r["id"]) == player and int(r["tick"]) < end]
        if len(frames) < 2:
            return
        hz = int(frames[0]["hz"])
        t = np.array([float(r["t"]) for r in frames])
        if not np.allclose(t, np.arange(round(1.2 * hz), end) / hz, rtol=0, atol=1e-12):
            raise ValueError("Incomplete D7 and O11 comparison")
        points = np.array([[[float(r[p + axis]) for axis in ("X", "Y", "Height")]
                            for p in parts] for r in frames])
        pair.append(make_interp_spline(t, points, k=1))
    for side in ("high", "right"):
        for delay in clock_range() if side == "high" else (0,):
            for n, *_ in DUEL[side]:
                video = (n - delay) / 2 if side == "high" else n
                at = (video - RELEASE) * RATE
                if not t[0] <= at <= t[-1]:
                    continue
                dark, white = [q(at) for q in pair]
                for group in FIELDS:
                    eye, rays = marks(group, side, n)

                    def gap(point, i):
                        return norm(np.cross(point - eye, rays[i]))

                    row = dict(source=group, side=side, frame=n, delay=delay, t=at, video=video,
                               darkHead=gap(dark[0], 0), lightHead=gap(white[0], 1),
                               darkLeft=None, darkRight=None, correct=None, opposite=None)
                    if side == "high":
                        row.update(darkLeft=gap(dark[1], 2), darkRight=gap(dark[2], 3))
                    if len(rays) == (5 if side == "high" else 3):
                        row.update(correct=gap(dark[4], -1), opposite=gap(dark[3], -1))
                    yield row


def order(r):
    return r["arms"], int(r["hz"]), int(r["force"]), r.get("turn")


def review(mode="run"):
    size = {"run": 18, "turn": 26}[mode]
    motions = defaultdict(list)
    with (ROOT / f"reports/mark-{mode}-poses.csv").open(newline="") as stream:
        for row in csv.DictReader(stream):
            motions[order(row)].append(row)
    with (ROOT / f"reports/mark-{mode}.csv").open(newline="") as stream:
        cases = list(csv.DictReader(stream))
    if len(cases) != size or len(set(map(order, cases))) != size:
        raise ValueError("Missing check on O11's chase")
    for case in cases:
        arms, hz, force, angle = order(case)
        end = {"Contact": case["closest"], "Hands intersect": case["first"],
               "Separated": round(1.5 * hz) + 1}[case["status"]]
        for trial in measure(motions[order(case)], int(end)):
            if mode == "turn":
                trial["turn"] = angle
            yield dict(arms=arms, hz=hz, force=force, **trial)


def support_comparison(name="approach-turn"):
    motions = defaultdict(list)
    with (ROOT / f"reports/{name}-poses.csv").open(newline="") as stream:
        for row in csv.DictReader(stream):
            key = (int(row["id"]), int(row["hz"]), row["ticks"], row["turn"])
            motions[key].append(row)
    cases = defaultdict(dict)
    with (ROOT / f"reports/{name}.csv").open(newline="") as stream:
        for row in csv.DictReader(stream):
            if not row["cutter"] or not row["through"]:
                continue
            cases[row["ticks"], row["cutter"], row["turn"]][int(row["hz"])] = float(row["through"])
    for (defender, cutter, angle), checks in cases.items():
        if set(checks) != {120, 240} or min(checks.values()) <= 1.425:
            continue
        for hz in checks:
            pair = motions[7, hz, defender, angle] + motions[11, hz, cutter, ""]
            end = round(170 * hz / 120) + 1
            for trial in measure(pair, end):
                yield dict(defender=defender, cutter=cutter, turn=angle, hz=hz,
                           through=checks[hz], **trial)


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("--support", action="store_true")
    parser.add_argument("--watch", action="store_true")
    args = parser.parse_args()
    if args.support or args.watch:
        name = "approach-watch" if args.watch else "approach-turn"
        save(name + "-angles", list(support_comparison(name)))
    else:
        for mode in ("run", "turn"):
            save("mark-" + mode + "-angles", list(review(mode)))
