"""Check O10's hands through landing on the airborne forehand from 2_5."""

import csv
import json
import subprocess

from body_clearance import ROOT, check_motion, surface_pair
from rim_interval import players


def inspect(stream, hz):
    prior = None
    worst = at = arm = 0
    for tick, line in enumerate(stream):
        step = json.loads(line)
        if step["hz"] != hz or step["tick"] != tick or abs(step["t"] - tick / hz) > 1e-10:
            raise ValueError("Missing O10 jump interval")
        if tick == 0:
            surface = surface_pair(dict(faces=step["faces"], clock=[step]))
            row = {k: v for k, v in step.items() if k not in ("faces", "positions", "tick", "t", "wrist")}
        here = players(step["positions"])
        if any(check_motion(surface, prior, here)):
            raise ValueError(f"O10 hands conflict at {hz} Hz tick {tick}")
        if step["wrist"] > worst:
            worst, at = step["wrist"], step["t"]
        if tick == round(row["release"] * hz) + 1:
            row["releaseStep"] = step["wrist"]
        if step["t"] > row["cue"]:
            arm = max(arm, step["wrist"])
        prior = here
        if step["t"] == row["landing"]:
            return dict(row, intervals=tick, maxWristStep=worst, peakAt=at, maxBidStep=arm)
    raise ValueError("Missing O10 landing")


if __name__ == "__main__":
    with subprocess.Popen(["node", "play/check-jump-hands.js"], cwd=ROOT, text=True,
                          stdout=subprocess.PIPE) as process:
        try:
            rows = [inspect(process.stdout, hz) for hz in (120, 240)]
            if process.stdout.read() or process.wait():
                raise ValueError("Unexpected O10 jump stream")
        except BaseException:
            process.kill()
            raise
    with (ROOT / "reports/jump-hands.csv").open("w", newline="") as out:
        writer = csv.DictWriter(out, fieldnames=list(rows[0]), lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)
    for row in rows:
        print(row["hz"], row["intervals"], row["maxWristStep"])
