"""Run the Ultimate sprint and stopping gates on Meta Motivo S-1."""

import csv
from pathlib import Path

import numpy as np
import torch
from humenv.env import HumEnv
from humenv.rewards import LocomotionReward
from metamotivo.fb_cpr.model import FBcprModel

from motivo_run import WEIGHTS
from gate_orders import TRIALS

TASKS = [(speed, 0) for speed in (0, 4, 5.83, 6.31, 6.79, 8.7)] + [(2, 180)]


def contexts(env, model):
    tasks = [LocomotionReward(move_speed=s, move_angle=a) for s, a in TASKS]
    with np.load(WEIGHTS / "sample.npz") as data:
        rewards = []
        for q, v, a in zip(
            data["next_qpos"], data["next_qvel"], data["action"], strict=True
        ):
            env.set_physics(q, v, a)
            rewards.append([task.compute(env.model, env.data) for task in tasks])
        z = model.reward_wr_inference(
            torch.from_numpy(data["next_observation"]),
            torch.tensor(rewards, dtype=torch.float32),
        )
    return dict(zip(TASKS, z.split(1), strict=True))


def trial(env, model, commands, name, speed, stop):
    obs, _ = env.reset(seed=0)
    if np.any(env.data.qvel):
        raise ValueError("Expected stationary start")
    hz = round(1 / (env.model.opt.timestep * env.action_repeat))
    order = (speed, 0)
    ended = False
    for tick in range(12 * hz + 1):
        x, y, h = env.data.qpos[:3]
        vx, vy = env.data.qvel[:2]
        distance = np.hypot(x, y) if name == "radial" else -y
        if stop and distance >= 20:
            order = (0, 0) if stop == "stand" else (2, 180)
        contacts = [
            env.model.body(env.model.geom_bodyid[max(c.geom1, c.geom2)]).name
            for c in env.data.contact
            if min(c.geom1, c.geom2) == 0 and c.efc_address >= 0
        ]
        impact = next(
            (b for b in contacts if b not in {"L_Ankle", "L_Toe", "R_Ankle", "R_Toe"}),
            "",
        )
        reason = impact or ("terminated" if ended else "")
        if not np.isfinite([x, y, h, vx, vy]).all():
            raise ValueError("Nonfinite posture")
        yield dict(
            trial=name,
            t=tick / hz,
            request=order[0],
            angle=order[1],
            forward=-y,
            side=x,
            height=h,
            speed=np.hypot(vx, vy),
            failure=reason,
        )
        if reason or tick == 12 * hz or (not stop and distance >= 40):
            break
        state = torch.tensor(obs["proprio"][None], dtype=torch.float32)
        action = model.act(state, commands[order], mean=True)
        obs, _, terminated, truncated, _ = env.step(action.numpy().ravel())
        ended = terminated or truncated


@torch.inference_mode()
def main():
    torch.set_num_threads(2)
    model = FBcprModel.load(str(WEIGHTS), device="cpu")
    env = HumEnv()
    try:
        commands = contexts(env, model)
        rows = []
        for spec in TRIALS:
            run = list(trial(env, model, commands, *spec))
            print(spec, run[-1], flush=True)
            rows.extend(run)
        with Path("reports/motivo-gates.csv").open("w", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=rows[0])
            writer.writeheader()
            writer.writerows(rows)
    finally:
        env.close()


if __name__ == "__main__":
    main()
