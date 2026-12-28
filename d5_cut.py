"""Replay sparse cut commands without loading the recording."""
import argparse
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

ROOT = Path(".venv/weights/transfer/go_to_target")
DT = .03


@torch.no_grad()
def run(play, movie, bundle, failure, *, square_start=None, observe=None, physics_dt=.005):
    (player,) = play["players"]
    weights = ROOT / f"{bundle}_low_level"
    start = play["players"][player]
    origin = np.array(start["xy_m"])
    cuts = {}
    for c in play["decisions"]:
        tick = (c["at_s"] - play["start_s"]) / DT
        if (c["player"] != player or c["intent"] != "cut" or
                abs(tick - round(tick)) > 1e-7 or round(tick) in cuts or
                not play["start_s"] <= c["at_s"] < play["end_s"]):
            raise ValueError(f"Invalid or duplicate cut at {c['at_s']}")
        cuts[round(tick)] = c["target_m"]
    if 0 not in cuts:
        raise ValueError("Missing opening cut")
    env = DmControlWrapper(
        GoToTarget,
        task_kwargs=dict(control_timestep=DT, physics_timestep=physics_dt,
                         walker_spawn_rotation=np.arctan2(*start["velocity_m_s"][::-1]) + np.pi/2,
                         walker_spawn_position=(0., 0.), target_spawn_position=cuts[0] - origin),
        environment_kwargs=dict(random_state=0))
    obs = env.reset()
    p, task = env.physics, env.task
    high = load_policy(str(weights), list(obs), device="cpu", seed=0)
    low = NpmpPolicy.load_from_checkpoint(str(weights / "low_level_policy.ckpt"),
                                         map_location="cpu").eval()
    if square_start is None:
        # Frozen M01–02 regression condition. Standing pose with a moving root.
        p.data.qvel[:2] = start["velocity_m_s"]
    else:
        square_start(p, task._walker, start)
    signals = {k: task.observables[k].observation_callable(p) for k in obs}
    rows = []
    feet = set(p.bind(task._walker.ground_contact_geoms).element_id)
    if observe is not None:
        env.add_extra_hook("before_substep", observe(feet, task._ground_geomids))
    # The final control sample brackets the final frame for offline interpolation.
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
        if i == 0 and square_start is None and not {"walker/lfoot", "walker/rfoot"}.issubset(contacts):
            raise RuntimeError("The standing start requires both feet on the ground")
        if i == 0 and square_start is not None:
            if not contacts or any(task._is_disallowed_contact(c) for c in p.data.contact):
                raise RuntimeError("Missing support or non-foot contact at square-cut start")
            if np.linalg.norm(p.data.qvel[:2] - start["velocity_m_s"]) > .10:
                raise RuntimeError("Incompatible square-cut start speed")
        rows.append(dict(t=round(play["start_s"] + elapsed, 6),
                         xy=(origin + p.data.qpos[:2]).tolist(), feet=contacts,
                         qpos=p.data.qpos.tolist(), qvel=p.data.qvel.tolist(),
                         actuator_torque=p.data.qfrc_actuator[6:].tolist()))
        if movie is not None:
            movie.append_data(p.render(camera_id="walker/front_side", width=640, height=480))
        if rows[-1]["t"] >= play["end_s"]:
            break
        # MoCapAct transfer/evaluate.py specifies the latent and action bounds.
        z, _ = high.predict(obs, deterministic=True)
        body = obs_as_tensor({k: v.astype(np.float32) for k, v in obs.items()}, "cpu")
        action = low.low_level_policy(body, torch.as_tensor(z.clip(-3, 3)))
        obs, _, done, _ = env.step(action.clamp(-1, 1).numpy())
        if done:
            impacts = [p.model.id2name(int(g), "geom") or int(g)
                       for c in p.data.contact if task._is_disallowed_contact(c)
                       for g in (c.geom1, c.geom2) if g in task._walker_nonfoot_geomids]
            if not impacts:
                raise RuntimeError(f"{player} episode terminated at {p.time()} s")
            failure.update(elapsed_s=round(p.time(), 6), nonfoot_contact=impacts)
            if movie is not None:
                movie.append_data(p.render(camera_id="walker/front_side", width=640, height=480))
            break
    return rows


def simulate(case, bundle, out, m02):
    play = json.loads(Path(f"examples/{case}.json").read_text())
    stem = f"{case}-{bundle}" if m02 else "d5-motion"
    failure = {}
    with TemporaryDirectory(dir=out) as work:
        video = Path(work) / ("cut-general.mp4" if m02 else "d5-cut.mp4")
        if case == "cut" and (not m02 or bundle == "general"):
            with imageio.get_writer(video, fps=1/DT, quality=8) as movie:
                rows = run(play, movie, bundle, failure)
        else:
            rows = run(play, None, bundle, failure)
        result = dict(play=play, samples=rows)
        if m02 and case == "cut" and bundle == "locomotion":
            if result != json.loads(Path("reports/d5-motion.json").read_text()):
                raise RuntimeError("M01 baseline did not reproduce")
        if failure:
            repeat = {}
            if not m02 or run(play, None, bundle, repeat) != rows or repeat != failure:
                raise RuntimeError(f"Unexpected termination for {stem}")
        if case == "cut":
            alternate = deepcopy(play)
            alternate["decisions"][1]["target_m"] = [47, 32]
            alternate["decisions"] = alternate["decisions"][:2]
            alternate["end_s"] = 15.6
            alternate_failure = {}
            changed = run(alternate, None, bundle, alternate_failure)
            if len(rows) <= 50:
                if changed != rows or alternate_failure != failure:
                    raise RuntimeError("Future D5 aim affected an earlier termination")
                print(bundle, "D5 identical until termination before second aim")
            elif len(changed) <= 60 or len(rows) <= 60 or rows[:51] != changed[:51] or rows[60]["xy"] == changed[60]["xy"]:
                raise RuntimeError("D5 second-cut isolation failed")
            else:
                print(bundle, "D5 identical through 15.0 s and diverges by 15.3 s")
        if m02:
            result.update(bundle=bundle, failure=failure or None)
        motion = Path(work) / f"{stem}.json"
        motion.write_text(json.dumps(result, allow_nan=False))
        if video.exists():
            video.replace(out / video.name)
        motion.replace(out / motion.name)
        print(stem, len(rows), failure or "complete", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--m02", action="store_true")
    torch.set_num_threads(1)
    if parser.parse_args().m02:
        out = Path("reports/m02")
        out.mkdir(exist_ok=True)
        # A failed comparison must not mix fresh runs with older trials.
        with TemporaryDirectory(dir=out) as work:
            batch = Path(work)
            for case in ("cut", "square", "reversal"):
                for bundle in ("locomotion", "general"):
                    simulate(case, bundle, batch, True)
            for artifact in batch.iterdir():
                artifact.replace(out / artifact.name)
    else:
        simulate("cut", "locomotion", Path("reports"), False)
