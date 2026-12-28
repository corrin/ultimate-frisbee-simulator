"""Run the M11 reconstruction split frozen in 26129af."""
import csv
from itertools import groupby
import json
from pathlib import Path
import subprocess
import sys

import numpy as np

from infer_cuts import track, ultimate

SKILL = Path("data/reference/SkillCorner")


def football(match, rows):
    path = SKILL / f"data/matches/{match}/{match}_tracking_extrapolated.jsonl"
    wanted = {f for r in rows for f in range(int(r["start_frame"])-5, int(r["end_frame"])+1)}
    frames = {}
    with path.open() as stream:
        for line in stream:
            frame = json.loads(line)
            f = frame["frame"]
            if f in wanted:
                if f in frames:
                    raise ValueError("Duplicate tracking frame")
                frames[f] = frame
            if len(frames) == len(wanted):
                break
    for row in rows:
        start, end, pid = map(int, (row["start_frame"], row["end_frame"], row["player"]))
        points = []
        for f in range(start-5, end+1):
            frame = frames.get(f)
            if not frame or frame["period"] != int(row["period"]):
                break
            if (frame["possession"] or {}).get("player_id") == pid:
                break
            person = [p for p in frame["player_data"] if p["player_id"] == pid]
            if len(person) != 1 or not person[0]["is_detected"]:
                break
            points.append([person[0]["x"], person[0]["y"]])
        if len(points) != 61 or not np.isfinite(np.asarray(points, float)).all():
            print("Excluded incomplete or ineligible track", match, pid, file=sys.stderr)
            continue
        yield dict(match=match, start=start, sport="Football", band=row["band"],
                   people=[track(pid, 0, points[5:])])


def evaluation():
    rev = subprocess.check_output(["git", "-C", SKILL, "rev-parse", "HEAD"], text=True)
    if rev.strip() != "4340d274572876239c154c90bc507a9b3250a656":
        raise ValueError("Wrong SkillCorner revision")
    with open("examples/cut-windows.csv") as stream:
        rows = [r for r in csv.DictReader(stream) if r["split"]=="evaluation"]
    if len(rows)!=21:
        raise ValueError("Unexpected evaluation count")
    for match, cases in groupby(rows,key=lambda r:r["match_or_clip"]):
        yield from football(match,list(cases))
    for clip in range(16,21):
        try:
            history = ultimate(clip,0)
            people = ultimate(clip,5)
            if [(p["id"],p["team"]) for p in history] != [(p["id"],p["team"]) for p in people]:
                raise ValueError("Broken identity")
        except ValueError as error:
            print("Excluded Q2", clip, error, file=sys.stderr)
            continue
        yield dict(match=clip,start=5,band="roster",people=people)


if __name__=="__main__":
    cases = list(evaluation())
    for case in cases:
        print(case["match"],case["band"],len(case["people"]),
              "jump flags",sum(p["jump"] for p in case["people"]),
              "orders",sum(len(p["orders"]) for p in case["people"]),file=sys.stderr)
    json.dump(cases,sys.stdout,allow_nan=False)
