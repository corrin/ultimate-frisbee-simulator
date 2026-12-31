"""Static O9 receiving postures in MyoSim's two-arm model, solved with Mink."""

import csv
from importlib.metadata import version

import mink
import mujoco
import myo_sim
import numpy as np
from scipy.spatial.distance import cosine

from catch_arm import ROOT, hand_bend

# DiscPhysics radius and half-height in metres. The station plane is
# 40 cm in front of the player. MyoArm faces -Y with the left side at +X.
RADIUS = 0.1365
HALF_HEIGHT = 0.013
SIDES = "lr"


def palm_axis(model, data, side):
    wrist = data.body(f"thirdmc_{side}").xmat.reshape(3, 3)
    mcp = model.joint(f"mcp3_flexion_{side}").id
    pip = model.joint(f"pm3_flexion_{side}").id
    normal = np.cross(data.xaxis[mcp], data.xanchor[pip] - data.xanchor[mcp])
    return wrist.T @ (normal / np.linalg.norm(normal))


def bid(station, side):
    # Treat the middle knuckle as the point of purchase. This tests
    # posture at a requested point, with no disc body or impact force.
    centre = np.array([float(station["side"]), -0.4, float(station["height"])])
    sign = 1 if side == "l" else -1
    if station["technique"] == "pancake":
        return centre + [0, RADIUS / 4, sign * HALF_HEIGHT], [0, 0, -sign]
    if station["technique"] == "sky":
        return centre + [sign * RADIUS, 0, 0], [0, -1, 0]
    if station["technique"] == "scoop":
        return centre + [sign * RADIUS, 0, 0], [0, 0, 1]
    if station["technique"] == "rim":
        return centre + [-sign * RADIUS, 0, 0], [0, 0, 1]
    raise ValueError("Missing MyoArm target for the catch")


def avoidance(model):
    # The upstream filter for eligible pairs can omit explicit MuJoCo
    # contacts. Check all contacts from mj_forward after solving.
    available = {i for i in range(model.ngeom) if model.geom_contype[i] or model.geom_conaffinity[i]}
    arms = [sorted(available.intersection(mink.get_subtree_geom_ids(model, model.body("humerus_" + s).id)))
            for s in "rl"]
    other = sorted(available.difference(*arms))
    return mink.CollisionAvoidanceLimit(model, geom_pairs=[
        (arms[0], arms[1]), (arms[0], other), (arms[1], other)
    ])


def target(name, kind, goal):
    task = mink.FrameTask(name, kind, position_cost=1.0, orientation_cost=0.0, lm_damping=1.0)
    task.set_target(mink.SE3.from_translation(np.asarray(goal)))
    return task


def solve(model, start, tasks, constraints, limits):
    config = mink.Configuration(model, start)
    for i in range(60):
        increment = mink.solve_ik(config, tasks, 0.01, solver="daqp", constraints=constraints,
                                  safety_break=True, limits=limits)
        config.integrate_inplace(increment, 0.01)
        if np.linalg.norm(increment) < 1e-6:
            break
    config.check_limits(safety_break=True)
    mujoco.mj_forward(model, config.data)
    return config, i + 1


def trials(stations):
    model, rest = myo_sim.load("myoarms")
    if (model.nv, model.neq, model.npair) != (76, 22, 33):
        raise ValueError("Unexpected two-arm model")
    mujoco.mj_forward(model, rest)
    axes = {s: palm_axis(model, rest, s) for s in SIDES}
    equality = mink.EqualityConstraintTask(model, cost=1.0)
    # Arm degrees of freedom 0–17 precede each hand's 20 finger coordinates.
    fingers = mink.DofFreezingTask(model, dof_indices=[i for i in range(model.nv) if i % 38 >= 18])
    constraints = [equality, fingers]
    limits = [mink.ConfigurationLimit(model)]
    avoid = avoidance(model)
    # Index tip targets are the starting reach in myoArmReachFixed-v0,
    # mirrored for a two-handed reception.
    prepared = [target("IFtip_" + s, "site", [x, -0.245, 1.405])
                for s, x in zip(SIDES, (0.175, -0.175))]
    ready, _ = solve(model, None, prepared, constraints, limits)
    for opening in ("rest", "ready", "above"):
        for collision in (False, True):
            start = ready.q.copy() if opening == "ready" else None
            for station in sorted(stations, key=lambda r: r["name"] != "high"):
                tasks, requests = [], {}
                for side in SIDES:
                    if station["hands"] not in ("both", side.upper()):
                        continue
                    goal, normal = bid(station, side)
                    axis = mink.AxisAlignTask(f"thirdmc_{side}", "body", axis=axes[side],
                                              cost=RADIUS, lm_damping=1.0)
                    axis.set_target(np.array(normal, dtype=float))
                    tasks.extend([target(f"3proxph_{side}", "body", goal), axis])
                    requests[side] = goal, normal
                config, count = solve(model, start, tasks, constraints, limits + ([avoid] if collision else []))
                if opening == "above" and station["name"] == "high":
                    start = config.q.copy()
                data = config.data
                contacts = list(data.contact)
                nearest = min(contacts, key=lambda r: r.dist, default=None)
                bodies = "" if nearest is None else " ".join(
                    model.geom(i).name for i in (nearest.geom1, nearest.geom2))
                for side, (goal, normal) in requests.items():
                    knuckle = data.xanchor[model.joint(f"mcp3_flexion_{side}").id]
                    actual = data.body(f"thirdmc_{side}").xmat.reshape(3, 3) @ axes[side]
                    angle = np.arccos(np.clip(1 - cosine(actual, normal), -1, 1))
                    yield dict(opening=opening, avoidance=collision, name=station["name"],
                               hand=side.upper(), steps=count, x=goal[0], y=goal[1], z=goal[2],
                               gap=np.linalg.norm(knuckle - goal), palmDegrees=np.degrees(angle),
                               wristDegrees=np.degrees(hand_bend(model, data, side)),
                               coupling=np.max(np.abs(equality.compute_error(config))),
                               contacts=len(contacts), bodies=bodies,
                               separation=None if nearest is None else nearest.dist)


def report():
    with (ROOT / "reports" / "catch-rim-play.csv").open(newline="") as stream:
        stations = [row for row in csv.DictReader(stream) if row["hz"] == "240" and row["id"] == "9"]
    if len(stations) != 6 or len({q["name"] for q in stations}) != 6:
        raise ValueError("Incomplete O9 receiving stations")
    rows = list(trials(stations))
    if len(rows) != 54 or not all(np.isfinite(r["gap"] + r["palmDegrees"] + r["wristDegrees"]) for r in rows):
        raise ValueError("Incomplete MyoArm posture comparison")
    with (ROOT / "reports" / "catch-postures.csv").open("w", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=list(rows[0]), lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)
    print({package: version(package) for package in ("myo_sim", "mujoco", "mink", "qpsolvers", "daqp")})


if __name__ == "__main__":
    report()
