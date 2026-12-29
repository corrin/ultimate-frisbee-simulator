"""Replay sparse cut commands without loading the recording."""

import argparse
import json
from copy import deepcopy
from pathlib import Path
from tempfile import TemporaryDirectory

import imageio.v2 as imageio
import numpy as np
import torch
from dm_control.locomotion.mocap import cmu_mocap_data, loader
from dm_control.locomotion.tasks.go_to_target import GoToTarget
from dm_control.locomotion.tasks.reference_pose import utils
from dm_control.utils import transformations
from mocapact.distillation.model import NpmpPolicy
from mocapact.envs.dm_control_wrapper import DmControlWrapper
from mocapact.sb3.utils import load_policy
from stable_baselines3.common.utils import obs_as_tensor

from cut_starts import FIELD_AXES, STARTS

ROOT = Path(".venv/weights/transfer/go_to_target")
DT = 0.03


def set_cut_start(physics, task, start, clip_id, frame):
    source = loader.HDF5TrajectoryLoader(
        cmu_mocap_data.get_path_for_cmu(version="2020")
    )
    clip = source.get_trajectory(clip_id).as_dict()
    sample = {k.removeprefix("walker/"): v[frame] for k, v in clip.items()}
    pose, velocity = utils.get_qpos_qvel_from_features(sample)
    vx, vy = start["velocity_m_s"]
    yaw = np.arctan2(vy, vx) - np.arctan2(velocity[1], velocity[0])
    utils.set_walker(
        physics,
        task._walker,
        pose,
        velocity,
        offset=[-pose[0], -pose[1], 0],
        rotation_shift=transformations.euler_to_quat([0, 0, yaw]),
    )
    physics.forward()
    if any(
        c.dist < -0.01
        for c in physics.data.contact
        if c.geom1 in task._ground_geomids or c.geom2 in task._ground_geomids
    ):
        raise ValueError("Excessive initial floor overlap")


@torch.no_grad()
def run(play, movie, bundle, failure, *, entry=None, observe=None, physics_dt=0.005):
    (player,) = play["players"]
    weights = ROOT / f"{bundle}_low_level"
    start = play["players"][player]
    origin = np.array(start["xy_m"])
    axes = np.array(FIELD_AXES[player])
    start = {**start, "velocity_m_s": start["velocity_m_s"] * axes}
    cuts = {}
    for c in play["decisions"]:
        tick = (c["at_s"] - play["start_s"]) / DT
        if (
            c["player"] != player
            or c["intent"] != "cut"
            or abs(tick - round(tick)) > 1e-7
            or round(tick) in cuts
            or not play["start_s"] <= c["at_s"] < play["end_s"]
        ):
            raise ValueError(f"Invalid or duplicate cut at {c['at_s']}")
        cuts[round(tick)] = c["target_m"]
    if 0 not in cuts:
        raise ValueError("Missing opening cut")
    env = DmControlWrapper(
        GoToTarget,
        task_kwargs={
            "control_timestep": DT,
            "physics_timestep": physics_dt,
            "walker_spawn_rotation": np.arctan2(*start["velocity_m_s"][::-1])
            + np.pi / 2,
            "walker_spawn_position": (0.0, 0.0),
            "target_spawn_position": (cuts[0] - origin) * axes,
        },
        environment_kwargs={"random_state": 0},
    )
    obs = env.reset()
    p, task = env.physics, env.task
    high = load_policy(str(weights), list(obs), device="cpu", seed=0)
    low = NpmpPolicy.load_from_checkpoint(
        str(weights / "low_level_policy.ckpt"), map_location="cpu"
    ).eval()
    set_cut_start(p, task, start, *(entry or STARTS[player]))
    signals = {k: task.observables[k].observation_callable(p) for k in obs}
    rows = []
    feet = set(p.bind(task._walker.ground_contact_geoms).element_id)
    if observe is not None:
        env.add_extra_hook("before_substep", observe(feet, task._ground_geomids))
    # The final control sample brackets the final frame for offline interpolation.
    for i in range(int(np.ceil((play["end_s"] - play["start_s"]) / DT)) + 1):
        elapsed = round(i * DT, 6)
        if i in cuts:
            p.bind(task._target).pos = [*((cuts[i] - origin) * axes), 0.0]
            p.forward()
            obs = {
                k: np.asarray(read()).ravel().astype(obs[k].dtype)
                for k, read in signals.items()
            }
        contacts = [
            p.model.id2name(int(f), "geom") or int(f)
            for c in p.data.contact
            for f, g in ((c.geom1, c.geom2), (c.geom2, c.geom1))
            if f in feet
            and g in task._ground_geomids
            and c.efc_address >= 0
            and c.dist <= 0
        ]
        if i == 0:
            if not contacts or any(
                task._is_disallowed_contact(c) for c in p.data.contact
            ):
                raise RuntimeError("Missing support or non-foot contact at cut start")
            if not np.linalg.norm(p.data.qvel[:2] - start["velocity_m_s"]) <= 0.10:
                raise RuntimeError("Incompatible cut start speed")
        rows.append(
            {
                "t": round(play["start_s"] + elapsed, 6),
                "xy": (origin + p.data.qpos[:2] * axes).tolist(),
                "feet": contacts,
                "qpos": p.data.qpos.tolist(),
                "qvel": p.data.qvel.tolist(),
                "actuator_torque": p.data.qfrc_actuator[6:].tolist(),
            }
        )
        if movie is not None:
            movie.append_data(
                p.render(camera_id="walker/front_side", width=640, height=480)
            )
        if rows[-1]["t"] >= play["end_s"]:
            break
        # MoCapAct transfer/evaluate.py specifies the latent and action bounds.
        z, _ = high.predict(obs, deterministic=True)
        body = obs_as_tensor({k: v.astype(np.float32) for k, v in obs.items()}, "cpu")
        action = low.low_level_policy(body, torch.as_tensor(z.clip(-3, 3)))
        obs, _, done, _ = env.step(action.clamp(-1, 1).numpy())
        if done:
            impacts = [
                p.model.id2name(int(g), "geom") or int(g)
                for c in p.data.contact
                if task._is_disallowed_contact(c)
                for g in (c.geom1, c.geom2)
                if g in task._walker_nonfoot_geomids
            ]
            if not impacts:
                raise RuntimeError(f"{player} episode terminated at {p.time()} s")
            failure.update(elapsed_s=round(p.time(), 6), nonfoot_contact=impacts)
            if movie is not None:
                movie.append_data(
                    p.render(camera_id="walker/front_side", width=640, height=480)
                )
            break
    return rows


def simulate(case, bundle, out, m02):
    play = json.loads(Path(f"examples/{case}.json").read_text())
    stem = f"{case}-{bundle}" if m02 else "d5-motion"
    failure = {}
    with TemporaryDirectory(dir=out) as work:
        video = Path(work) / ("cut-general.mp4" if m02 else "d5-cut.mp4")
        if case == "cut" and (not m02 or bundle == "general"):
            with imageio.get_writer(video, fps=1 / DT, quality=8) as movie:
                rows = run(play, movie, bundle, failure)
        else:
            rows = run(play, None, bundle, failure)
        (player,) = play["players"]
        result = {
            "play": play,
            "samples": rows,
            "entry": list(STARTS[player]),
            "axes": list(FIELD_AXES[player]),
            "bundle": bundle,
            "failure": failure or None,
        }
        if (
            m02
            and case == "cut"
            and bundle == "locomotion"
            and result != json.loads(Path("reports/d5-motion.json").read_text())
        ):
            raise RuntimeError("M01 baseline did not reproduce")
        if failure:
            repeat = {}
            if run(play, None, bundle, repeat) != rows or repeat != failure:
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
            elif (
                len(changed) <= 60
                or len(rows) <= 60
                or rows[:51] != changed[:51]
                or rows[60]["xy"] == changed[60]["xy"]
            ):
                raise RuntimeError("D5 second-cut isolation failed")
            else:
                print(bundle, "D5 identical through 15.0 s and diverges by 15.3 s")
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
