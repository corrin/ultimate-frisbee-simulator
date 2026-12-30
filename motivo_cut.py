"""Attempt the two U9 aims with the disc arrival order and Meta Motivo."""

import argparse
import copy
import json
import subprocess
from pathlib import Path

import h5py
import mujoco as mj
import numpy as np
import torch
from humenv.env import HumEnv
from humenv.rewards import (
    get_center_of_mass_linvel,
    get_chest_upright,
    get_xmat,
    get_xpos,
    rot2eul,
)
from metamotivo.fb_cpr.model import FBcprModel
from scipy.spatial.transform import Rotation

from cut_prompts import (
    ANGLES,
    DATA,
    INFERENCE,
    MOVES,
    SPEEDS,
    TASKS,
    WITH_DIAGONALS,
    prompt,
)
from square_frame import u9_field_to_motor

ROOT = Path(__file__).resolve().parent
FOOT = {"L_Ankle", "L_Toe", "R_Ankle", "R_Toe"}
HZ = 30


def turf(model, data):
    load = np.empty(6)
    floor = model.geom("floor").id
    for i, contact in enumerate(data.contact):
        if floor not in contact.geom:
            continue
        other = int(contact.geom.sum()) - floor
        body = model.body(model.geom_bodyid[other]).name
        mj.mj_contactForce(model, data, i, load)
        yield body, float(contact.dist), float(load[0])


def supported_start(env, buffer, incoming):
    speed = np.linalg.norm(incoming)
    diff = abs(np.linalg.norm(buffer["next_qvel"][:, :2], axis=1) - speed)
    for row in np.flatnonzero(diff <= 0.10):
        options = {
            "qpos": buffer["next_qpos"][row],
            "qvel": buffer["next_qvel"][row],
            "ctrl": buffer["action"][row],
        }
        obs, _ = env.reset(seed=0, options=options)
        m, d = env.model, env.data
        stance = list(turf(m, d))
        if (
            get_chest_upright(m, d) < 0.9
            or get_xpos(m, d, "Head")[-1] < MOVES[0].stand_height
            or any(part not in FOOT or gap < -0.010 for part, gap, _ in stance)
            or not any(gap <= 0 and normal > 0.1 for _, gap, normal in stance)
        ):
            continue
        np.testing.assert_allclose(
            obs["proprio"], buffer["next_observation"][row], rtol=1e-5, atol=2e-6
        )
        return {"row": int(row), "contact": stance}, options
    raise ValueError("No supported approach in M-1's inference data")


def field_velocity(rotation, v):
    return rotation.inv().apply([*v[:2], 0])[:2]


def inspect_step(env, action, *, sample=None):
    # HumEnv's 30 Hz observation omits transient contacts. Read each solver
    # load on a duplicate and verify both paths agree before keeping the step.
    clone = copy.copy(env.data)
    clone.ctrl[:] = action
    first_hit = None
    for i in range(env.action_repeat):
        if sample is not None:
            incoming = clone.qvel[:3].copy()
        mj.mj_step(env.model, clone)
        if sample is not None:
            sample(env.model, clone, incoming)
        if i == 0:
            stance = list(turf(env.model, clone))
        if first_hit is None:
            for body, gap, load in turf(env.model, clone):
                if load > 0.1 and body not in FOOT:
                    first_hit = {
                        "step": i + 1,
                        "body": body,
                        "gap_m": gap,
                        "load_N": load,
                    }
                    break
    obs, _, terminated, truncated, _ = env.step(action)
    np.testing.assert_array_equal(clone.qpos, env.data.qpos)
    np.testing.assert_array_equal(clone.qvel, env.data.qvel)
    if terminated or truncated:
        raise ValueError("Unexpected HumEnv task termination")
    return obs, first_hit, stance


def cut_step(env, policy, prompts, motor, obs, rotation, pos, aim=None, control=None):
    chest = rot2eul(get_xmat(env.model, env.data, "Chest"))[-1]
    demand = {}
    if aim is not None:
        motor.stdin.write(json.dumps(pos.tolist() + aim) + "\n")
        motor.stdin.flush()
        request = json.loads(motor.stdout.readline())
        direct = request["dir"]
        heading = rotation.apply([direct["x"], direct["z"], 0])[:2] if direct else None
        index = prompt(chest, heading, request["speed"], len(prompts))
        demand.update(target_m=aim, desired_m_s=request["speed"], dir=direct)
    else:
        index = control
    orientation = Rotation.from_euler("z", chest + ANGLES[index])
    if aim is not None and SPEEDS[index]:
        demand["represented"] = field_velocity(
            rotation, orientation.apply([1, 0, 0])
        ).tolist()
    measured = orientation.inv().apply(get_center_of_mass_linvel(env.model, env.data))
    demand.update(
        task=WITH_DIAGONALS[index],
        along_m_s=float(measured[0]),
        across_m_s=float(measured[1]),
    )
    action = policy.act(
        torch.as_tensor(obs["proprio"][None], dtype=torch.float32),
        prompts[index : index + 1],
        mean=True,
    )
    obs, hit, stance = inspect_step(env, action.detach().cpu().numpy().ravel())
    return obs, hit, stance, demand


def attempt(env, policy, prompts, motor, play=None, initial=None, control=None):
    obs, _ = env.reset(seed=0, options=initial)
    data = env.data
    origin = data.qpos[:2].copy()
    if play:
        (player,) = play["players"].values()
        field_start = np.array(player["xy_m"])
        rotation = u9_field_to_motor(player["velocity_m_s"], data.qvel[:2])
        length = round(HZ * (play["end_s"] - play["start_s"]))
        commands = {
            round(HZ * (d["at_s"] - play["start_s"])): d["target_m"]
            for d in play["decisions"]
        }
    else:
        field_start = np.zeros(2)
        rotation = Rotation.identity()
        length = 165
    samples = []
    hit = None
    aim = None
    for tick in range(length + 1):
        pos = field_start + field_velocity(rotation, data.qpos[:2] - origin)
        sample = {
            "tick": tick,
            "xy_m": pos.tolist(),
            "velocity_m_s": field_velocity(rotation, data.qvel[:2]).tolist(),
            "height_m": float(data.qpos[2]),
        }
        samples.append(sample)
        if tick == length:
            break
        if play and tick in commands:
            aim = commands[tick]
        obs, hit, stance, demand = cut_step(
            env, policy, prompts, motor, obs, rotation, pos, aim, control
        )
        sample.update(demand)
        if tick == 0:
            first_support = stance
        if hit:
            hit["step"] += tick * env.action_repeat
            break
    return {"samples": samples, "hit": hit, "first_support": first_support}


def entry_points(env, source):
    fixtures = {}
    with h5py.File(source / DATA, "r") as buffer:
        for name in ("square", "cut"):
            play = json.loads((ROOT / "examples" / (name + ".json")).read_text())
            (p,) = play["players"].values()
            start, state = supported_start(env, buffer, p["velocity_m_s"])
            print(name, start, flush=True)
            fixtures[name] = play, start, state
    return fixtures


def run(source, output, check=False, diagonals=False):
    env = HumEnv()
    if abs(HZ * env.model.opt.timestep * env.action_repeat - 1) > 1e-12:
        raise ValueError("Expected 30 Hz HumEnv")
    fixtures = entry_points(env, source)
    if check:
        env.close()
        return
    torch.set_num_threads(2)
    policy = FBcprModel.load(str(source), device="cpu")
    tasks = WITH_DIAGONALS if diagonals else TASKS
    if diagonals:
        output = output / "diagonals"
    out = output / "cuts"
    out.mkdir(exist_ok=True, parents=True)
    with subprocess.Popen(
        ["node", "play/cut-aim.js"],
        cwd=ROOT,
        text=True,
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
    ) as motor:
        for method in INFERENCE:
            guide = torch.from_numpy(np.load(output / (method + ".npy")))
            if len(guide) != len(tasks):
                raise ValueError("Wrong set of HumEnv reward prompts")
            for i, task in enumerate(tasks):
                control = attempt(env, policy, guide, motor, control=i)
                (out / (method + "-" + task + ".json")).write_text(
                    json.dumps(control, allow_nan=False)
                )
                print(method, task, len(control["samples"]), control["hit"], flush=True)
            for name, (play, start, state) in fixtures.items():
                result = attempt(env, policy, guide, motor, play=play, initial=state)
                (out / (method + "-" + name + ".json")).write_text(
                    json.dumps(
                        {"play": play, "start": start, **result}, allow_nan=False
                    )
                )
                print(method, name, len(result["samples"]), result["hit"], flush=True)
        motor.stdin.close()
        if motor.wait(timeout=10) != 0:
            raise RuntimeError("Cut aim adapter stopped")
    env.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--starts", action="store_true")
    parser.add_argument("--diagonals", action="store_true")
    args = parser.parse_args()
    run(args.source, args.output, args.starts, args.diagonals)
