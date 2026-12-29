"""Compare U9's two aims with the EA Motion VAE position controller."""

import csv
import hashlib
import json
import sys
from importlib.metadata import version
from pathlib import Path

import gym
import numpy as np
import torch

from square_frame import u9_field_to_motor

ROOT = Path(__file__).resolve().parent
EA = ROOT / "upstream/character-motion-vaes"
CONTROLLER = EA / "vae_motion/models/con_TargetEnv-v0.safetensors"
MOTION = EA / "vae_motion/models/posevae_c1_e6_l32.safetensors"


def native_approach(env, actor, incoming, duration, unit, mirror):
    obs = env.reset()
    speed = np.linalg.norm(incoming)
    for tick in range(1, env.max_timestep - duration):
        before = env.root_xz[0].double().numpy().copy()
        obs, _, terminal, _ = env.step(actor(obs))
        if terminal.item():
            break
        velocity = (env.root_xz[0].double().numpy() - before) * env.data_fps * unit
        toe = env.history[0, 0, env.foot_z_ind].numpy() * unit
        if (
            abs(np.linalg.norm(velocity) - speed) <= 0.10
            and -0.01 <= min(toe) <= env.contact_threshold * unit
        ):
            return tick, u9_field_to_motor(incoming, velocity, mirror=mirror), velocity
    return None


def aim(env, actor, point):
    # Reassert the current U9 request after automatic retargeting within two feet.
    env.reset_target(location=point)
    obs = torch.cat(env.get_observation_components(), dim=1)
    _, _, terminal, _ = env.step(actor(obs))
    if terminal.item():
        raise ValueError("Premature end of the U9 episode")


@torch.no_grad()
def run_u9(seed, mirror=False):
    sys.path.insert(0, str(EA))
    from environments.mocap_envs import FOOT2METER
    from vae_motion.models import load_model, read_config

    torch.manual_seed(seed)
    torch.set_num_threads(1)
    actor = load_model(str(CONTROLLER), "cpu").eval().actor
    env = gym.make(
        "TargetEnv-v0",
        num_parallel=1,
        device="cpu",
        pose_vae_path=str(MOTION),
        rendered=False,
        frame_skip=read_config(str(CONTROLLER)).get("frame_skip", 1),
    ).unwrapped
    if env.frame_skip != 1 or env.data_fps != 30:
        raise ValueError("Unexpected control frequency for U9")
    env.seed(seed)
    fixture = json.loads((ROOT / "examples/square.json").read_text())
    start = fixture["players"]["U9"]
    origin = np.array(start["xy_m"])
    duration = round(30 * (fixture["end_s"] - fixture["start_s"]))
    commands = {
        round(30 * (c["at_s"] - fixture["start_s"])): c["target_m"]
        for c in fixture["decisions"]
    }
    approach = native_approach(
        env, actor, start["velocity_m_s"], duration, FOOT2METER, mirror
    )
    if approach is None:
        env.close()
        return None
    entry, rotation, v = approach
    initial = env.root_xz[0].double().numpy().copy()
    last = initial
    history = []
    for tick in range(duration + 1):
        r = env.root_xz[0].double().numpy().copy()
        if tick:
            v = (r - last) * 30 * FOOT2METER
        pos = origin + rotation.inv().apply([*((r - initial) * FOOT2METER), 0])[:2]
        if tick in commands:
            target = commands[tick]
            point = initial + rotation.apply([*(target - origin), 0])[:2] / FOOT2METER
        history.append(
            {
                "tick": tick,
                "target_m": target,
                "xy_m": pos.tolist(),
                "velocity_m_s": rotation.inv().apply([*v, 0])[:2].tolist(),
                "toe_z_m": (env.history[0, 0, env.foot_z_ind] * FOOT2METER).tolist(),
                "slide_m": (env.calc_foot_slide()[0] * FOOT2METER).tolist(),
            }
        )
        last = r
        if tick < duration:
            aim(env, actor, point)
    env.close()
    return {
        "seed": seed,
        "mirrored": mirror,
        "entry_tick": entry,
        "samples": history,
        "sha256": {
            f.name: hashlib.sha256(f.read_bytes()).hexdigest()
            for f in (CONTROLLER, MOTION, EA / "environments/pose0.npy")
        },
        "versions": {
            p: version(p)
            for p in ("torch", "numpy", "gym", "pybullet", "scipy", "safetensors")
        },
    }


if __name__ == "__main__":
    out = ROOT / "reports/m03"
    for mirror in (False, True):
        trial = run_u9(0, mirror)
        if trial is None:
            raise ValueError("Missing primary U9 approach")
        path = out / ("mvae-mirror.json" if mirror else "mvae.json")
        path.write_text(json.dumps(trial, allow_nan=False, indent=2) + "\n")
        print(trial["entry_tick"], trial["samples"][0], trial["samples"][-1])
    with (out / "mvae-starts.csv").open("w", newline="") as stream:
        writer = csv.writer(stream, lineterminator="\n")
        writer.writerow(
            ["seed", "entry_tick", "tick", "x", "y", "vx", "vy", "low_toe_m"]
        )
        for seed in range(32):
            run = run_u9(seed)
            if run is None:
                writer.writerow([seed] + [""] * 7)
                continue
            for sample in run["samples"][::3]:
                writer.writerow(
                    [
                        seed,
                        run["entry_tick"],
                        sample["tick"],
                        *sample["xy_m"],
                        *sample["velocity_m_s"],
                        min(sample["toe_z_m"]),
                    ]
                )
