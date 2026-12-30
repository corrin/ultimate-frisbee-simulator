"""Check O9's actual hand shapes against the high throw at the last clear sighting."""

import argparse
from pathlib import Path

import mujoco as mj
import numpy as np
from scipy.interpolate import make_interp_spline
from scipy.spatial.transform import Rotation

from sky_placement import RATE, RELEASE, ROOT, SIGHTS, read, registration
from sun_flight import save

LAST = 438
FRAME = (LAST - RELEASE) * RATE
SOMA = ROOT / "upstream/ProtoMotions/protomotions/data/assets/mjcf/anatomic_soma.xml"


def disc_view(hz):
    records = [r for r in read("sky-flight") if int(r["hz"]) == hz]
    keys = ["t", "x", "y", "height", "nx", "ny", "nh", "bottom", "radius", "half"]
    arc = np.array([[float(r[k]) for k in keys] for r in records])
    if not np.array_equal(np.arange(len(arc)), [int(r["tick"]) for r in records]):
        raise ValueError("Missing high pass step")
    np.testing.assert_allclose(arc[:, 0], np.arange(len(arc)) / hz, atol=1e-12, rtol=0)
    if not arc[-2, 0] < FRAME <= arc[-1, 0] or np.any(arc[:, -2:] != arc[0, -2:]):
        raise ValueError("Expected the O12 arc through the last sighting")
    return np.r_[make_interp_spline(arc[:, 0], arc[:, 1:-2], k=1)(FRAME), arc[0, -2:]]


def comparison_model(disc):
    # The cylinder is a measurement surface. No contact response or game step
    # runs during this comparison of two independent trajectories.
    spec = mj.MjSpec.from_file(str(SOMA))
    body = spec.worldbody.add_body(name="O12", mocap=True)
    body.add_geom(name="pass", type=mj.mjtGeom.mjGEOM_CYLINDER,
                  size=[*disc[-2:], 0], contype=0, conaffinity=0)
    spec.worldbody.add_geom(name="turf", type=mj.mjtGeom.mjGEOM_PLANE,
                            size=[0, 0, .1], contype=0, conaffinity=0)
    return spec.compile()


def gap(model, pose, datum, relative, turn, disc):
    data = mj.MjData(model)
    x, y, h, nx, ny, nh = disc[:6]
    centre = turn.apply((x - datum[0], y - datum[1], -h)) + np.r_[relative, 0.]
    axis = turn.apply((nx, ny, -nh))
    tilt = Rotation.align_vectors(axis, [0, 0, 1])[0]
    data.qpos[:] = pose
    data.mocap_pos[0] = centre
    data.mocap_quat[0] = np.roll(tilt.as_quat(), 1)
    mj.mj_forward(model, data)

    def separation(a, b):
        return mj.mj_geomDistance(model, data, model.geom(a).id, model.geom(b).id, 100, None)

    def top(name):
        return 2 * data.geom(name).xpos[2] - separation(name, "turf")

    bottom = separation("pass", "turf")
    # The game report samples a 64-sided rim and linearly interpolates between ticks.
    if abs(bottom - disc[6]) > .0001:
        raise ValueError("Inconsistent O12 disc orientation")
    left, right = top("LeftHand"), top("RightHand")
    return dict(rim=bottom, left=left, right=right, below=bottom-max(left, right),
                gapL=separation("LeftHand", "pass"), gapR=separation("RightHand", "pass"))


def aligns(trace, row):
    # Registration uses the same two running sightings for every possible
    # alignment. Inspect complete engine poses, without interpolating joints.
    clock = trace["series"][:, 0]
    begin = (LAST - SIGHTS["takeoff"][0]) * RATE
    start = float(row["earliest433"]) + begin
    end = float(row["latest433"]) + begin
    nominal = float(row["takeoff"]) + (LAST - np.mean(SIGHTS["takeoff"])) * RATE
    if start <= nominal <= end:
        yield "midpoint", int(np.argmin(abs(clock - nominal))), nominal - FRAME
    for tick in np.flatnonzero((clock >= start) & (clock <= end)):
        yield "aligned", int(tick), clock[tick] - FRAME


def hands(folder):
    cameras = {}
    for sight in read("sky-camera"):
        if sight["part"] == "head" and int(sight["video"]) in (426, 432):
            pair = cameras.setdefault((sight["lens"], sight["sun"]), {})
            pair[int(sight["video"])] = np.array([float(sight[c]) for c in ("x", "y")])
    arcs = {hz: disc_view(hz) for hz in (120, 240)}
    model = comparison_model(arcs[240])
    np.testing.assert_equal(arcs[120][-2:], arcs[240][-2:])
    for i, row in enumerate(read("sky-air-soma")):
        if row["timing"] != "True":
            continue
        with np.load(folder / f"reach-{i}.npz") as archive:
            trace = dict(archive)
        if Path(trace["motion"].item()).stem != row["motion"]:
            raise ValueError("Mismatched SOMA jump")
        sample = dict(zip(trace["fields"], trace["series"].T))
        for timing, tick, start in aligns(trace, row):
            for (lens, sun), pair in cameras.items():
                _, turn, finish, mark = registration(trace, row, pair, start)
                origin = trace["qpos"][0, :2] + finish
                for hz, arc in arcs.items():
                    result = gap(model, trace["qpos"][tick], mark, origin, turn, arc)
                    for hand in ("left", "right"):
                        if abs(result[hand] - sample[hand][tick]) > 1e-7:
                            raise ValueError("The archived O9 hand height does not match the pose")
                    yield dict(motion=row["motion"], video=LAST, timing=timing, hz=hz,
                               tick=tick, offset=start, lens=lens, sun=sun, **result)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    save("sky-hands", hands(parser.parse_args().folder))
