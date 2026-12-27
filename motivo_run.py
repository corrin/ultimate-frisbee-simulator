"""Render a Meta Motivo run and stop in HumEnv. Requires ffmpeg on PATH."""
import csv
import subprocess
from pathlib import Path

import mujoco
import numpy as np
import torch
from humenv.env import HumEnv
from humenv.rewards import LocomotionReward
from metamotivo.fb_cpr.model import FBcprModel

WEIGHTS = Path(".venv/weights")


def infer(env, model):
    with np.load(WEIGHTS / "sample.npz") as data:
        tasks = [LocomotionReward(move_speed=v) for v in (6, 0)]
        rewards = []
        for q, v, a in zip(data["next_qpos"], data["next_qvel"], data["action"], strict=True):
            env.set_physics(q, v, a)
            rewards.append([task.compute(env.model, env.data) for task in tasks])
        return model.reward_wr_inference(
            torch.from_numpy(data["next_observation"]), torch.tensor(rewards, dtype=torch.float32)
        )


@torch.inference_mode()
def run():
    torch.set_num_threads(2)
    model = FBcprModel.load(str(WEIGHTS), device="cpu")
    env = HumEnv(render_width=960, render_height=540)
    camera = mujoco.MjvCamera()
    mujoco.mjv_defaultCamera(camera)
    camera.azimuth = 100
    camera.elevation = -9
    camera.distance = 3.3
    env.camera = camera
    fps = round(1 / (env.model.opt.timestep * env.action_repeat))
    args = ["ffmpeg", "-loglevel", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24",
            "-s", "960x540", "-r", str(fps), "-i", "-", "-c:v", "libx264", "-crf", "17",
            "-movflags", "+faststart", "-pix_fmt", "yuv420p", "Athlete.mp4"]
    try:
        context = infer(env, model)
        obs, _ = env.reset(seed=0)
        with open("reports/motivo.csv", "w", newline="") as out, subprocess.Popen(args, stdin=subprocess.PIPE) as encoder:
            writer = csv.writer(out)
            writer.writerow(["seconds", "intent", "pelvis_x_m", "pelvis_y_m", "pelvis_z_m"])
            for frame in range(8 * fps + 1):
                stop = int(frame >= 5 * fps)
                writer.writerow([frame/fps, "stand" if stop else "run", *env.data.qpos[:3]])
                if frame == 8 * fps:
                    break
                camera.lookat[:] = [*env.data.qpos[:2], 0.95]
                encoder.stdin.write(env.render().tobytes())
                state = torch.tensor(obs["proprio"][None], dtype=torch.float32)
                action = model.act(state, context[stop:stop+1], mean=True)
                obs, *_ = env.step(action.numpy().ravel())
        if encoder.returncode:
            raise RuntimeError("ffmpeg could not encode Athlete.mp4")
    finally:
        env.close()


if __name__ == "__main__":
    run()
