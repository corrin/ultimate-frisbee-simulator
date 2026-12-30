"""Supported approaches to the two UFA cuts with MyoSuite's directional policy."""

import csv
import hashlib
import json
from pathlib import Path

import numpy as np
from chasetag_teacher.directional import DirectionalScene, load_walker, torch_policy
from myosuite.core.hf_io import download_baseline_file
from myosuite.envs.myo.tasks.mimic.tracking.models import (
    GROUND_BODY,
    TOUCH_SENSOR,
    model_cfg,
)

from cut_starts import FIELD_AXES

WEIGHTS = "a3705bdafeff15a5603cafcadc2de5eed110edfdaa981039675b56a2ec79e08d"
FOOT = model_cfg("myofullbody").foot_bodies


def support(scene):
    floor = scene.model.geom(GROUND_BODY).id
    contacts = []
    for contact in scene.data.contact:
        if floor in contact.geom and contact.dist <= 0:
            other = contact.geom2 if floor == contact.geom1 else contact.geom1
            body = scene.model.body(scene.model.geom_bodyid[other]).name
            contacts.append((body, float(contact.dist)))
    names = sorted({p for p, _ in contacts})
    depth = -min((dist for _, dist in contacts), default=0.0)
    if not all(
        np.isfinite(a).all() for a in (scene.data.qpos, scene.data.qvel, scene.data.act)
    ):
        return names, depth, "invalid state"
    if any(p not in FOOT for p in names):
        return names, depth, "non-foot contact"
    if scene.fallen:
        return names, depth, "fall"
    loaded = [
        p
        for p in names
        if np.linalg.norm(scene.data.sensor(f"{TOUCH_SENSOR}_{p}_force").data) > 0
    ]
    return loaded, depth, ""


def approach(scene, policy, case, seed, player, velocity):
    angle = np.arctan2(velocity[1], velocity[0])
    scene.reset(angle, np.random.default_rng(seed))
    best, peak, supported = np.inf, 0.0, 0
    for step in range(301):
        feet, depth, stop = support(scene)
        v = scene.data.qvel[:2].copy()
        if stop:
            break
        peak = max(peak, np.linalg.norm(v))
        if step >= 50 and feet and depth <= 0.010:
            supported += 1
            miss = np.linalg.norm(v - velocity)
            best = min(best, miss)
            if miss <= 0.10:
                break
        if step == 300:
            stop = "no qualifying approach"
            break
        scene.step(policy(scene.obs(angle)))
    vx, vy = v * FIELD_AXES[player]
    return {
        "case": case,
        "seed": seed,
        "start": step / 100,
        "attempts": supported,
        "peak": peak,
        "closest": best if supported else None,
        "feet": " ".join(feet),
        "overlap": depth,
        "vx": vx,
        "vy": vy,
        "stop": stop,
    }


def cut(scene, policy, fixture):
    ((player, start),) = fixture["players"].items()
    origin = scene.data.qpos[:2].copy()
    axes = np.array(FIELD_AXES[player])
    orders = {
        round(100 * (d["at_s"] - fixture["start_s"])): d for d in fixture["decisions"]
    }
    samples = []
    count = round(100 * (fixture["end_s"] - fixture["start_s"]))
    for step in range(count + 1):
        _feet, _depth, stop = support(scene)
        if stop:
            return samples, stop, step
        position = start["xy_m"] + (scene.data.qpos[:2] - origin) * axes
        if step % 10 == 0:
            samples.append((step / 100, *position))
        if step == count:
            return samples, "complete", step
        if step in orders:
            order = orders[step]
            if order["player"] != player or order["intent"] != "cut":
                raise ValueError("Wrong cut order")
            target = order["target_m"]
        to_aim = (target - position) * axes
        scene.step(policy(scene.obs(np.arctan2(to_aim[1], to_aim[0]))))


def trials():
    weights = download_baseline_file(
        "directional/walker_myofullbody.pt",
        revision="7ab693c740a9dd5a812ea5c1d6dcc52e2baa3e9b",
        fallback_to_main=False,
    )
    if weights is None:
        raise FileNotFoundError("Missing MyoSuite directional walker")
    with weights.open("rb") as stream:
        if hashlib.file_digest(stream, "sha256").hexdigest() != WEIGHTS:
            raise ValueError("Wrong U9 walker checkpoint")
    policy = torch_policy(load_walker(weights))
    scene = DirectionalScene()
    if scene.dt != 0.01:
        raise ValueError("Wrong clock for UFA cuts")
    folder = Path("reports/m03")
    rows = []
    paths = []
    for case in ("square", "cut"):
        play = json.loads(Path(f"examples/{case}.json").read_text())
        ((player, start),) = play["players"].items()
        velocity = np.array(start["velocity_m_s"]) * FIELD_AXES[player]
        for seed in range(10):
            row = approach(scene, policy, case, seed, player, velocity)
            steps = None
            if not row["stop"]:
                points, row["stop"], steps = cut(scene, policy, play)
                paths.extend((case, seed, *p) for p in points)
            row["cutSteps"] = steps
            rows.append(row)
            print(case, seed, row["stop"], row["closest"], steps, flush=True)
    with (folder / "directional.csv").open("w", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=rows[0], lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)
    with (folder / "directional-paths.csv").open("w", newline="") as stream:
        writer = csv.writer(stream, lineterminator="\n")
        writer.writerow(["case", "seed", "elapsed", "x", "y"])
        writer.writerows(paths)


if __name__ == "__main__":
    trials()
