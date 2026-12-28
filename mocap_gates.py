"""Benchmark published MoCapAct velocity-control policies on the Ultimate field gates."""

import csv
from pathlib import Path

import numpy as np
import torch
from dm_control.locomotion.tasks.reference_pose import tracking
from mocapact.distillation.model import NpmpPolicy
from mocapact.envs.dm_control_wrapper import DmControlWrapper
from mocapact.sb3.utils import load_policy
from mocapact.tasks.velocity_control import VelocityControl
from stable_baselines3.common.utils import obs_as_tensor

from gate_orders import TRIALS

DT = 0.03
CYCLE = 166


def trial(env, high, low, name, speed, stop):
    obs = env.reset()
    p = env.physics
    origin = p.data.qpos[:2].copy()
    switched = None
    ended = False
    for tick in range(401):
        x, y = p.data.qpos[:2] - origin
        distance = np.hypot(x, y) if name == "radial" else x
        if stop and distance >= 20 and switched is None:
            switched = tick
        back = switched is not None and stop == "backpedal"
        request = speed if switched is None else (2 if back else 0)
        yield dict(
            trial=name,
            t=tick * DT,
            request=request,
            angle=180 if back else 0,
            forward=x,
            side=y,
            height=p.data.qpos[2],
            speed=np.linalg.norm(p.data.qvel[:2]),
            failure="nonfoot" if ended else "",
        )
        if ended or tick == 400 or (not stop and distance >= 40):
            break
        # VelocityControl.task_state encodes the order as speed, sin, cos, elapsed phase.
        phase = ((tick - (switched or 0)) % CYCLE) / CYCLE
        obs["target_obs"] = np.array(
            [request, 0.0, -1.0 if back else 1.0, phase], dtype=obs["target_obs"].dtype
        )
        action, _ = high.predict(obs, deterministic=True)
        if low is not None:
            body = obs_as_tensor(
                {k: v.astype(np.float32) for k, v in obs.items()}, "cpu"
            )
            action = (
                low.low_level_policy(body, torch.as_tensor(action.clip(-3, 3)))
                .clamp(-1, 1)
                .numpy()
            )
        obs, _, ended, _ = env.step(action)


@torch.no_grad()
def main():
    torch.set_num_threads(2)
    for bundle in ("locomotion", "general", "no"):
        weights = (
            Path(".venv/weights/transfer/velocity_control") / f"{bundle}_low_level"
        )
        env = DmControlWrapper(
            VelocityControl,
            arena_size=(1000.0, 1000.0),
            task_kwargs=dict(
                control_timestep=DT,
                physics_timestep=tracking.DEFAULT_PHYSICS_TIMESTEP,
                steps_before_changing_velocity=CYCLE,
            ),
            environment_kwargs=dict(random_state=0, time_limit=13.0),
        )
        try:
            high = load_policy(
                str(weights), list(env.observation_space.spaces), device="cpu", seed=0
            )
            low = (
                None
                if bundle == "no"
                else NpmpPolicy.load_from_checkpoint(
                    str(weights / "low_level_policy.ckpt"), map_location="cpu"
                ).eval()
            )
            rows = []
            for spec in TRIALS:
                run = list(trial(env, high, low, *spec))
                print(
                    bundle,
                    spec[0],
                    run[-1]["t"],
                    run[-1]["forward"],
                    run[-1]["failure"],
                    flush=True,
                )
                rows.extend(run)
            with Path(f"reports/mocap-{bundle}-gates.csv").open("w", newline="") as f:
                writer = csv.DictWriter(f, fieldnames=rows[0])
                writer.writeheader()
                writer.writerows(rows)
        finally:
            env.close()


if __name__ == "__main__":
    main()
