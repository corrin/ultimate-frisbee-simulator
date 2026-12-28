"""Infer a maximum of three Ultimate cuts per player before running the motor."""
import csv
import json
import sys

import numpy as np
from scipy.signal import find_peaks


def velocity(xy, at, window):
    if at < window:
        raise ValueError("Missing history")
    return (xy[at] - xy[at-window]) * (10 / window)


def heading(a, b):
    return np.degrees(np.arctan2(a[0]*b[1]-a[1]*b[0], a @ b))


def profile(xy, window):
    entry, exit_v = (velocity(xy, i, window) for i in (12, 23))
    speed = np.linalg.norm(entry)
    low = min(np.linalg.norm(velocity(xy, i, window)) for i in range(10, 22))
    return speed, speed-low, int(np.digitize(abs(heading(entry, exit_v)), [45, 75, 135]))


def cuts(points):
    xy = np.asarray(points, dtype=float)
    if xy.shape != (56, 2) or not np.isfinite(xy).all():
        raise ValueError("Incomplete cut")
    changes = np.zeros(56)
    for i in range(5, 51):
        a, b = xy[i]-xy[i-5], xy[i+5]-xy[i]
        if min(np.linalg.norm(a), np.linalg.norm(b)) >= .5:
            changes[i] = abs(heading(a,b))
    peaks, _ = find_peaks(changes, height=45, distance=10)
    bends = sorted(sorted(peaks.tolist(), key=lambda i: -changes[i])[:2])
    return [[i, *xy[j].round(1)] for i, j in zip([0]+bends, bends+[55])]


def track(pid, team, points):
    xy = np.asarray(points)
    orders = cuts(points)
    entry, loss, band = profile(xy, 5)
    short, loss2, band2 = profile(xy, 2)
    return dict(id=pid, team=team, points=points, orders=orders,
                jump=bool(np.max(np.linalg.norm(np.diff(xy,axis=0),axis=1))>1.2),
                entry=entry, short=short, loss=loss, loss2=loss2,
                velocity_delta=np.linalg.norm(velocity(xy,12,5)-velocity(xy,12,2)),
                uncertain=band!=band2)


def ultimate(clip, start, player=None):
    people = {}
    with open(f"data/2_{clip}.csv") as stream:
        for row in csv.DictReader(stream):
            f = int(row["frame"])
            if not start <= f <= start+55 or row["class"]=="disc":
                continue
            pid = int(row["id"])
            if player and pid!=player:
                continue
            team = int(row["class"]=="defense")
            samples = people.setdefault((pid,team), [])
            if f != start+len(samples):
                raise ValueError("Discontinuous person or duplicate frame")
            samples.append([float(row["x"]),float(row["y"])])
    if len(people)!=(1 if player else 14):
        raise ValueError("Unexpected roster")
    return [track(pid,team,points) for (pid,team),points in sorted(people.items())]


def development():
    yield dict(match=10, band="team", start=135, people=ultimate(10,135))
    with open("examples/cut-windows.csv") as stream:
        for r in csv.DictReader(stream):
            if r["split"]!="development" or r["source"]!="Q2":
                continue
            clip,start,pid = map(int,(r["match_or_clip"],r["start_frame"],r["player"]))
            if clip>=16:
                raise ValueError("Reserved clip")
            yield dict(match=clip,band=r["band"],start=start,people=ultimate(clip,start,pid))


if __name__ == "__main__":
    json.dump(list(development()),sys.stdout,allow_nan=False)
