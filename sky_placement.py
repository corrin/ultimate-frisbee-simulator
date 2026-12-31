"""Place a completed SOMA jump beside O12's free flight for an offline comparison."""

import argparse
import csv
from pathlib import Path

import cv2
import numpy as np
from scipy.interpolate import make_interp_spline

from camera_flight import FILM, field_calibration
from return_flight import lighting
from sky_camera import RELEASE, ROOT, RATE, SIGHTS
from square_frame import u9_field_to_motor
from sun_flight import save


def read(name):
    with (ROOT / "reports" / (name + ".csv")).open() as f:
        return list(csv.DictReader(f))


def registration(trace, row, sights, start=None):
    # Translate and turn the view once using the pre-jump approach. Anchor
    # the crown horizontally and preserve the runner's full measured height.
    q = trace["series"]
    samples = dict(zip(trace["fields"], q.T))
    t = samples["t"]
    xy = np.column_stack((samples["headX"], samples["headY"]))
    takeoff = float(row["takeoff"])
    origin = np.mean(SIGHTS["takeoff"])
    if start is None:
        start = takeoff + (RELEASE - origin) * RATE
    moments = start + (np.array([426, 432]) - RELEASE) * RATE
    begin, finish = make_interp_spline(t, xy, k=1)(moments)
    turn = u9_field_to_motor(sights[432][:2] - sights[426][:2], finish - begin)
    return start, turn, finish, sights[432][:2]


def view(file, rows, sights, arcs, k, rotation, eye, sun, archive=None):
    trace = np.load(file)
    name = Path(trace["motion"].item()).stem
    row, = [r for r in rows if r["motion"] == name]
    offset, turn, finish, mark = registration(trace, row, sights)
    sample = dict(zip(trace["fields"], trace["series"].T))
    t = sample["t"]
    heads = np.column_stack((sample["headX"], sample["headY"])) - finish
    ground = turn.inv().apply(np.column_stack((heads, np.zeros(len(t)))))[:, :2] + mark
    q = np.column_stack((ground, sample["crown"], np.maximum(sample["left"], sample["right"]),
                         np.minimum(sample["shoeL"], sample["shoeR"])))
    jump = make_interp_spline(t, q, k=1)
    if archive is not None:
        zero = trace["qpos"][0, :2] + finish
        camera = turn.apply(eye - np.r_[mark, 0]) + np.r_[zero, 0]
        light = turn.apply(np.r_[sun, 1])
        np.savez_compressed(archive, name=name, k=k, camera=camera,
                            basis=turn.apply(rotation), ray=light, origin=zero,
                            turn=turn.as_matrix(), mark=mark, offset=offset)
    timing = row["timing"] == "True"
    frame433 = offset + (SIGHTS["takeoff"][0] - RELEASE) * RATE
    fits = timing and float(row["earliest433"]) <= frame433 <= float(row["latest433"])
    for n, goal in sorted(sights.items()):
        sec = (n-RELEASE)*RATE
        if not t[0] <= offset + sec <= t[-1]:
            continue
        x, y, height, hand, shoe = jump(offset + sec)
        disc, bottom = (None, None)
        if 0 <= sec <= (438-RELEASE)*RATE:
            disc, bottom = arcs(sec)
        yield dict(motion=name, timing=timing, fits=bool(fits), video=n, elapsed=sec, time=sec+offset,
                   x=x, y=y, height=height, hand=hand, shoe=shoe,
                   lateral=np.hypot(x-goal[0], y-goal[1]), vertical=height-goal[2],
                   error=np.linalg.norm([x-goal[0], y-goal[1], height-goal[2]]),
                   disc=disc, bottom=bottom, short=bottom-hand if bottom is not None else None)


def run(folder, archive=None):
    rows = read("sky-air-soma")
    sights = {int(r["video"]): np.array([float(r[c]) for c in ("x", "y", "height")])
              for r in read("sky-camera") if (r["part"], r["lens"], r["sun"]) ==
              ("head", "fixed", "both")}
    trial = [r for r in read("sky-flight") if r["hz"] == "240"]
    plate = np.array([[float(r[c]) for c in ("t", "height", "bottom")] for r in trial])
    arcs = make_interp_spline(plate[:, 0], plate[:, 1:], k=1)
    _, k, distortion, (r,), (v,) = field_calibration(FILM)
    if np.any(distortion):
        raise ValueError("The sideline comparison expects a rectilinear camera")
    rotation = cv2.Rodrigues(r)[0]
    eye = -rotation.T @ v.ravel()
    _, sun = lighting(2, "fixed", "both")
    for i in range(len(rows)):
        path = archive / f"camera-{i}.npz" if archive else None
        yield from view(folder / f"reach-{i}.npz", rows, sights, arcs,
                        k, rotation, eye, sun, path)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("--archive", type=Path)
    save("sky-placement", run(**vars(parser.parse_args())))
