"""Compare the rehearsed UFA poses directly to bearings in the right cameras."""

import csv
import argparse

import numpy as np
from numpy.linalg import norm
from scipy.interpolate import make_interp_spline

from pass_clock import CAMERAS
from pass_sightlines import FILM, ROOT, bearings
from team_sightlines import hip_miss
from track_clock import runners


def correspondences(batch="whole"):
    views = {}
    sources = ("team", "check", "d8", "pivot") if batch == "whole" else (
        "pursuit", "pursuit-check", "check",
    )
    for name in sources:
        with (ROOT / f"reports/{name}-poses.csv").open(newline="") as f:
            for p in csv.DictReader(f):
                key = name, p.get("clip", "5"), p["video"], p.get("id", "8")
                views.setdefault(key, []).append(p)
    with (ROOT / f"reports/{batch}-poses.csv").open(newline="") as f:
        for rig in csv.DictReader(f):
            key = tuple(rig[k] for k in ("name", "clip", "video", "id"))
            for p in views[key]:
                u, v = rig["part"] + "U", rig["part"] + "V"
                if u not in p:
                    continue
                tag = {k: rig[k] for k in ("clip", "pass", "phase", "hz", "name", "video", "id", "part")}
                point = [float(rig[k]) for k in ("x", "y", "height")]
                yield dict(tag, model=p["model"], crop=p.get("offset", "0")), point, (float(p[u]), float(p[v]))


def camera_checks(batch="whole"):
    rows, xyz, uv = zip(*correspondences(batch), strict=True)
    for lens in ("fixed", "radial", "field"):
        film = dict(FILM, calibration={"feet": {}}) if lens == "field" else FILM
        centre, rays = bearings(np.array(uv), lens == "radial", film)
        if np.any(np.sum((xyz - centre) * rays, axis=1) <= 0):
            raise ValueError("Joint behind the camera")
        miss = norm(np.cross(xyz - centre, rays), axis=1)
        across = hip_miss(np.array(uv), np.array(xyz)[:, :2], lens)
        for row, error, horizontal in zip(rows, miss, across, strict=True):
            yield dict(row, lens=lens, rayError=error, across=horizontal)


def marking_turn():
    """Separate the depth of D8's disputed cut from its visible lateral bend."""
    roster = runners(5)[:, :, :2]
    track = make_interp_spline(np.arange(len(roster)), roster, k=1)
    camera = next(c for c in CAMERAS if c["clip"] == 5)
    heads = np.genfromtxt(ROOT / "examples/pivot-pair-heads.csv", delimiter=",", dtype=int, names=True)
    for player in (8, 14):
        views = heads[heads["id"] == player]
        xy = roster[[58, 60, 62], player - 1]
        bend = xy[2] - 2 * xy[1] + xy[0]
        frames = (views["video"] - camera["offset"]) / 3
        np.testing.assert_array_equal(frames, np.arange(56, 65))
        uv = np.column_stack((views["headU"], views["headV"]))
        for lens in ("fixed", "radial", "field"):
            film = dict(FILM, calibration={"feet": {}}) if lens == "field" else FILM
            centre, rays = bearings(uv, lens == "radial", film)
            axes = rays[:, :2] / norm(rays[:, :2], axis=1, keepdims=True)
            radial = bend @ axes[4]
            transverse = bend @ (axes[4, ::-1] * [1, -1])
            for shift in range(-3, 4):
                paths = track(frames - shift / 3)[:, player - 1]
                across = hip_miss(uv, paths, lens)
                depth = np.sum((paths - centre[:2]) * axes, axis=1)
                heights = centre[2] + rays[:, 2] * depth / norm(rays[:, :2], axis=1)
                for n, h, e in zip(views["video"], heights, across, strict=True):
                    yield dict(
                        id=player, lens=lens, shift=shift, video=n, headMiss=e,
                        impliedHeight=h, trackBend=norm(bend), depthBend=radial, acrossBend=transverse,
                    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--chase", action="store_true", help="Compare the two D1 approaches")
    tasks = (("chase-sightlines", camera_checks("chase")),) if parser.parse_args().chase else (
        ("pivot-heads", marking_turn()), ("whole-sightlines", camera_checks()),
    )
    for name, records in tasks:
        rows = list(records)
        with (ROOT / f"reports/{name}.csv").open("w", newline="") as f:
            table = csv.DictWriter(f, fieldnames=rows[0], lineterminator="\n")
            table.writeheader()
            table.writerows(rows)
