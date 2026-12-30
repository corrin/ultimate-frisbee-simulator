"""Test CMU airborne reaches as motor candidates for O9 on the high pass."""

import argparse
import csv
from pathlib import Path

import numpy as np
import torch
from dm_control.locomotion.mocap import cmu_mocap_data, loader
from dm_control.locomotion.tasks.reference_pose import types, utils
from mocapact.distillation.model import NpmpPolicy
from mocapact.envs import tracking
from scipy.ndimage import find_objects, label

ROOT = Path(__file__).resolve().parent
SEED = 0xC0FFEE
JUMP = ROOT / "reports/sky-clips.csv"
WEIGHTS = ROOT / "data/weights/multiclip_policy"


def receiver(clip, first, last):
    ref = types.ClipCollection(ids=[clip], start_steps=[first], end_steps=[last])
    return tracking.MocapTrackingGymEnv(
        ref, (1, 2, 3, 4, 5),
        task_kwargs={"always_init_at_clip_start": True},
        environment_kwargs={"random_state": SEED},
    )


def selections():
    # The named run, jump and basketball examples test the direct skill
    # choice. The broader search includes all corpus clips with a high COM.
    out = {"124_05", "124_06", "127_21", "127_22", "127_25", "127_26",
           "127_27", "127_28", "143_05", "143_06"}
    for subject, clips in [
        (75, (1, 2, 3, 10, 11, 15)), (16, range(1, 11)),
        (13, (11, 13, 19, 32, 39, 40, 41, 42)), (14, (7, 8, 9)),
    ]:
        out.update(f"{subject:03d}_{clip:02d}" for clip in clips)
    return {"CMU_" + n for n in out}


def floor_check(physics, ground, feet):
    hits = [(c.geom1 + c.geom2 - ground, c.dist) for c in physics.data.contact
            if ground in (c.geom1, c.geom2)]
    sole = min((d for i, d in hits if i in feet), default=None)
    return min((d for _, d in hits), default=None), sole


def markers(physics):
    names = physics.named.data.geom_xpos.axes.row.names
    feet = {i for i, n in enumerate(names) if "foot" in n or "toes" in n}
    return names.index("groundplane"), feet


def shortlist():
    index = ROOT / "upstream/MoCapAct/clip_splits/all_snippets.txt"
    clips = sorted({line.split("-")[0] for line in index.read_text().splitlines()})
    primary = selections()
    reader = loader.HDF5TrajectoryLoader(cmu_mocap_data.get_path_for_cmu(version="2020"))
    env = receiver("CMU_075_02", 0, 129)
    env.reset()
    p, walker = env.physics, env.dm_env.task._walker
    ground, feet = markers(p)
    names = p.named.data.xpos.axes.row.names
    hands = [names.index("walker/" + a + "wrist") for a in "lr"]
    head = names.index("walker/head")
    total = 0
    try:
        for clip in clips:
            data = reader.get_trajectory(clip, zero_out_velocities=False).as_dict()
            high = data["walker/center_of_mass"][:, 2].max() >= 1.21
            if high:
                total += 1
            if clip not in primary and not high:
                continue
            count = len(data["walker/position"])
            support, clear, sites = [], [], []
            for i in range(count):
                frame = {k.removeprefix("walker/"): a[i] for k, a in data.items()}
                utils.set_walker_from_features(p, walker, frame)
                p.forward()
                low, foot = floor_check(p, ground, feet)
                if foot is not None and -.010 <= low < .001 and foot < .001:
                    support.append(i)
                clear.append(low is None)
                sites.append([np.linalg.norm(p.data.qvel[:2]), p.data.xpos[head, 2],
                              p.data.xpos[hands, 2].max()])
            for (s,) in find_objects(label(clear)[0]):
                if s.start == 0 or s.stop == count or s.stop - s.start <= 7:
                    continue
                speed, crown, wrist = np.array(sites[s]).max(axis=0)
                reach = bool(high and crown >= 1.94 and wrist >= 1.95)
                if clip not in primary and not reach:
                    continue
                starts = [i for i in support if 4 <= s.start - i <= 45]
                yield dict(clip=clip, begin=s.start, end=s.stop, count=count,
                           candidates=" ".join(map(str, starts)), speed=sites[s.start][0],
                           peakSpeed=speed, head=crown, wrist=wrist, flight=(s.stop-s.start)*.03,
                           primary=clip in primary, reach=reach)
        print(len(clips), "clips", total, "high centre", flush=True)
    finally:
        env.close()


@torch.no_grad()
def test_reach(clip, first, last, policy, save):
    env = receiver(clip, first, last)
    obs = env.reset()
    p = env.physics
    ground, feet = markers(p)
    names = p.named.data.xpos.axes.row.names
    body = [names.index("walker/" + n) for n in ("root", "head", "lwrist", "rwrist")]
    series = []
    poses = []

    def measure(physics, _):
        low, shoe = floor_check(physics, ground, feet)
        sites = physics.data.xpos[body]
        series.append([physics.data.time, np.nan if low is None else low, shoe is not None,
                       np.linalg.norm(physics.data.qvel[:2]), *sites[0], sites[1, 2],
                       sites[2:, 2].max()])
        if save:
            poses.append(physics.data.qpos.copy())

    measure(p, None)
    env.dm_env.add_extra_hook("after_substep", measure)
    done = False
    state = policy.initial_state(deterministic=True)
    try:
        while not done:
            action, state = policy.predict(obs, state=state, deterministic=True)
            obs, _, done, info = env.step(action)
    finally:
        env.close()
    data = np.asarray(series)
    if not (-.010 <= data[0, 1] < .001 and data[0, 2]):
        raise ValueError(f"Missing foot plant at {clip} frame {first}")
    if save:
        np.savez_compressed(save, qpos=poses, series=data)
    time = data[:, 0]
    spans = [s for (s,) in find_objects(label(np.isnan(data[:, 1]))[0])
             if time[s.start] >= .1 and s.stop < len(time) and data[s.stop, 2]]
    s = max(spans, key=lambda r: r.stop-r.start, default=None)
    return dict(stop=last, through=time[-1], discount=info["discount"],
                startGap=data[0, 1], low=np.nanmin(data[:, 1]), speed=data[0, 3],
                lift=time[s.start] if s else None, air=time[s.stop]-time[s.start] if s else 0,
                travel=np.linalg.norm(data[s.stop, 4:6]-data[s.start, 4:6]) if s else None,
                head=data[:, 7].max(), wrist=data[:, 8].max())


def trials(save):
    with JUMP.open() as f:
        clips = list(csv.DictReader(f))
    if save:
        save.mkdir(parents=True, exist_ok=True)
    for name in ("full", "locomotion"):
        ckpt = WEIGHTS / (name + "_dataset/model/model.ckpt")
        policy = NpmpPolicy.load_from_checkpoint(str(ckpt), map_location="cpu").eval()
        for row in clips:
            clip = row["clip"]
            end = min(int(row["count"])-1, int(row["end"])+44)
            for start in row["candidates"].split():
                path = save / f"{name}-{clip}-{start}-{end}.npz" if save else None
                trial = test_reach(clip, int(start), end, policy, path)
                print(name, clip, start, round(trial["air"], 3), flush=True)
                yield dict(policy=name, clip=clip, begin=row["begin"], start=start, **trial)


def write(path, rows):
    rows = list(rows)
    with path.open("w", newline="") as f:
        out = csv.DictWriter(f, rows[0], lineterminator="\n")
        out.writeheader()
        out.writerows(rows)
    print(path.name, len(rows), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--select", action="store_true")
    parser.add_argument("--save", type=Path)
    args = parser.parse_args()
    torch.set_num_threads(1)
    np.random.seed(SEED)
    torch.manual_seed(SEED)
    if args.select:
        write(JUMP, shortlist())
    else:
        write(ROOT / "reports/sky-mocapact.csv", trials(args.save))
