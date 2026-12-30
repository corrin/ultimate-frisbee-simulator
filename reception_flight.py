"""Independent broadcast check of the O12 to O9 flight on the near touchline."""

from functools import lru_cache
from itertools import product

import cv2
import numpy as np
from numpy.linalg import norm
from scipy.interpolate import make_interp_spline

from arc_fit import RATE
from camera_flight import FILM, ROOT, camera
from cross_field import FAR, RIGHT, camera_pair
from pass_sightlines import bearings
from reception_camera import PLAY
from reception_clock import clock_range
from opening_sights import throw_sights
from return_flight import CLIP2, observations
from shadow_pass import sunlight
from sun_flight import pitch_positions, save

PITCH = PLAY["field"]
RIGHT_VIEWS = {"feet": FILM, "lines": RIGHT, "pylons": FAR}
PANS = (3418, 3478)
SEQUENCE = PLAY["clip"], PLAY["pass"]


@lru_cache
def registration():
    shots = np.loadtxt(ROOT / "reports/reception-pan.csv", delimiter=",", skiprows=1)
    wanted = [*range(PLAY["first"], PLAY["last"] + 1), 3244, *PANS]
    if (not np.array_equal(shots[:, 0], wanted) or not np.isfinite(shots).all()
            or np.min(shots[:, 1]) < 40):
        raise ValueError("Missing view of the UFA midfield markings")
    return {int(row[0]): row[2:].reshape(3, 3) for row in shots}


def broadcast(frame, marks):
    return cv2.perspectiveTransform(
        np.asarray(marks, dtype=float).reshape(-1, 1, 2), registration()[frame]
    )[:, 0]


def during_pan(frames, marks):
    return np.array([broadcast(n, point)[0] for n, point in zip(frames, marks, strict=True)])


def turf(field, marks, height=0.):
    centre, rays = bearings(marks, False, field)
    if np.any(rays[:, 2] >= 0):
        raise ValueError("Unresolved touchline")
    return (centre + rays * (height - centre[2]) / rays[:, 2, None])[:, :2]


@lru_cache
def rig(right, pan, ties=True):
    reference = RIGHT_VIEWS[right]
    centre = broadcast(pan, PITCH[str(pan)])
    pitch = [*np.c_[PITCH["centre"], centre].tolist(), *PITCH["far"]]
    if ties:
        # A spare disc and a crushed bottle beside the near touchline are
        # stationary in both recordings. Their survey depends on the right lens.
        n, u, v, s, t = np.array(PITCH["ties"]).T
        xy = turf(reference, np.c_[s, t])
        pitch.extend(np.c_[xy, during_pan(n, np.c_[u, v])].tolist())
    high = dict(FILM, field=pitch, calibration={"feet": {}})
    return (high, False), (reference, False)


def checks():
    labels, a, b, c, d = zip(*PITCH["checks"])
    high, right = np.c_[a, b], np.c_[c, d]
    for source, pan, ties in product(RIGHT_VIEWS, PANS, (False, True)):
        pair = rig(source, pan, ties)
        camera, rays = bearings(high, film=pair[0][0])
        points = camera_pair(high, right, pair)
        gap = norm(turf(pair[0][0], high) - turf(pair[1][0], right), axis=1)
        skew = norm(np.cross(points - camera, rays), axis=1)
        line = turf(pair[0][0], PITCH["touch"])[:, 1] - 48.768
        for i, name in enumerate(labels):
            yield dict(source=source, pan=pan, ties=ties, item=name,
                       x=points[i, 0], y=points[i, 1], height=points[i, 2],
                       turfGap=gap[i], highMiss=skew[i], maxLine=max(abs(line)))


@lru_cache
def plates(threshold):
    views = np.loadtxt(ROOT / "reports/reception-rim.csv", delimiter=",", skiprows=1)
    rim = views[views[:, 1] == threshold]
    frames = rim[:, 0].astype(int)
    if not np.array_equal(frames, np.arange(PLAY["first"], PLAY["reference"] + 1)):
        raise ValueError("Missing broadcast exposures on O9's jump")
    return frames, during_pan(frames, rim[:, 2:4])


@lru_cache
def flight(hz):
    disc = np.loadtxt(ROOT / "reports/sky-flight.csv", skiprows=1, delimiter=",")
    sample = disc[disc[:, 0] == hz]
    if (not np.array_equal(sample[:, 1], np.arange(len(sample))) or
            not np.allclose(sample[:, 2], sample[:, 1] / hz) or
            not np.isfinite(sample).all()):
        raise ValueError("Missing O12 flight ticks")
    return make_interp_spline(sample[:, 2], sample[:, 3:6], k=1), sample[-1, 2]


@lru_cache
def lighting(source):
    project, _ = camera(RIGHT_VIEWS[source])
    return project, sunlight(project, np.array(CLIP2["players"], dtype=float))


@lru_cache
def right_throw(source):
    return pitch_positions(*throw_sights(SEQUENCE), RIGHT_VIEWS[source], False, *lighting(source))


@lru_cache
def late_shadows(source):
    light = right_throw(source)
    return dict(zip(light.points, light.midpoint, strict=True))


def disc_check(source, pan, delay, threshold, hz):
    pair = rig(source, pan)
    frames, high = plates(threshold)
    n = (frames - delay) / 2
    tau = (n - PLAY["release"]) * RATE
    simulate, last = flight(hz)
    # Test the unsteered disc until the last saved tick. There is no estimate
    # for an exposure beyond that tick or after a possible reception.
    valid = (tau >= 0) & (tau <= last)
    sites = simulate(tau[valid])
    centre, rays = bearings(high[valid], film=pair[0][0])
    error = norm(np.cross(sites - centre, rays), axis=1)
    tracking = observations(SEQUENCE)
    first, second = np.isin(n, tracking[:, 0]), np.isin(tracking[:, 0], n)
    simultaneous = camera_pair(high[first], tracking[second, 1:3], pair)
    stereo = dict(zip(n[first], simultaneous, strict=True))
    shade = late_shadows(source)
    for i, (f, video) in enumerate(zip(frames[valid], n[valid], strict=True)):
        row = dict(source=source, pan=pan, delay=delay, threshold=threshold, hz=hz,
                   broadcast=f, video=video, t=tau[i], highMiss=error[i])
        if video in stereo:
            point = stereo[video]
            row.update(x=point[0], y=point[1], height=point[2], separation=norm(point - sites[i]),
                       reprojection=norm(np.cross(point - centre, rays[i])))
            if video in shade:
                row.update(shadowGap=norm(point - shade[video]),
                           referenceGap=norm(point - late_shadows("feet")[video]))
        yield row


def flight_checks():
    for keys in product(RIGHT_VIEWS, PANS, clock_range(), (142, 165), (120, 240)):
        yield from disc_check(*keys)


if __name__ == "__main__":
    save("reception-field", checks())
    save("reception-disc", flight_checks())
