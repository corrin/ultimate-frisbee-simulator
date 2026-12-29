"""Run U9's two cut requests through MimicKit's published location task."""

import argparse
import hashlib
import json
import os
import sys
from importlib.metadata import version
from pathlib import Path

import mujoco
import numpy as np
import torch

from square_frame import u9_field_to_motor

ROOT = Path(__file__).resolve().parent
KIT = ROOT / "upstream/MimicKit"
WEIGHTS = ROOT / "upstream/MimicKit_Data/models/amp_location_humanoid_model.pt"
CHARACTER = Path("data/assets/humanoid/humanoid.xml")
MOTIONS = Path("data/datasets/dataset_humanoid_locomotion.yaml")
FEET = {"left_foot", "right_foot"}


def location_task():
    os.environ["TORCH_FORCE_WEIGHTS_ONLY_LOAD"] = "1"
    sys.path.insert(0, str(KIT / "mimickit"))
    import run
    from learning.base_agent import AgentMode

    args = run.load_args(
        [
            "U9",
            "--engine_config",
            str(KIT / "data/engines/newton_engine.yaml"),
            "--env_config",
            str(KIT / "data/envs/amp_location_humanoid_env.yaml"),
            "--agent_config",
            str(KIT / "data/agents/amp_task_humanoid_agent.yaml"),
            "--rand_seed",
            "0",
        ]
    )
    run.disable_torch_compile()
    run.mp_util.init(0, 1, "cpu", None)
    run.set_rand_seed(args)
    env = run.build_env(args, 1, "cpu", False)
    agent = run.build_agent(args, env, "cpu")
    agent.load(str(WEIGHTS))
    agent.eval()
    agent.set_mode(AgentMode.TEST)
    return env, agent


def u9_support(motor):
    # Newton's contact list includes separated pairs within the collision margin.
    solver = motor._solver
    model = solver.mj_model
    if np.count_nonzero(model.geom_bodyid == 0) != 1:
        raise ValueError("U9 needs one ground plane")
    state = motor.get_sim_state()
    state.pre_step_update()
    pose = mujoco.MjData(model)
    solver._update_mjc_data(pose, solver.model, state.raw_state)
    mujoco.mj_forward(model, pose)
    support = []
    for contact in pose.contact:
        bodies = model.geom_bodyid[contact.geom]
        if 0 in bodies and contact.dist <= 0:
            name = model.body(max(bodies)).name
            part = next((f for f in FEET if name.endswith("_" + f)), name)
            support.append({"part": part, "depth_m": -contact.dist})
    return pose, support


def u9_entry(env, incoming, mirror):
    motor, runner = env._engine, env._get_char_id()
    matches = []
    speed = np.linalg.norm(incoming)
    for reset in range(1, 5001):
        env.reset()
        velocity = motor.get_root_vel(runner)[0, :2].numpy().astype(float)
        if abs(np.linalg.norm(velocity) - speed) > 0.10:
            continue
        # Rotate the field around the native start, leaving the athlete untouched.
        to_motor = u9_field_to_motor(incoming, velocity, mirror=mirror)
        pose, support = u9_support(motor)
        error = np.linalg.norm(to_motor.inv().apply(pose.qvel[:3])[:2] - incoming)
        matches.append(
            {
                "reset": reset,
                "motion": env._motion_ids.item(),
                "offset_s": env._motion_time_offsets.item(),
                "speed_m_s": np.linalg.norm(velocity),
                "origin_error_m_s": error,
                "support": support,
            }
        )
        if (
            support
            and all(s["part"] in FEET and s["depth_m"] <= 0.010 for s in support)
            and error <= 0.10
        ):
            return to_motor, matches
    raise ValueError("No supported U9 entry in 5,000 native resets")


def attempt_aim(env, agent, aim):
    # Only the current mock aim enters the published egocentric task observation.
    env._tar_pos[0, :2] = torch.as_tensor(aim)
    action, _ = agent._decide_action(env._compute_obs(), {})
    _, _, terminal, _ = env.step(action)
    return terminal.item()


def cut(env, agent, initial, commands, duration, mirror):
    motor, runner = env._engine, env._get_char_id()
    names = motor.get_obj_body_names(runner)
    if not FEET.issubset(names) or motor.get_timestep() != 1 / 30:
        raise ValueError("Unexpected U9 character or control rate")
    rotation, matches = u9_entry(env, initial["velocity_m_s"], mirror)
    native = motor.get_root_pos(runner)[0].numpy().copy()
    origin = np.array(initial["xy_m"])
    samples = []
    done = 0
    for tick in range(duration + 1):
        pose, support = u9_support(motor)
        position = rotation.inv().apply(pose.qpos[:3] - native)[:2] + origin
        v = motor.get_root_vel(runner)[0].numpy()
        forces = motor.get_ground_contact_forces(runner)[0].numpy()
        loads = {
            n: f.tolist()
            for n, f in zip(names, forces, strict=True)
            if np.any(np.abs(f) > 0.1)
        }
        if tick == 0:
            entry = {"qpos": pose.qpos.tolist(), "qvel": pose.qvel.tolist()}
        if tick in commands:
            target = np.array(commands[tick])
            aim = rotation.apply([*(target - origin), 0.0])[:2] + native[:2]
        samples.append(
            {
                "tick": tick,
                "xy_m": position.tolist(),
                "z_m": float(pose.qpos[2]),
                "velocity_m_s": rotation.inv().apply(v)[:2].tolist(),
                "origin_velocity_m_s": rotation.inv().apply(pose.qvel[:3])[:2].tolist(),
                "support": support,
                "ground_N": loads,
                "done": done,
                "target_m": target.tolist(),
            }
        )
        if done or tick == duration:
            break
        done = attempt_aim(env, agent, aim)
    return {"entry": entry, "speed_matches": matches, "samples": samples}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--straight",
        action="store_true",
        help="Same start and first distance, straight ahead",
    )
    parser.add_argument(
        "--mirror", action="store_true", help="Reflect U9 about the initial direction"
    )
    option = parser.parse_args()
    if option.mirror and option.straight:
        parser.error("The straight control has no change in aim")
    os.chdir(ROOT / ".venv/mimickit/probe")
    for asset in (CHARACTER, MOTIONS):
        if asset.read_bytes() != (KIT / asset).read_bytes():
            raise ValueError(f"Use the upstream version of {asset}")
    fixture = json.loads((ROOT / "examples/square.json").read_text())
    commands = {
        round(30 * (c["at_s"] - fixture["start_s"])): c["target_m"]
        for c in fixture["decisions"]
    }
    duration = round(30 * (fixture["end_s"] - fixture["start_s"]))
    initial = fixture["players"]["U9"]
    if option.straight:
        velocity = np.array(initial["velocity_m_s"])
        start = np.array(initial["xy_m"])
        distance = np.linalg.norm(commands[0] - start)
        commands = {0: start + distance * velocity / np.linalg.norm(velocity)}
    env, agent = location_task()
    with torch.no_grad():
        result = cut(env, agent, initial, commands, duration, option.mirror)
    result["mirrored"] = option.mirror
    selected = result["speed_matches"][-1]
    selected["file"] = env._motion_lib.get_motion_file(selected["motion"])
    result["seed"] = 0
    result["versions"] = {
        p: version(p)
        for p in (
            "torch",
            "newton",
            "mujoco",
            "mujoco-warp",
            "warp-lang",
            "numpy",
            "scipy",
        )
    }
    result["sha256"] = {
        p.name: hashlib.sha256(p.read_bytes()).hexdigest()
        for p in (WEIGHTS, CHARACTER, MOTIONS, Path(selected["file"]))
    }
    path = (
        ROOT
        / "reports/m03"
        / ("amp-straight.json" if option.straight else "amp-location.json")
    )
    if option.mirror:
        path = ROOT / "reports/m03/amp-mirror.json"
    path.write_text(json.dumps(result, indent=2, allow_nan=False) + "\n")
    print(selected, result["samples"][-1])


if __name__ == "__main__":
    main()
