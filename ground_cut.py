"""Ground support while attempting the Q2 U9 turn with MoCapAct."""

import csv
import json
from copy import copy
from pathlib import Path

import mujoco
import numpy as np
import torch

from d5_cut import run


def support(log, foot_ids, ground_ids):
    def sample(p, action, random_state):
        # Composer splits the step. Solve on a copy at the pre-step pose so
        # contact indices and forces belong to the same simulation instant.
        model, data = p.model, copy(p.data.ptr)
        mujoco.mj_step(model.ptr, data)
        pyramidal = mujoco.mj_isPyramidal(model.ptr)
        feet = []
        for i, contact in enumerate(data.contact):
            if contact.efc_address < 0:
                continue
            ids = {contact.geom1, contact.geom2}
            if not ids & ground_ids or not ids & foot_ids:
                continue
            foot = int(next(iter(ids & foot_ids)))
            name = model.id2name(foot, "geom") or str(foot)
            force = np.empty(6)
            mujoco.mj_contactForce(model.ptr, data, i, force)
            dim = contact.dim
            scaled = force[1:dim] / contact.friction[: dim - 1]
            load = np.linalg.norm(scaled, ord=1 if pyramidal else 2)
            feet.append(
                {
                    "foot": name,
                    "normal": force[0],
                    "load": load,
                    "friction": contact.friction[: dim - 1].tolist(),
                }
            )
        log.append(
            {
                "t": p.time(),
                "cone": "pyramid" if pyramidal else "ellipse",
                "feet": feet,
                "xy": (p.data.qpos[:2] * [1, -1]).tolist(),
                "v": (p.data.qvel[:2] * [1, -1]).tolist(),
                "expected_v": (data.qvel[:2] * [1, -1]).tolist(),
            }
        )

    return sample


def trial(bundle, rotation=False, offset=0, dt=0.005):
    play = json.loads(Path("examples/square.json").read_text())
    player = play["players"]["U9"]
    origin = np.array(player["xy_m"])
    if rotation:
        R = np.array([[0, -1], [1, 0]])
        player["velocity_m_s"] = R @ player["velocity_m_s"]
        for c in play["decisions"]:
            c["target_m"] = origin + R @ (c["target_m"] - origin)
    play["decisions"][1]["at_s"] += offset
    log, failure = [], {}
    run(
        play,
        None,
        bundle,
        failure,
        observe=lambda feet, ground: support(log, feet, set(ground)),
        physics_dt=dt,
    )
    return log, failure


def score(bundle, log, failure, offset=0):
    contacts = [foot for row in log for foot in row["feet"]]
    if not contacts:
        raise ValueError("No foot contacts")
    excess = max(max(f["load"] - f["normal"], -f["normal"]) for f in contacts)
    if excess > 1e-6:
        raise ValueError("Ground force outside configured cone")
    cue = 1.2 + offset
    after = [r for r in log if r["t"] >= cue - 1e-9]
    reverse = next((r["t"] for r in after if r["v"][0] < 0), None)
    return {
        "bundle": bundle,
        "cue": cue,
        "cone": log[0]["cone"],
        "contacts": len(contacts),
        "excess_N": excess,
        "peak_N": max(f["normal"] for f in contacts),
        "feet": " ".join(
            sorted({f["foot"] for f in after[0]["feet"] if f["normal"] > 0})
        )
        if after
        else None,
        "reverse": reverse,
        "fall": failure.get("elapsed_s"),
    }


def sweep():
    for bundle in ("general", "locomotion"):
        reference, failure = trial(bundle)
        rotated, rotated_failure = trial(bundle, rotation=True)
        score(bundle, rotated, rotated_failure)
        delta = max(
            np.linalg.norm(np.array([-x["xy"][1], x["xy"][0]]) - y["xy"])
            for x, y in zip(reference, rotated)
        )
        if len(reference) != len(rotated) or delta > 1e-5:
            raise ValueError("Rotation changed the drill")
        yield dict(
            **score(bundle, reference, failure),
            rotation_error_m=delta,
            shared_steps=None,
            shared_impulse_Ns=None,
        )
        for offset in (-0.03, 0.03):
            log, stop = trial(bundle, offset=offset)
            due = round(min(1.2, 1.2 + offset) / 0.005)
            if log[:due] != reference[:due]:
                raise ValueError("Later U9 command changed earlier support")
            n = min(due, len(log))
            impulse = 0.005 * sum(f["normal"] for r in log[:n] for f in r["feet"])
            yield dict(
                **score(bundle, log, stop, offset),
                rotation_error_m=None,
                shared_steps=n,
                shared_impulse_Ns=impulse,
            )


if __name__ == "__main__":
    torch.set_num_threads(1)
    rows = list(sweep())
    with open("reports/traction.csv", "w", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)
