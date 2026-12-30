"""Compare recorded O9 approaches with paired ProtoMotions runs on the film clock."""

import argparse
from pathlib import Path

import mujoco as mj
import numpy as np
from scipy.ndimage import find_objects, label
from scipy.spatial.transform import Rotation

from sky_hands import LAST, comparison_model, disc_view, gap
from sky_placement import RATE, RELEASE, ROOT, SIGHTS, read
from sky_reach import trial
from sun_flight import save

# SOMA23 maps field (x, y, down) to (-x, y, up). Its anatomical
# retargeter turns the plan view 90 degrees counterclockwise.
FIELD = Rotation.from_matrix([[0., -1., 0.], [-1., 0., 0.], [0., 0., -1.]])
END = SIGHTS["trailingContact"][0]
RESERVED = (434, 438)


def sights():
    return {int(r["video"]): np.array([float(r[c]) for c in ("x", "y", "height")])
            for r in read("sky-camera") if (r["part"], r["lens"], r["sun"])
            == ("head", "fixed", "both")}


def measured(folder, index):
    with np.load(folder / f"reach-{index}.npz") as file:
        track = dict(file)
    with np.load(folder / f"reference-{index}.npz") as file:
        goal = dict(file)
    code = Path(track["motion"].item()).stem
    if code != goal["motion"].item() or not np.isclose(goal["dt"], 1/30):
        raise ValueError("Wrong reference for the sideline pass")
    start = END + 1 - len(goal["gts"])
    if start not in (384, 387, 396, 414, 429, 432, 434, 436):
        raise ValueError(f"Check O9 slice origin {start}")
    np.testing.assert_allclose(track["qvel"][0, :3], goal["gvs"][0, 0], atol=1e-5)
    np.testing.assert_allclose(track["qvel"][0, 6:], goal["dvs"][0], atol=1e-5)
    np.testing.assert_allclose(track["qpos"][0, 7:], goal["dps"][0], atol=1e-5)
    np.testing.assert_allclose(track["qpos"][0, 2], goal["gts"][0, 0, 2], atol=1e-5)
    return code, start, track, goal


def placement(track, goal):
    # The evaluator places each trial at a new XY terrain origin. Undo
    # that one translation. Leave rotation, time and height untouched.
    pos = goal["gts"][0, 0]
    if pos[0] > -30 or pos[1] > -50:
        raise ValueError("Unregistered world trajectory")
    return track["qpos"][0, :2] - pos[:2]


def replay_camera(folder, i, code, first, origin):
    from camera_flight import FILM, field_calibration
    import cv2
    from return_flight import lighting

    _, k, distortion, (r,), (v,) = field_calibration(FILM)
    if np.any(distortion):
        raise ValueError("Expected the rectilinear camera")
    rotation = cv2.Rodrigues(r)[0]
    eye = -rotation.T @ v.ravel()
    _, sun = lighting(2, "fixed", "both")
    camera = FIELD.apply(eye) + np.r_[origin, 0]
    np.savez_compressed(folder / f"camera-{i}.npz", name=code, k=k, camera=camera,
                        basis=FIELD.apply(rotation), ray=FIELD.apply(np.r_[sun, 1]), origin=origin,
                        turn=FIELD.as_matrix(), mark=np.zeros(2), offset=(RELEASE-first)/30)


def desired_pose(goal, step, origin):
    root = goal["gts"][step, 0].astype(float)
    root[:2] += origin
    return np.r_[root, np.roll(goal["grs"][step, 0], 1), goal["dps"][step]]


def head_points(track, origin):
    samples = dict(zip(track["fields"], track["series"].T))
    xy = np.column_stack((samples["headX"], samples["headY"])) + track["qpos"][0, :2] - origin
    return np.column_stack((-xy[:, 1], -xy[:, 0], samples["crown"]))


def speed_window(data, target, heads, start):
    indices = [start, start + 3]
    if indices[-1] not in target or len(data) <= 96:
        return {}
    motion = (heads[96] - heads[0]) / data[96, 0]
    film = (target[start + 3] - target[start]) / (3 * RATE)
    return dict(crownSpeed=np.linalg.norm(motion[:2]), filmSpeed=np.linalg.norm(film[:2]),
                speedGap=np.linalg.norm((motion-film)[:2]))


def airborne(track, start):
    data = dict(zip(track["fields"], track["series"].T))
    t = data["t"]
    spans = find_objects(label((data["sole"] > 0) & (data["other"] == 0))[0])
    spot = (LAST-start)/30
    for s, in spans:
        if not t[s.start] <= spot <= t[s.stop - 1]:
            continue
        up = None if s.start == 0 else start + t[s.start]*30
        down = None if s.stop == len(t) else start + t[s.stop]*30
        return dict(leaves=up, returns=down, timed=bool(
            up and down and SIGHTS["takeoff"][0] <= up <= SIGHTS["takeoff"][1]
            and SIGHTS["landing"][0] <= down <= SIGHTS["landing"][1]))
    return dict(leaves=None, returns=None, timed=False)


def attempts(names, archive=False):
    target = sights()
    arcs = {hz: disc_view(hz) for hz in (120, 240)}
    model = comparison_model(arcs[240])
    summary, locations, clearance = [], [], []
    for group in names:
        folder = ROOT / "artifacts/soma" / group
        count = len(list(folder.glob("reference-*.npz")))
        if count == 0:
            raise ValueError(f"Missing O9 trials for {group}")
        for i in range(count):
            code, start, track, goal = measured(folder, i)
            site = dict(group=group, run=i, motion=code, start=start)
            data = track["series"]
            t = data[:, 0]
            np.testing.assert_allclose(t, np.arange(len(t)) / 960, atol=1e-8, rtol=0)
            stats = trial(track)
            row = dict(**site, through=t[-1], last=start+30*t[-1], full=bool(start+30*t[-1] >= END-1e-4),
                       dt=stats["dt"], rootSpeed=np.linalg.norm(track["qvel"][0, :2]),
                       rootUp=track["qvel"][0, 2], firstSole=data[0, 12],
                       low=stats["low"], nonFoot=bool(data[:, -1].any()), peak=stats["peakHand"],
                       **airborne(track, start))
            error = goal["tracking"]
            if len(error) != len(track["loads"]):
                raise ValueError("Mismatch between O9 test and native scored steps")
            row.update(tracking=error.max(), tracked=bool(error.max() <= .5))
            summary.append(row)
            if code.endswith("-global"):
                continue
            origin = placement(track, goal)
            if archive:
                replay_camera(folder, i, code, start, origin)
            heads = head_points(track, origin)
            row.update(speed_window(data, target, heads, start))
            row["at438"] = (LAST-start)*32 < len(t)
            for n, goal_head in target.items():
                tick = (n-start)*32
                if tick < 0 or tick >= len(t):
                    continue
                x, y, h = heads[tick]
                d = heads[tick] - goal_head
                times = (n-start)*RATE
                step = round(times*960)
                exact = None if step >= len(t) else np.linalg.norm(heads[step] - goal_head)
                locations.append(dict(**site, video=n, reserve=n in RESERVED, time=t[tick],
                                      x=x, y=y, height=h, lateral=np.linalg.norm(d[:2]),
                                      vertical=d[2], error=np.linalg.norm(d), cameraError=exact,
                                      sole=data[tick, 12], reach=data[tick, 10:12].max()))
            for phase, tick in (("reference", LAST-start), ("physical", (LAST-start)*32),
                                ("camera", round((LAST-start)*RATE*960))):
                if phase == "reference":
                    pose = desired_pose(goal, tick, origin)
                elif tick >= len(t):
                    continue
                else:
                    pose = track["qpos"][tick]
                for hz, arc in arcs.items():
                    result = gap(model, pose, np.zeros(2), origin, FIELD, arc)
                    if phase != "reference":
                        np.testing.assert_allclose([result["left"], result["right"]],
                                                   data[tick, 10:12], atol=1e-7, rtol=0)
                    clearance.append(dict(**site, video=LAST, phase=phase, tick=tick, hz=hz,
                                          closest=min(result["gapL"], result["gapR"]), **result))
    return summary, locations, clearance


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("groups", nargs="+")
    parser.add_argument("--archive", action="store_true")
    args = parser.parse_args()
    results = attempts(args.groups, args.archive)
    for report, rows in zip(("sky-runs", "sky-head", "sky-grip"), results):
        save(report, rows)
