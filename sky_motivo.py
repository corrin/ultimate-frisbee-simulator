"""Replay O9's calls through unmodified HumEnv dynamics and Meta Motivo."""

import argparse
import csv
from pathlib import Path

import h5py
import mujoco as mj
import numpy as np
import torch
from humenv.env import HumEnv
from metamotivo.fb_cpr.model import FBcprModel
from scipy.ndimage import find_objects, label

from cut_prompts import DATA, HIGH_PASS, INFERENCE, TASKS
from motivo_cut import FOOT, HZ, ROOT, inspect_step, supported_start, turf
from square_frame import u9_field_to_motor

CUE = 33
RUN = "move-ego-0-4"
LEAP, REACH, CHASE = HIGH_PASS
FIELDS = ("t", "x", "y", "z", "vx", "vy", "vz", "headX", "headY", "crown",
          "left", "right", "sole", "normal", "other", "shoeL", "shoeR")


def approaches(env, source):
    with (ROOT / "reports/sky-play.csv").open() as f, h5py.File(source / DATA) as data:
        for row in csv.DictReader(f):
            if row["jumpAt"] or row["hz"] != "120":
                continue
            x, y, vx, vy = (float(row[k]) for k in ("x", "y", "vx", "vy"))
            entry, options = supported_start(env, data, (vx, vy))
            origin = env.data.qpos[:2].copy()
            rotation = u9_field_to_motor([vx, vy], env.data.qvel[:2])
            yield row["route"], entry["row"], options, rotation, origin, np.array([x, y])


def plans(early):
    if early:
        for cue in range(3, CUE, 3):
            for length in (15, 18, 24, 30):
                for follow in (REACH, CHASE):
                    yield cue, length, follow
    else:
        for length in (0, 4, 8, 12, 15, 18, 24, 30, 42):
            for follow in (REACH, CHASE, RUN):
                yield CUE, length, follow


def jump(env, policy, guide, orders, approach, archive=None):
    route, row, initial, rotation, origin, mark = approach
    obs, _ = env.reset(seed=0, options=initial)
    model = env.model
    floor = model.geom("floor").id
    parts = {}
    for i in np.flatnonzero(model.geom_contype):
        parts[model.body(model.geom_bodyid[i]).name] = int(i)
    head, left, right = (parts[k] for k in ("Head", "L_Hand", "R_Hand"))
    if any(model.geom_type[i] != mj.mjtGeom.mjGEOM_BOX for i in (head, left, right)):
        raise ValueError("Expected HumEnv's box head and hands")
    hip = model.body("Pelvis").id
    samples = []
    poses = []

    def record(m, d, incoming):
        def ground(i):
            return mj.mj_geomDistance(m, d, floor, i, 10, None)

        # A box has the same extent above and below its geom centre.
        def top(i):
            return 2 * d.geom_xpos[i, 2] - ground(i)

        support = list(turf(m, d))
        load = sum(n for b, _, n in support if b in FOOT)
        other = sum(n for b, _, n in support if b not in FOOT)
        samples.append([
            len(samples) * m.opt.timestep, *d.xpos[hip], *incoming,
            *d.geom_xpos[head, :2], top(head), top(left), top(right),
            min(ground(parts[b]) for b in FOOT), load, other,
            d.geom_xpos[parts["L_Ankle"], 2], d.geom_xpos[parts["R_Ankle"], 2],
        ])

    for task in orders:
        if archive is not None:
            poses.append(env.data.qpos.copy())
        state = torch.as_tensor(obs["proprio"][None], dtype=torch.float32)
        action = policy.act(state, guide[task], mean=True).detach().cpu().numpy().ravel()
        obs, hit, _ = inspect_step(env, action, sample=record)
        if hit:
            break
    result = np.array(samples)
    for i in (1, 7):
        xyz = np.column_stack((result[:, i:i+2] - origin, np.zeros(len(result))))
        result[:, i:i+2] = rotation.inv().apply(xyz)[:, :2] + mark
    result[:, 4:6] = rotation.inv().apply(result[:, 4:7])[:, :2]
    if archive is not None:
        np.savez_compressed(archive, series=result, fields=FIELDS, qpos=poses)
    return dict(zip(FIELDS, result.T))


def duration(samples, free, cue):
    times = samples["t"]
    spans = [s for (s,) in find_objects(label(free)[0])
             if 0 < s.start and times[s.start] >= cue and s.stop < len(times)]
    if not spans:
        return None, 0.0
    s = max(spans, key=lambda s: s.stop - s.start)
    return times[s.start], times[s.stop] - times[s.start]


def measure(samples, cue):
    s = samples
    lift, air = duration(s, s["normal"] + s["other"] <= 0.1, cue)
    _, clear = duration(s, (s["sole"] > 0) & (s["other"] <= 0.1), cue)
    # The approach uses O9's projected position. Score the head at the disc
    # independently of the published ground track and of any toe contact.
    near = np.logical_and(s["t"] >= 41 * 1001 / 30000, s["t"] <= 43 * 1001 / 30000)
    shoe = np.minimum(s["shoeL"], s["shoeR"])
    return dict(through=s["t"][-1], nonFoot=bool((s["other"] > 0.1).any()),
                lift=lift, air=air, clear=clear, low=s["sole"].min(),
                sole=s["sole"].max(), shoe=shoe.max(), head=s["crown"].max(),
                hand=np.maximum(s["left"], s["right"]).max(),
                atDisc=max(s["left"][near].max(), s["right"][near].max()) if near.any() else None,
                speed=np.hypot(s["vx"][0], s["vy"][0]))


@torch.no_grad()
def run(source, output, report, save, early):
    if report is None:
        name = "sky-motivo-early" if early else "sky-motivo"
        report = ROOT / "reports" / (name + ".csv")
    torch.set_num_threads(1)
    env = HumEnv()
    if abs(HZ * env.model.opt.timestep * env.action_repeat - 1) > 1e-12:
        raise ValueError("Expected 30 Hz HumEnv")
    policy = FBcprModel.load(str(source), device="cpu")
    starts = list(approaches(env, source))
    if [trial[0] for trial in starts] != ["track", "crown"]:
        raise ValueError("Missing O9 approach")
    if save:
        save.mkdir(parents=True, exist_ok=True)
    rows = []
    for method in INFERENCE:
        guide = {}
        for directory, names in [(output, TASKS), (output / "high-pass", HIGH_PASS)]:
            ctx = torch.from_numpy(np.load(directory / (method + ".npy")))
            if ctx.shape != (len(names), policy.cfg.archi.z_dim):
                raise ValueError("Incomplete set of tasks")
            guide.update({name: ctx[i:i+1] for i, name in enumerate(names)})
        for approach in starts:
            route, row = approach[:2]
            print(method, route, row, flush=True)
            for cue, ticks, follow in plans(early):
                key = f"{method}-{route}-{cue}-{ticks}-{follow}"
                file = save / (key + ".npz") if save else None
                orders = [RUN] * cue + [LEAP] * ticks + [follow] * (81 - cue - ticks)
                samples = jump(env, policy, guide, orders, approach, file)
                result = measure(samples, cue / HZ)
                rows.append(dict(method=method, route=route, start=row, cue=cue, ticks=ticks,
                                 follow=follow, **result))
    env.close()
    with report.open("w", newline="") as f:
        out = csv.DictWriter(f, rows[0], lineterminator="\n")
        out.writeheader()
        out.writerows(rows)
    print(len(rows), "trials", max(r["air"] for r in rows), "s in air")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--report", type=Path)
    parser.add_argument("--early", action="store_true")
    parser.add_argument("--save", type=Path)
    run(**vars(parser.parse_args()))
