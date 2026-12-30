"""Check every possible moving contact during an airborne UFA pass."""

import argparse
import csv
import json
import subprocess

import numpy as np

from body_clearance import ROOT, check_motion, posed, surface_pair


def players(values):
    bodies = posed({"positions": values})
    if len(bodies) != 2 or any(not np.isfinite(p).all() for p in bodies):
        raise ValueError("Invalid moving contact surfaces")
    return np.asfortranarray(np.vstack(bodies), dtype=np.float64)


def inspect(step, hz, tick, faces, surfaces):
    if (hz not in (120, 240) or step["tick"] != tick or not np.isfinite(step["t"])
            or abs(step["t"] - tick / hz) > 1e-10
            or step["pairs"] != 105):
        raise ValueError("Expected 91 player pairs and 14 players against the plate")
    for mesh in step["meshes"]:
        if (type(mesh["id"]) is not int or mesh["id"] not in range(15)
                or mesh["id"] in faces):
            raise ValueError("A surface changed during the UFA play")
        faces[mesh["id"]] = mesh["faces"]
    seen, warnings, rows = set(), [], []
    for hit in step["checks"]:
        ids = tuple(hit["ids"])
        a, b = ids
        if (any(type(i) is not int or i not in faces for i in ids)
                or not (1 <= a <= 14 and (b == 0 or a < b <= 14))
                or type(hit["three"]) is not bool or ids in seen
                or bool(tick) != ("prior" in hit)
                or not np.isfinite(hit["gap"]) or hit["gap"] < 0):
            raise ValueError("Inconsistent player or disc pair")
        seen.add(ids)
        here = players(hit["positions"])
        prior = players(hit["prior"]) if tick else None
        if ids not in surfaces:
            surfaces[ids] = surface_pair(dict(faces=[faces[a], faces[b]], clock=[hit]))
        surface = surfaces[ids]
        if here.shape != (surface.num_vertices, 3) or (tick and prior.shape != here.shape):
            raise ValueError("Incomplete skinned body in pass")
        end, tight, additive = check_motion(surface, prior, here)
        rows.append(dict(tick=tick, a=a, b=b, gap=hit["gap"], partA=hit["partA"],
                         partB=hit["partB"], three=hit["three"],
                         ipc=end, tight=tight, additive=additive))
        if end or tight or additive or hit["three"]:
            warnings.append(dict(ids=[a, b] if b else [a]))
    return dict(tick=tick, pairs=105, checked=len(seen), warnings=warnings), rows


def play(group, clip, number, hz, variant):
    faces, surfaces = {}, {}
    intervals, checks = [], []
    stop = result = None
    with subprocess.Popen(
        ["node", "play/check-sweeps.js", group, str(clip), str(number), str(hz), variant],
        cwd=ROOT, text=True, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
    ) as runner:
        try:
            for line in runner.stdout:
                step = json.loads(line)
                if "summary" in step:
                    result = step
                    break
                if stop is not None:
                    raise ValueError("The play advanced beyond a moving contact")
                tick = len(intervals)
                verdict, detail = inspect(step, hz, tick, faces, surfaces)
                checks.extend(detail)
                circle = step.get("circle", {})
                warnings = verdict["warnings"]
                if warnings:
                    stop = tick
                intervals.append(dict(tick=tick, t=step["t"], total=step["pairs"],
                                      tested=len(detail), warnings=len(warnings),
                                      circle=" ".join(map(str, circle.get("ids", []))),
                                      separation=circle.get("distance")))
                if "stamp" in step:
                    intervals[-1].update(stamp=step["stamp"], events=json.dumps(warnings))
                print(json.dumps(verdict), file=runner.stdin, flush=True)
                if tick % hz == 0:
                    print(group, variant, hz, tick, len(checks), flush=True)
        finally:
            runner.stdin.close()
    if runner.returncode or result is None or not intervals:
        raise RuntimeError("Incomplete airborne contact trial")
    event = result["summary"]["stopAt"]
    last = intervals[-1]["tick"]
    if event is not None and abs(event * hz - last) > 1e-8 or (stop is not None and event is None):
        raise ValueError("The contact event and the reviewed clock disagree")
    return dict(play=[result["summary"]], players=result["players"], clock=result["clock"],
                intervals=intervals, pairs=checks)


def save(stem, tables):
    for tag, rows in tables.items():
        if rows:
            with (ROOT / "reports" / f"{stem}-{tag}.csv").open("w", newline="") as f:
                writer = csv.DictWriter(f, fieldnames=list(rows[0]), lineterminator="\n")
                writer.writeheader()
                writer.writerows(rows)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--group", choices=["opening", "coverage", "wider", "pace", "narrower", "jump", "sky", "chase", "facing", "registered", "whole"],
                        default="opening")
    parser.add_argument("--clip", type=int, default=2)
    parser.add_argument("--number", type=int, default=4)
    parser.add_argument("--hz", type=int, choices=(120, 240), default=120)
    parser.add_argument("--variant", choices=["circles", "surface"], default="surface")
    args = parser.parse_args()
    tables = play(**vars(args))
    save(f"sweep-{args.group}-{args.clip}-{args.number}-{args.hz}-{args.variant}", tables)
    print(tables["play"][0])
