"""Compare the two views of O9's jump with the recorded slice and the free runner."""

from functools import lru_cache
from itertools import product

import numpy as np
from numpy.linalg import norm
from scipy.interpolate import make_interp_spline
from scipy.linalg import lstsq

from arc_fit import RATE
from chase_camera import RIGHT
from cross_field import camera_pair
from pass_sightlines import bearings
from reception_clock import clock_range, landmarks, register
from reception_flight import PANS, PLAY, RIGHT_VIEWS, during_pan, rig
from sky_camera import SIGHTS
from sun_flight import save
from track_clock import runners

OBSERVERS = ("soccer", "body7", "rtmw", "vitpose")
CROPS = (-2, 0, 2)
VARIANTS = list(product(OBSERVERS, CROPS))
PARTS = ("Center of Hips", "Left Wrist", "Right Wrist", "Left Ankle", "Right Ankle",
         "Left Shoulder", "Right Shoulder")
VIDEO = np.arange(434, 466)
AIR = ((VIDEO >= SIGHTS["takeoff"][-1]) & (VIDEO < SIGHTS["landing"][0]))
TEST = np.isin(VIDEO, (438, 441))


def runner_check():
    for model in OBSERVERS:
        for row in register([(model, o) for o in CROPS]):
            yield dict(model=model, **row)


@lru_cache
def aligned(side, delay, part):
    frames = VIDEO if side == "right" else 2 * VIDEO + delay
    rows = []
    for m, offset in VARIANTS:
        points = landmarks(side, frames, 9, m, offset, part)
        rows.append(during_pan(frames, points) if side == "high" else points)
    return np.array(rows)


@lru_cache
def pair_sites(source, pan, delay, part):
    high = aligned("high", delay, part)
    right = aligned("right", 0, part)
    return camera_pair(high.reshape(-1, 2), right.reshape(-1, 2),
                       rig(source, pan)).reshape(len(VARIANTS), len(VIDEO), 3)


def arms():
    # Use a common scale for both wrists of every observer. This compares
    # image locations at the range of the player. It cannot measure hand depth.
    lens = rig("lines", 3418)
    depth = np.median(pair_sites("lines", 3418, 2241, "Center of Hips"), axis=0)
    for (field, _), side in zip(lens, ("high", "right"), strict=True):
        readings = np.array(PLAY["wrists"][side])
        frames = readings[:, 0]
        near = (frames - 2241) / 2 if side == "high" else frames
        sites = make_interp_spline(VIDEO, depth, k=1)(near, extrapolate=False)
        if not np.isfinite(sites).all():
            raise ValueError("Missing paired runner near a wrist check")

        def rays(points):
            q = during_pan(frames, points) if side == "high" else points
            return bearings(q, film=field)

        for j, part in enumerate(("Left Wrist", "Right Wrist")):
            centre, manual = rays(readings[:, 1 + 2*j:3 + 2*j])
            distance = norm(sites - centre, axis=1)
            for m, offset in VARIANTS:
                marks = landmarks(side, frames, 9, m, offset, part)
                _, lines = rays(marks)
                errors = distance * norm(np.cross(lines, manual), axis=1)
                for n, gap in zip(frames, errors, strict=True):
                    yield dict(side=side, frame=n, part=part, model=m, offset=offset, miss=gap)


def airborne_cut(hips):
    """Fit free horizontal motion of O9's pelvis, leaving two airborne frames out."""
    t = (VIDEO - 438) * RATE
    fit = np.c_[np.ones(len(t)), t]
    use = AIR & ~TEST
    if not np.isfinite(hips[use]).all():
        raise ValueError("Missing airborne hip marks")
    params, _, rank, _ = lstsq(fit[use], hips[use, :2])
    if rank != 2:
        raise ValueError("No interval to measure O9's cut")
    return params, fit @ params


def cuts():
    # Track samples are separated by three recorded camera frames. The
    # original file and both recorded airborne tag positions stay intact.
    track = runners(2)[:, 8, :2]
    for source, pan, delay in product(RIGHT_VIEWS, PANS, clock_range()):
        variants = pair_sites(source, pan, delay, "Center of Hips")
        for (name, offset), body in zip(VARIANTS, variants, strict=True):
            (site, velocity), path = airborne_cut(body)
            misses = norm(path - body[:, :2], axis=1)
            row = dict(source=source, pan=pan, delay=delay, model=name, offset=offset,
                       x=site[0], y=site[1], vx=velocity[0], vy=velocity[1], speed=norm(velocity),
                       fitMax=max(misses[AIR & ~TEST]))
            for i in np.flatnonzero(TEST):
                n = VIDEO[i]
                tag, remainder = divmod(n - RIGHT["offset"], 3)
                if remainder:
                    raise ValueError("Missing O9 track sample")
                row[f"check{n}"] = misses[i]
                row[f"file{n}"] = norm(body[i, :2] - track[tag])
                row[f"height{n}"] = body[i, 2]
            yield row


def reception():
    for part in PARTS:
        marks = pair_sites("lines", 3418, 2241, part)
        for (model, offset), body in zip(VARIANTS, marks, strict=True):
            for n, (x, y, h) in zip(VIDEO, body, strict=True):
                yield dict(video=n, part=part, model=model, offset=offset, x=x, y=y, height=h)


if __name__ == "__main__":
    save("reception-strides", runner_check())
    save("reception-wrists", arms())
    save("reception-cut", cuts())
    save("reception-landmarks", reception())
