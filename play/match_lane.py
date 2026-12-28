"""Test the published LAFAN matcher against the passing lane, outside execution."""

import csv
import json
import sys
from argparse import Namespace
from functools import partial
from pathlib import Path
from types import SimpleNamespace

import motion_matching_lafan as lafan
import numpy as np
from kangengine.animation import FootContactModule, MotionMatchingController
from kangengine.animation.matching import make_walking_query
from scipy.spatial.distance import cosine
from scipy.spatial.transform import Rotation

# WalkingFeatures reads joint count and index lookup from the source rig.
JOINTS = ("Hips", "LeftToeBase", "RightToeBase")
LANE = SimpleNamespace(num_joints=JOINTS.__len__, index=JOINTS.index)


def lane_query(current, sample, previous):
    heading = Rotation.from_euler("y", sample["facing"])
    velocity = heading.inv().apply([sample["vx"], 0, sample["vz"]])
    times = np.asarray(current.database.config.trajectory_times)[:, None]
    joints = np.asarray(sample["joints"])
    return current.database.make_query(
        current.motion_index,
        current.time,
        joint_positions=joints,
        joint_velocities=(joints - previous["joints"]) * 60,
        skeleton_tree=LANE,
        reference_position=(sample["x"], 0, sample["z"]),
        reference_rotation_wxyz=heading.as_quat(scalar_first=True),
        trajectory_positions=times * velocity,
        trajectory_directions=np.tile([0, 0, 1], (len(times), 1)),
    )


def match_lane(samples, database, query):
    controller = MotionMatchingController(database, transition_half_life=0.075)
    origin = controller.root_position.copy()
    names = controller.state.skeleton_tree.node_names()
    feet = FootContactModule(
        controller.state.skeleton_tree, database.config.position_joints
    )
    feet.reset(state=controller.state)
    first = samples[0]
    for i, sample in enumerate(samples):
        if abs(sample["t"] - i / 60) > 1e-8:
            raise ValueError("Incomplete 60 Hz lane")
        if i and query == "constant":
            controller.step(
                dt=1 / 60,
                desired_velocity=(sample["vx"], 0, sample["vz"]),
                desired_facing=lafan.target_direction(lafan.CONFIG, sample["facing"]),
            )
        elif i and query == "lane":
            controller.step_with_query(
                dt=1 / 60,
                query_provider=partial(
                    lane_query, sample=sample, previous=samples[i - 1]
                ),
            )
        elif i:
            controller.step_with_query(
                dt=1 / 60,
                query_provider=partial(
                    make_walking_query,
                    desired_velocity=(sample["vx"], 0, sample["vz"]),
                    facing_angle=sample["facing"],
                    half_life=0.2,
                ),
            )
        if i:
            feet.update(state=controller.state, dt=1 / 60, ground_normals=np.eye(3)[1])
        x, _, z = controller.root_position - origin
        joints = controller.state.compute_global_matrices()[:, :3, 3]
        row = dict(
            sample,
            query=query,
            toes="".join(
                side for side, down in zip("LR", feet.contacts, strict=True) if down
            )
            if i
            else None,
            dx=float(x),
            dz=float(z),
            drift=np.hypot(
                x - (sample["x"] - first["x"]), z - (sample["z"] - first["z"])
            ),
            clip=controller.motion_index,
            transitions=controller.transition_count,
        )
        for side in ("Left", "Right"):
            arm, elbow, hand = (
                joints[names.index(side + bone)] for bone in ("Arm", "ForeArm", "Hand")
            )
            row[side] = np.degrees(np.arccos(1 - cosine(elbow - arm, hand - elbow)))
        del row["joints"]
        yield row


if __name__ == "__main__":
    samples = json.loads(sys.stdin.read().lstrip("\ufeff"))
    database = lafan.load_database(Namespace(dataset=Path("upstream/lafan-resolved")))
    results = []
    if {s["id"] for s in samples} != set(range(1, 15)) - {7}:
        raise ValueError("Expected all 13 off-disc players")
    for player in sorted({s["id"] for s in samples}):
        lane = [s for s in samples if s["id"] == player]
        if len(lane) != 109:
            raise ValueError("Expected 1.8 seconds of lane poses")
        for query in ("spring", "constant", "lane"):
            rows = list(match_lane(lane, database, query))
            print(
                player,
                query,
                "p95 drift",
                np.quantile([r["drift"] for r in rows], 0.95),
            )
            results.extend(rows)
    with Path("reports/matched-lane.csv").open("w", newline="") as out:
        writer = csv.DictWriter(out, fieldnames=results[0], lineterminator="\n")
        writer.writeheader()
        writer.writerows(results)
