"""Compare O9's arm span and hand locations from the same two UFA cameras."""

from functools import lru_cache

import numpy as np
from numpy.linalg import norm
from scipy.interpolate import make_interp_spline

from camera_flight import field_calibration
from high_hands import address
from reception_body import VIDEO, VARIANTS, aligned
from reception_cut import DELAY, PAN, RELEASE
from reception_flight import RATE, rig
from reception_keypoints import PAIRS
from reception_review import GROUPS, approach
from sun_flight import save

RUNNER = [side + " " + part for side in ("Left", "Right") for part in PAIRS]


def arm_span():
    # Apply Anipose's constant lengths to both arms, both legs and the
    # torso. Leave the gap between the hands free throughout the jump.
    chains = [("Shoulder", "Elbow"), ("Elbow", "Wrist"),
              ("Shoulder", "Hip"), ("Hip", "Knee"), ("Knee", "Ankle")]
    for part in ("Shoulder", "Hip"):
        yield RUNNER.index("Left " + part), RUNNER.index("Right " + part)
    for side in ("Left ", "Right "):
        for a, b in chains:
            yield RUNNER.index(side + a), RUNNER.index(side + b)


@lru_cache
def field_cameras(group):
    from aniposelib.cameras import Camera, CameraGroup

    cameras = []
    for (field, radial), name in zip(rig(GROUPS[group], PAN), ("high", "right"), strict=True):
        _, k, d, (r,), (t,) = field_calibration(field, radial)
        cameras.append(Camera(matrix=k, dist=d.ravel(), rvec=r.ravel(), tvec=t.ravel(),
                              size=[1920, 1080], name=name))
    return CameraGroup(cameras)


def sightings(delay):
    return np.stack([np.stack([aligned(side, offset, part) for part in RUNNER], axis=-2)
                     for side, offset in (("high", delay), ("right", 0))])


def limbs(poses):
    if poses.shape != (len(VIDEO), len(RUNNER), 3) or not np.isfinite(poses).all():
        raise ValueError("Incomplete O9 measurement")
    # Camera coordinates have +Z down. Only the score uses field height.
    return dict(zip(RUNNER, poses.transpose(1, 0, 2) * [1, 1, -1], strict=True))


def compare_arms(group, body):
    t = (VIDEO - RELEASE) * RATE
    main, end, _ = approach(group, 240)
    if end < (438 - RELEASE) * RATE:
        raise ValueError("Incomplete flight before the last wrist check")
    paths = {hand.lower(): make_interp_spline(t, body[hand + " Wrist"], k=1)
             for hand in ("Left", "Right")}
    paths["plate"] = main["plate"]
    span = norm(body["Left Shoulder"] - body["Right Shoulder"], axis=1)
    peak, = np.flatnonzero(VIDEO == 438)
    row = dict(shoulders=span[peak], medianShoulders=np.median(span),
               minShoulders=span.min(), maxShoulders=span.max())
    for side in ("Left", "Right"):
        a, b, c = (body[side + " " + part] for part in ("Shoulder", "Elbow", "Wrist"))
        row["reach" + side] = norm(a[peak] - c[peak])
        row["span" + side] = np.median(norm(a - b, axis=1) + norm(b - c, axis=1))
        row["height" + side] = c[peak, 2]
    return {**row, **address(group, 30, paths, t[0])}


def results():
    tests = sightings(DELAY)
    for group in GROUPS:
        cameras = field_cameras(group)
        for trial, (model, crop) in enumerate(VARIANTS):
            print(group, model, crop, flush=True)
            pair = tests[:, trial]
            direct = cameras.triangulate(pair.reshape(2, -1, 2)).reshape(len(VIDEO), -1, 3)
            steady = cameras.optim_points(pair, direct, constraints=list(arm_span()))
            for method, points in (("direct", direct), ("limbs", steady)):
                yield dict(group=group, delay=DELAY, model=model, crop=crop, method=method,
                           **compare_arms(group, limbs(points)))


if __name__ == "__main__":
    save("reception-arms", list(results()))
