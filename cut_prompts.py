"""Prepare stock HumEnv tasks for the U9 cut and O9 high pass without film."""

import argparse
from pathlib import Path

import h5py
import numpy as np
from humenv import ALL_TASKS, LOCOMOTION_TASKS, make_humenv
from humenv.rewards import (
    LocomotionReward,
    get_center_of_mass_linvel,
    get_xmat,
    rot2eul,
)
from metamotivo.wrappers.humenvbench import relabel

TASKS = ("move-ego-0-0", *LOCOMOTION_TASKS)
WITH_DIAGONALS = (
    *TASKS,
    *(f"move-ego-{d}-{v}" for d in (-135, -45, 45, 135) for v in (2, 4)),
)
HIGH_PASS = ("jump-2", "raisearms-h-h", "move-ego-0-2-raisearms-h-h")
INFERENCE = ("reward_wr_inference", "reward_inference")
DATA = "data/buffer_inference_500000.hdf5"

MOVES = [LocomotionReward.reward_from_name(task) for task in WITH_DIAGONALS]
SPEEDS = np.array([r.move_speed for r in MOVES])
ANGLES = np.deg2rad([r.move_angle - 90 for r in MOVES])
CARDINAL_TASKS = len(TASKS)


def prompt(chest, heading, speed, available=CARDINAL_TASKS):
    # HumEnv measures its first direction along the chest's negative y axis.
    # Match the pace separately so an oblique aim cannot force a slower task.
    choices = SPEEDS[:available]
    pace = choices[np.argmin(abs(choices - speed))]
    if pace == 0:
        return 0
    bearing = np.arctan2(heading[1], heading[0]) - chest
    return int(
        np.argmax(
            np.where(choices == pace, np.cos(ANGLES[:available] - bearing), -np.inf)
        )
    )


def check_cut_headings(buffer, tasks, rewards):
    """Confirm that U9's movement requests match the scored chest directions."""
    from humenv.env import HumEnv

    with HumEnv() as env:
        for i in np.r_[0:128, len(buffer["action"]) - 128 : len(buffer["action"])]:
            env.reset(
                seed=0,
                options={
                    "qpos": buffer["next_qpos"][i],
                    "qvel": buffer["next_qvel"][i],
                    "ctrl": buffer["action"][i],
                },
            )
            model, data = env.model, env.data
            scored = np.array([r.compute(model, data) for r in MOVES[: len(tasks)]])
            np.testing.assert_allclose(scored, rewards[i], atol=1e-6)
            heading = get_center_of_mass_linvel(model, data)[:2]
            yaw = rot2eul(get_xmat(model, data, "Chest"))[-1]
            for pace in (2, 4):
                chosen = prompt(yaw, heading, pace, len(tasks))
                best = scored[SPEEDS[: len(tasks)] == pace].max()
                np.testing.assert_allclose(scored[chosen], best, atol=1e-8)


def motion_prompts(source, output, workers, diagonals=False, high_pass=False):
    import torch
    from metamotivo.fb_cpr.model import FBcprModel

    torch.set_num_threads(2)
    output.mkdir(exist_ok=True, parents=True)
    trials = WITH_DIAGONALS if diagonals else TASKS
    if high_pass:
        if diagonals or not set(HIGH_PASS) <= set(ALL_TASKS):
            raise ValueError("Expected the HumEnv high pass commands")
        trials = HIGH_PASS
    with h5py.File(source / DATA, "r") as h:
        if h["next_qpos"].shape != (500000, 76):
            raise ValueError("Expected the M-1 inference buffer")
        poses = [h[k][:] for k in ("next_qpos", "next_qvel", "action")]
        tasks = []
        for name in trials:
            path = output / (name + ".npy")
            if not path.is_file():
                env, _ = make_humenv(task=name)
                try:
                    reward = relabel(
                        env,
                        *poses,
                        env.unwrapped.task,
                        max_workers=workers,
                        process_executor=workers > 1,
                    )
                finally:
                    env.close()
                np.save(path, reward)
            column = np.load(path)
            if column.shape != (500000, 1) or not np.isfinite(column).all():
                raise ValueError("Incomplete HumEnv prompt for " + name)
            print(name, len(column), column.max(), flush=True)
            tasks.append(column)
        del poses
        rewards = np.column_stack(tasks)
        if not high_pass:
            check_cut_headings(h, trials, rewards)
        obs = torch.from_numpy(h["next_observation"][:]).float()
    guide = torch.tensor(rewards, dtype=torch.float32)
    model = FBcprModel.load(str(source), device="cpu")
    if diagonals or high_pass:
        output = output / ("diagonals" if diagonals else "high-pass")
        output.mkdir(exist_ok=True)
    for method in INFERENCE:
        ctx = getattr(model, method)(obs, guide)
        if (
            ctx.shape != (len(trials), model.cfg.archi.z_dim)
            or not torch.isfinite(ctx).all()
        ):
            raise ValueError("Invalid movement prompt")
        np.save(output / (method + ".npy"), ctx.cpu().numpy())
        print(method, ctx.shape, flush=True)


if __name__ == "__main__":
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("source", type=Path)
    args.add_argument("output", type=Path)
    args.add_argument("--workers", type=int, default=2)
    scope = args.add_mutually_exclusive_group()
    scope.add_argument("--diagonals", action="store_true")
    scope.add_argument("--high-pass", action="store_true")
    config = args.parse_args()
    motion_prompts(**vars(config))
