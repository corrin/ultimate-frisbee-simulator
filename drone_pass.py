"""Recover moving discs and their shadows in Iwashita's 3-on-3 example."""

import csv
import hashlib
import json
import sys
from collections import deque
from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np
from numpy.linalg import norm
from numpy.polynomial import Polynomial

from camera_flight import ROOT
from shadow_pass import sites, sunlight

CLIP = json.loads((ROOT / "examples/drone-passes.json").read_text())
FIELD = json.loads((ROOT / "examples/drone-field.json").read_text())
TURF = np.float32(FIELD["turf"])
FOLDER = ROOT / "upstream/USO/assets/1_1_00"
REG = ROOT / "examples/drone-registration.csv"
PAIRS = ROOT / "examples/drone-sightings.csv"
HZ = CLIP["rate"]
SCALE = CLIP["trackHz"] // HZ
OFFSET = 240


def source_ticks(frames, offset=OFFSET):
    # The MP4 has constant presentation intervals. Six players reveal three
    # changes in the number of original 60 Hz ticks between pictures.
    frames = np.asarray(frames)
    ticks = frames * SCALE + offset
    for frame, extra in CLIP["cadence"].items():
        ticks = ticks + extra * (frames >= int(frame))
    return ticks


def seconds(frames, start):
    return (source_ticks(frames) - source_ticks(start)) / CLIP["trackHz"]


def warp(points, h):
    return cv2.perspectiveTransform(
        np.asarray(points, dtype=float).reshape(-1, 1, 2), h
    ).reshape(-1, 2)


def register(zero, current):
    # Keep registration on the turf and away from the moving plate.
    found, status, errors = cv2.calcOpticalFlowPyrLK(zero, current, TURF, None)
    ok = (status[:, 0] == 1) & (errors[:, 0] < 16)
    h, used = cv2.findHomography(found[ok], TURF[ok], cv2.RANSAC, 1.3)
    if h is None or used.sum() < 12:
        raise ValueError("Insufficient visible lines for this throw")
    residual = norm(warp(found[ok], h) - TURF[ok], axis=1)
    return h, int(used.sum()), float(np.sqrt(np.mean(residual[used.ravel() != 0] ** 2)))


def window(number, offset=OFFSET):
    first, last = CLIP["events"][number - 1]
    return (first - offset) / SCALE, (last - offset) / SCALE


def exposures(number, offset=OFFSET):
    first, last = window(number, offset)
    return range(int(np.ceil(first)), int(np.floor(last)) + 1)


def frames(path, numbers):
    with Path(path).open("rb") as src:
        if hashlib.file_digest(src, "sha256").hexdigest() != CLIP["sha256"]:
            raise ValueError("Expected the USO 1_1_00 example video")
    stream = cv2.VideoCapture(str(path))
    try:
        if stream.get(cv2.CAP_PROP_FPS) != HZ:
            raise ValueError("Wrong camera rate")
        spans = {n: number for number in numbers for n in exposures(number)}
        # Include the windup of pass 2 for the camera clock check.
        if 2 in numbers:
            spans.update(dict.fromkeys(range(139, 145), 2))
        anchors = {row[0] for row in FIELD["heads"] + FIELD["feet"]}
        needed = anchors | set(spans)
        use = {j for n in spans for j in range(n - 9, n + 1)} | anchors | {0}
        recent = deque(maxlen=10)
        for n in range(1 + max(needed)):
            if not stream.grab():
                raise ValueError(f"Missing exposure {n}")
            if n not in use:
                continue
            ok, image = stream.retrieve()
            if not ok or image.shape[:2] != (774, 1920):
                raise ValueError(f"Expected full drone image at {n}")
            mono = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
            if n == 0:
                reference = mono
            recent.append(mono)
            if n in needed:
                yield n, spans.get(n), recent, register(reference, mono)
    finally:
        stream.release()


def passes(folder=FOLDER):
    name = CLIP["match"]
    with (folder / (name + "_events.csv")).open() as f:
        events = [
            [int(row["Start Frame"]), int(row["End Frame"])]
            for row in csv.DictReader(f)
            if row["Type"] == "PASS" and int(row["Period"]) == 1
        ]
    if events != CLIP["events"]:
        raise ValueError("Expected six published USO passes")
    track = np.loadtxt(folder / (name + ".csv"), delimiter=",", skiprows=4)
    if not np.array_equal(track[:, 0], np.arange(241, 1955)):
        raise ValueError("Missing 60 Hz track rows")
    return {int(r[0]): r[-2:] for r in track}


def components(pixels, threshold, low, high):
    mask = cv2.compare(pixels, threshold, cv2.CMP_GE)
    _, _, stats, loc = cv2.connectedComponentsWithStats(mask)
    for (_, _, w, h, area), center in zip(stats[1:], loc[1:], strict=True):
        if low <= area <= high and min(w, h) >= 6 and max(w, h) <= 18:
            yield center, int(area)


def read_clock(samples, track):
    # The tracked disc supplies a coarse search area. The bright component
    # supplies the centre, independently of the annotation's interpolation.
    times, uv = [], []
    for n, image in samples.items():
        if not 139 <= n <= 181:
            continue
        p = track[SCALE * n + OFFSET] * [34.8, -35] + [16, 728]
        x, y = np.int32(p) - 45
        near = [
            c + [x, y]
            for c, _ in components(image[y : y + 91, x : x + 91], 211, 60, 150)
            if norm(c + [x, y] - p) < 28
        ]
        if len(near) == 1:
            times.append(n)
            uv.append(near[0])
    uv = np.asarray(uv)
    if len(times) < 30:
        raise ValueError("Release motion missing from clock check")
    checks = []
    for offset in range(236, 245):
        xy = np.asarray([track[SCALE * n + offset] for n in times])
        fits = [
            Polynomial.fit(a, b, 1).convert() for a, b in zip(xy.T, uv.T, strict=True)
        ]
        predicted = np.column_stack([p(a) for p, a in zip(fits, xy.T, strict=True)])
        checks.append(
            [
                offset,
                len(times),
                np.sqrt(np.mean(norm(uv - predicted, axis=1) ** 2)),
                *fits[0].coef,
                *fits[1].coef,
            ]
        )
    return np.array(checks)


def measurements(hs, group):
    return np.array(
        [np.r_[n, warp(points, hs[n]).ravel()] for n, *points in FIELD[group]]
    )


def pitch_camera(layout, center, *, from_rays=False):
    # Rectified screen coordinates depend on the crop. Use the pitch marks
    # to project the ground in the same space as the matched disc shadows.
    anchors = np.array(FIELD[layout])
    turf = np.c_[anchors[:, :2], np.zeros(len(anchors))]

    def rays(xyh):
        return cv2.projectPoints(
            np.ascontiguousarray(xyh, dtype=float),
            np.zeros(3),
            -np.asarray(center, dtype=float),
            np.eye(3),
            None,
        )[0][:, 0]

    h, _ = cv2.findHomography(rays(turf), anchors[:, 2:])
    if from_rays:
        return h

    def project(xyh):
        return warp(rays(xyh), h)

    return project


def calibrate(hs, layout="penalty", height=1.6, group="all"):
    players = measurements(hs, "heads")
    checks = measurements(hs, "feet")
    if group == "left":
        players = players[players[:, 0] <= 175]
    elif group == "right":
        players = players[players[:, 0] > 175]
    elif group != "all":
        raise ValueError("Unknown player subset")
    anchors = np.array(FIELD[layout])
    ground = cv2.findHomography(anchors[:, 2:], anchors[:, :2])[0]
    # One view determines a player's height as a fraction of camera
    # height. The reference distance cancels in both ratios.
    ref = np.array([27, 10, -36.0])
    view = pitch_camera(layout, ref)
    sun = sunlight(view, players)
    head_fraction = sites(view, sun, players)[:, 2] / -ref[2]
    stance = checks[::2]
    fraction = sites(view, sun, stance)[:, 2:3] / -ref[2]
    # Approximate verticals through six players. The alternating
    # foot marks stay out of the estimate of camera position.
    top = warp(stance[:, 1:3], ground)
    sole = warp(stance[:, 5:7], ground)
    axis = np.median(top + (sole - top) / fraction, axis=0)
    camera = np.r_[axis, -height / np.median(head_fraction)]
    sun_point = ref[:2] - sun * ref[2]
    light = (sun_point - axis) / -camera[2]
    project = pitch_camera(layout, camera)
    return project, light, camera, sun_point


def save(path, fields, rows):
    with path.open("w", newline="") as out:
        writer = csv.writer(out, lineterminator="\n")
        writer.writerow(fields)
        writer.writerows(rows)


def transforms():
    reg = np.loadtxt(REG, delimiter=",", skiprows=1)
    return {int(row[0]): row[3:].reshape(3, 3) for row in reg}


@lru_cache
def camera(layout="penalty", height=1.6, group="all"):
    return calibrate(transforms(), layout, height, group)


def disc_pair(n, number, recent, h, hint, vertex, *, area_limits=(47, 156)):
    # White shirts and field marks can share a disc's brightness. Require a
    # single moving component within one metre of the annotation.
    x, y = np.int32(hint) - [56, 55]
    crop = np.s_[y : y + 192, x : x + 288]
    target = recent[-1][crop]
    turf = np.median([s[crop] for s in list(recent)[:-1]], axis=0).astype(np.uint8)
    up = cv2.subtract(target, turf)
    bright = cv2.bitwise_and(target, target, mask=cv2.compare(up, 28, cv2.CMP_GE))
    discs = [
        (p + [x, y], a)
        for p, a in components(bright, 200, *area_limits)
        if norm(p + [x, y] - hint) < 35
    ]
    line = [number, n, len(discs)]
    if len(discs) != 1:
        return [*line, *([None] * 11)]
    center, area = discs[0]
    uv = warp(center, h)[0]
    line.extend([*center, area, *uv])
    # A shadow under this sun lies right of the disc, along the line
    # towards the common intersection of the players' shadow rays.
    direction = vertex - uv
    tangent = direction / norm(direction)
    across = np.array([-tangent[1], tangent[0]])
    shadows = []
    for p, shade in components(cv2.subtract(turf, target), 15, 43, 165):
        dim = warp(p + [x, y], h)[0]
        along = (dim - uv) @ tangent
        if 12 < along < 225 and abs((dim - uv) @ across) < 7:
            shadows.append([*(p + [x, y]), shade, *dim])
    line.append(len(shadows))
    return [*line, *(shadows[0] if len(shadows) == 1 else [None] * 5)]


def extract(path, numbers):
    track = passes()
    hs = {}
    reg = []
    clock = {}
    for n, k, recent, (h, count, rms) in frames(path, numbers):
        reg.append([n, count, rms, *h.ravel()])
        hs[n] = h
        if k == 2 and n <= 181:
            clock[n] = recent[-1]
    checks = read_clock(clock, track)
    best = checks[np.argmin(checks[:, 2])]
    if best[0] != OFFSET:
        raise ValueError("Review the USO clock")
    del clock
    view, _, _, sun_point = calibrate(hs)
    vertex = view([[*sun_point, 0]])[0]
    rows = []
    for n, k, recent, (h, _, _) in frames(path, numbers):
        if k and n in exposures(k):
            hint = track[n * SCALE + OFFSET] * best[[4, 6]] + best[[3, 5]]
            rows.append(disc_pair(n, k, recent, h, hint, vertex))
    save(REG, ["frame", "support", "rms", *[f"h{i}" for i in range(9)]], reg)
    save(
        ROOT / "reports/drone-clock.csv",
        ["offset", "count", "rms", "u0", "ux", "v0", "vy"],
        ([int(offset), int(count), *rest] for offset, count, *rest in checks),
    )
    save(
        PAIRS,
        [
            "pass",
            "frame",
            "plates",
            "rawU",
            "rawV",
            "area",
            "u",
            "v",
            "shadows",
            "rawS",
            "rawT",
            "darkArea",
            "s",
            "t",
        ],
        rows,
    )
    camera.cache_clear()


def status(row):
    number, n = row[:2]
    lo, hi = window(int(number))
    if not lo < n < hi:
        return "transfer"
    if row[2] != 1:
        return "missing plate" if not row[2] else "multiple plates"
    if not 65 <= row[5] <= 145:
        return "plate area"
    if row[8] != 1:
        return "missing shadow" if not row[8] else "multiple shadows"
    if not 65 <= row[11] <= 145:
        return "shadow area"
    if str(int(n)) in CLIP["occlusions"]:
        return CLIP["occlusions"][str(int(n))]
    if not np.isfinite(row).all():
        raise ValueError("Missing centroid in a complete pair")
    return "pair"


def sightings(number):
    all_rows = np.genfromtxt(PAIRS, delimiter=",", skip_header=1)
    rows = all_rows[all_rows[:, 0] == number]
    if not np.array_equal(rows[:, 1], list(exposures(number))):
        raise ValueError("Incomplete pass coverage")
    return rows


def paired_frames(number, offset=OFFSET, nominal=False):
    raw = sightings(number)
    lower, upper = CLIP["events"][number - 1]
    split = lower + CLIP["primarySplit"] * (upper - lower)
    ticks = raw[:, 1] * SCALE + offset if nominal else source_ticks(raw[:, 1], offset)
    selected = (
        np.array([status(r) == "pair" for r in raw]) & (ticks > lower) & (ticks < upper)
    )
    pairs = raw[selected][:, [1, 6, 7, 12, 13]]
    return pairs[ticks[selected] <= split], pairs[ticks[selected] > split]


if __name__ == "__main__":
    extract(sys.argv[1], range(1, 7))
