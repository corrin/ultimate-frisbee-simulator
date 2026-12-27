"""Q2 sequence 10. Only the three inferred D5 cuts enter the motor task."""
import json
from copy import deepcopy
from pathlib import Path
from tempfile import TemporaryDirectory

import imageio.v2 as imageio
import numpy as np
import torch
from dm_control.locomotion.tasks.go_to_target import GoToTarget
from mocapact.distillation.model import NpmpPolicy
from mocapact.envs.dm_control_wrapper import DmControlWrapper
from mocapact.sb3.utils import load_policy
from stable_baselines3.common.utils import obs_as_tensor

ROOT = Path(".venv/weights/transfer/go_to_target/locomotion_low_level")
DT = .03


@torch.no_grad()
def run(play, movie=None):
    start = play["players"]["D5"]
    origin = np.array(start["xy_m"])
    cuts = {}
    for c in play["decisions"]:
        tick = (c["at_s"] - play["start_s"]) / DT
        if (c["player"] != "D5" or c["intent"] != "cut" or
                abs(tick - round(tick)) > 1e-7 or round(tick) in cuts or
                not play["start_s"] <= c["at_s"] < play["end_s"]):
            raise ValueError(f"Invalid or duplicate D5 cut at {c['at_s']}")
        cuts[round(tick)] = c["target_m"]
    if 0 not in cuts:
        raise ValueError("Missing opening D5 cut")
    env = DmControlWrapper(
        GoToTarget,
        task_kwargs=dict(control_timestep=DT, physics_timestep=.005,
                         walker_spawn_rotation=np.arctan2(*start["velocity_m_s"][::-1]) + np.pi/2,
                         walker_spawn_position=(0., 0.), target_spawn_position=cuts[0] - origin),
        environment_kwargs=dict(random_state=0))
    obs = env.reset()
    p, task = env.physics, env.task
    high = load_policy(str(ROOT), list(obs), device="cpu", seed=0)
    low = NpmpPolicy.load_from_checkpoint(str(ROOT / "low_level_policy.ckpt"),
                                         map_location="cpu").eval()
    p.data.qvel[:2] = start["velocity_m_s"]
    signals = {k: task.observables[k].observation_callable(p) for k in obs}
    rows = []
    feet = set(p.bind(task._walker.ground_contact_geoms).element_id)
    # The final control sample brackets 19.0 s for offline interpolation.
    for i in range(int(np.ceil((play["end_s"] - play["start_s"]) / DT)) + 1):
        elapsed = round(i * DT, 6)
        if i in cuts:
            p.bind(task._target).pos = [*(cuts[i] - origin), 0.]
            p.forward()
            obs = {k: np.asarray(read()).ravel().astype(obs[k].dtype)
                   for k, read in signals.items()}
        contacts = [p.model.id2name(int(f), "geom") or int(f)
                    for c in p.data.contact for f, g in ((c.geom1,c.geom2),(c.geom2,c.geom1))
                    if f in feet and g in task._ground_geomids and c.efc_address >= 0]
        if i == 0 and not {"walker/lfoot", "walker/rfoot"}.issubset(contacts):
            raise RuntimeError("D5's standing start requires both feet on the ground")
        rows.append(dict(t=round(play["start_s"] + elapsed, 6),
                         xy=(origin + p.data.qpos[:2]).tolist(), feet=contacts,
                         qpos=p.data.qpos.tolist(), qvel=p.data.qvel.tolist(),
                         actuator_torque=p.data.qfrc_actuator[6:].tolist()))
        if movie is not None:
            movie.append_data(p.render(camera_id="walker/front_side", width=640, height=480))
        if elapsed >= play["end_s"] - play["start_s"]:
            break
        # MoCapAct transfer/evaluate.py specifies the latent and action bounds.
        z, _ = high.predict(obs, deterministic=True)
        body = obs_as_tensor({k: v.astype(np.float32) for k, v in obs.items()}, "cpu")
        action = low.low_level_policy(body, torch.as_tensor(z.clip(-3, 3)))
        obs, _, done, _ = env.step(action.clamp(-1, 1).numpy())
        if done:
            raise RuntimeError(f"D5 episode terminated at {p.time()} s")
    return rows


if __name__ == "__main__":
    torch.set_num_threads(1)
    play = json.loads(Path("examples/cut.json").read_text())
    alternate = deepcopy(play)
    alternate["decisions"][1]["target_m"] = [47, 32]
    alternate["decisions"] = alternate["decisions"][:2]
    alternate["end_s"] = 15.6
    with TemporaryDirectory(dir="reports") as work:
        video = Path(work) / "d5-cut.mp4"
        motion = Path(work) / "d5-motion.json"
        with imageio.get_writer(video, fps=1/DT, quality=8) as movie:
            trace = run(play, movie)
        changed = run(alternate)
        if trace[:51] != changed[:51] or trace[60]["xy"] == changed[60]["xy"]:
            raise RuntimeError("D5 second-cut isolation failed")
        print("D5 identical through 15.0 s and diverges by 15.3 s")
        motion.write_text(json.dumps(dict(play=play, samples=trace), allow_nan=False))
        for artifact in (motion, video):
            artifact.replace(Path("reports") / artifact.name)
