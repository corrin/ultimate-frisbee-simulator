"""Test each recorded pair of runners and O6's contact with the return pass."""

import argparse
import csv
import json
import subprocess
from base64 import b64decode
from pathlib import Path

import ipctk as ipc
import numpy as np
import trimesh

ROOT = Path(__file__).parent


def posed(row):
    # Three emits one Float32 XYZ array per athlete or disc.
    return [
        np.frombuffer(b64decode(s), dtype="<f4").reshape(-1, 3)
        for s in row["positions"]
    ]


def surface_pair(trial):
    pair = posed(trial["clock"][0])
    parts = [
        trimesh.Trimesh(vertices=p, faces=np.reshape(idx, (-1, 3)), process=False)
        for p, idx in zip(pair, trial["faces"], strict=True)
    ]
    both = trimesh.util.concatenate(parts)
    np.testing.assert_array_equal(both.vertices, np.vstack(pair))
    surface = ipc.CollisionMesh(
        np.asfortranarray(both.vertices, dtype=np.float64),
        np.asfortranarray(both.edges_unique, dtype=np.int32),
        np.asfortranarray(both.faces, dtype=np.int32),
    )
    # A player's shirt, hair and fingers belong to one body.
    n, m = map(len, pair)
    surface.can_collide = ipc.make_vertex_patches_filter(np.repeat([0, 1], [n, m]))
    if (
        not surface.can_collide(0, n)
        or surface.can_collide(0, n - 1)
        or surface.can_collide(n, n + m - 1)
    ):
        raise ValueError("Unexpected cross-body filter")
    return surface


def check_motion(surface, prior, here):
    endpoint = ipc.has_intersections(surface, here)
    tight = additive = None
    if prior is not None:
        tight = not ipc.is_step_collision_free(
            surface, prior, here, narrow_phase_ccd=ipc.TightInclusionCCD()
        )
        additive = not ipc.is_step_collision_free(
            surface, prior, here, narrow_phase_ccd=ipc.AdditiveCCD()
        )
    return endpoint, tight, additive


def inspect(trial):
    surface = surface_pair(trial)
    prior = None
    disputed = False
    for tick, step in enumerate(trial["clock"]):
        if abs(step["t"] - tick / trial["hz"]) > 1e-10:
            raise ValueError("Missing step before the contact review")
        here = np.asfortranarray(np.vstack(posed(step)), dtype=np.float64)
        endpoint, tight, additive = check_motion(surface, None if disputed else prior, here)
        last = tick == len(trial["clock"]) - 1
        yield {
            **{
                key: trial[key]
                for key in ["clip", "pass", "frame", "flight", "hz", "policy"]
            },
            "players": " ".join(map(str, trial["ids"])),
            "tick": tick,
            "t": step["t"],
            "circleGap": step["gap"],
            "surfaceGap": step["distance"],
            "three": step["intersect"],
            "ipc": endpoint,
            "tight": tight,
            "additive": additive,
            "triangles": step["faces"],
            "part": step["joint"],
            "opponent": step["other"],
            "stopped": last,
            "contact": " ".join(map(str, trial.get("contact", []))) if last else "",
            "possibleTouch": " ".join(map(str, trial.get("touch", []))) if last else "",
            "ground": trial.get("ground") if last else None,
            "sights": trial["sights"] if last else None,
            "reach": trial["reach"] if last else None,
        }
        prior = here
        disputed = disputed or endpoint or step["intersect"] or tight or additive


def captures(*case):
    with subprocess.Popen(
        ["node", "play/check-airborne-contact.js", *case],
        cwd=ROOT,
        stdout=subprocess.PIPE,
    ) as runner:
        for line in runner.stdout:
            yield from inspect(json.loads(line))
    if runner.returncode:
        raise RuntimeError("Incomplete UFA surface capture")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group()
    group.add_argument(
        "--moving",
        action="store_true",
        help="Review all moving warnings from the four UFA passes",
    )
    group.add_argument("--whole", action="store_true", help="Inspect the scripted pass stops")
    group.add_argument("--cued", action="store_true", help="Inspect selected run-ups and reaches")
    group.add_argument("--registered", action="store_true", help="Inspect camera-timed cuts")
    group.add_argument("--facing", action="store_true", help="Inspect turns suggested by the UFA film")
    group.add_argument("--chase", action="store_true", help="Inspect the midfield camera comparison")
    group.add_argument("--opening", action="store_true", help="Inspect the O12 release trial")
    group.add_argument("--pivot", action="store_true", help="Check D8 and O14 before O10 releases")
    flags = parser.parse_args()
    moving = flags.moving
    args = [f"--{k}" for k, chosen in vars(flags).items() if chosen]
    rows = []
    for row in captures(*args):
        rows.append(row)
        if row["stopped"]:
            print(
                *[
                    row[k]
                    for k in (
                        "clip",
                        "pass",
                        "frame",
                        "flight",
                        "hz",
                        "tick",
                        "surfaceGap",
                        "three",
                        "ipc",
                        "tight",
                        "additive",
                        "part",
                        "opponent",
                    )
                ],
                flush=True,
            )
    if not rows:
        raise ValueError("Incomplete review of UFA starts")
    if moving:
        identity = ("clip", "pass", "frame", "flight", "hz", "policy")
        with (ROOT / "reports/airborne-slices.csv").open(newline="") as stream:
            expected = [
                tuple(r[k] for k in identity)
                for r in csv.DictReader(stream)
                if r["status"] in ("contact", "touch review") and float(r["stopped"]) > 0
            ]
        reviewed = [tuple(str(r[k]) for k in identity) for r in rows if r["stopped"]]
        if reviewed != expected or len(expected) != len(set(expected)):
            raise ValueError("Missing, duplicate or unexpected moving contact")
    path = "reports/body-moving.csv" if moving else "reports/body-clearance.csv"
    if flags.whole:
        path = "reports/whole-contact.csv"
    if flags.cued:
        path = "reports/cued-contact.csv"
    if flags.registered:
        path = "reports/registered-contact.csv"
    if flags.facing:
        path = "reports/facing-contact.csv"
    if flags.chase:
        path = "reports/chase-contact.csv"
    if flags.opening:
        path = "reports/opening-contact.csv"
    if flags.pivot:
        path = "reports/pivot-contact.csv"
    with (ROOT / path).open("w", newline="") as stream:
        output = csv.DictWriter(stream, fieldnames=rows[0], lineterminator="\n")
        output.writeheader()
        output.writerows(rows)
