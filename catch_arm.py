"""Compare a receiver's elbow, wrist and middle knuckle in MyoArm."""

import json
import subprocess
from importlib.metadata import version
from pathlib import Path

import mujoco
import myo_sim
import numpy as np
from scipy.optimize import shgo
from scipy.spatial.distance import cosine

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / "upstream" / "myo_sim"


def hand_bend(model, data, side):
    elbow, hand, knuckle = (data.xanchor[model.joint(f"{joint}_{side}").id]
                            for joint in ("elbow_flexion", "deviation", "mcp3_flexion"))
    return float(np.arccos(np.clip(1 - cosine(hand - elbow, knuckle - hand), -1, 1)))


def arm_range(model, side):
    # Elbow and shoulder motion rotate the whole angle. Finger flexion
    # leaves the centre of the middle knuckle in place.
    data = mujoco.MjData(model)
    joints = [model.joint(f"{joint}_{side}") for joint in ("pro_sup", "deviation", "flexion")]
    coordinates = [joint.qposadr[0] for joint in joints]
    limits = np.asarray([joint.range for joint in joints])

    def bend(pose):
        data.qpos[coordinates] = pose
        mujoco.mj_kinematics(model, data)
        return hand_bend(model, data, side)

    result = shgo(lambda x: -bend(x), limits, n=128, iters=2, sampling_method="sobol")
    if not result.success or not np.isfinite(result.fun) or not np.allclose(-result.fun, bend(result.x)):
        raise ValueError("No wrist comparison for the O9 catch")
    return dict(joints=[joint.name for joint in joints], limits=limits.tolist(),
                pose=result.x.tolist(), bend=-result.fun, degrees=float(np.degrees(-result.fun)),
                rest=bend(np.zeros(3)))


def report():
    if not Path(myo_sim.__file__).resolve().is_relative_to(SOURCE):
        raise ValueError("Use the separate MyoSim checkout in SETUP.md")
    model, _ = myo_sim.load("myoarms")
    arms = {side.upper(): arm_range(model, side) for side in "lr"}
    if not np.isclose(arms["L"]["bend"], arms["R"]["bend"]):
        raise ValueError("The mirrored MyoArm wrists disagree")
    revision = subprocess.check_output(["git", "-C", str(SOURCE), "rev-parse", "HEAD"], text=True)
    return dict(model="myoarms", revision=revision.strip(), units="radians",
                versions={name: version(name) for name in ("myo_sim", "mujoco", "numpy", "scipy")},
                arms=arms)


if __name__ == "__main__":
    (ROOT / "reports" / "catch-arm-range.json").write_text(
        json.dumps(report(), indent=2, allow_nan=False) + "\n", encoding="utf-8", newline="\n")
