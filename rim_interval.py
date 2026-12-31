"""Review the final interval of O9's reach with the same skinned hand and rim."""

import csv
import json
import sys
import subprocess

import numpy as np

from body_clearance import ROOT, check_motion, posed, surface_pair


def players(values):
    bodies = posed({"positions": values})
    if len(bodies) != 2 or any(not np.isfinite(p).all() for p in bodies):
        raise ValueError("Invalid moving contact surfaces")
    return np.asfortranarray(np.vstack(bodies), dtype=np.float64)


def segments(pair, a, b, pieces):
    q = np.linspace(a, b, pieces + 1)
    for i in range(pieces):
        start, end = map(np.asfortranarray, (q[i], q[i+1]))
        endpoint, tight, additive = check_motion(pair, start, end)
        if endpoint or tight or additive:
            return i, endpoint, tight, additive
    return None


def hand_intervals(hz, tick, faces, palms, rim, disc):
    """Check each hand up to the first disputed O9–disc interval."""
    if hz not in (120, 240) or tick < 1 or len(palms) != 2 or len(disc) != 2:
        raise ValueError("Expected consecutive poses of a moving catch")
    for j, (side, hand) in enumerate(zip(("L", "R"), faces, strict=True)):
        clock = [dict(positions=[pair[j], plate]) for pair, plate in zip(palms, disc, strict=True)]
        a, b = (players(pose["positions"]) for pose in clock)
        surface = surface_pair(dict(faces=[hand, rim], clock=clock))
        if a.shape != b.shape or any(check_motion(surface, None, a)):
            raise ValueError("O9 already touches the plate at the start of the interval")
        for pieces in (1, 8, 16, 32, 64):
            hit = segments(surface, a, b, pieces)
            yield dict(tick=tick, hand=side, pieces=pieces,
                       segment=hit[0] if hit else None,
                       start=(tick - 1 + hit[0] / pieces) / hz if hit else None,
                       end=(tick - 1 + (hit[0] + 1) / pieces) / hz if hit else None,
                       overlap=bool(hit and hit[1]), tight=bool(hit and hit[2]),
                       additive=bool(hit and hit[3]))


def warnings(play):
    if (play["ids"] != [9] or play["touch"] != [9] or play["flight"] != "O12"
            or play["hz"] not in (120, 240)):
        raise ValueError("Expected O9 reaching for O12's pass")
    first, second = play["clock"]
    a, b = players(first["positions"]), players(second["positions"])
    dt = 1 / play["hz"]
    if a.shape != b.shape or not np.isclose(second["t"] - first["t"], dt, rtol=0, atol=1e-10):
        raise ValueError("Nonconsecutive O9 reaches")
    pair = surface_pair(play)
    for pieces in (1, 2, 4, 8, 16, 32):
        hit = segments(pair, a, b, pieces)
        yield dict(group=play["policy"], hz=play["hz"], t=second["t"],
                   gap=second["distance"], pieces=pieces,
                   segment=hit[0] if hit else None,
                   overlap=bool(hit and hit[1]),
                   tight=bool(hit and hit[2]),
                   additive=bool(hit and hit[3]))


def replay(groups):
    with subprocess.Popen(["node", "play/rim-interval.js", *groups],
                          stdout=subprocess.PIPE, text=True, cwd=ROOT) as run:
        for line in run.stdout:
            yield json.loads(line)
    if run.returncode:
        raise RuntimeError("Missing interval of the high pass")


def arrival(play):
    group, hz, tick = play["group"], play["hz"], play["tick"]
    clock = play["clock"]
    path = ROOT / "reports" / f"sweep-{group}-2-4-{hz}-rim-intervals.csv"
    with path.open(newline="") as stream:
        source = list(csv.DictReader(stream))[-2:]
    if (group not in ("broadcast", "broadcast-feet") or play["id"] != 9
            or play["technique"] != "sky" or play["hands"] != "both"
            or [q["tick"] for q in clock] != [tick - 1, tick]
            or [(str(q["tick"]), q["stamp"]) for q in clock] != [(q["tick"], q["stamp"]) for q in source]):
        raise ValueError("Incomplete O9 rim interval")
    for row in hand_intervals(hz, tick, play["faces"], [s["palms"] for s in clock],
                              play["rim"], [s["disc"] for s in clock]):
        side = row["hand"]
        gap = play["leftGap" if side == "L" else "rightGap"]
        if row["pieces"] == 1 and (gap == 0) != row["overlap"]:
            raise ValueError("IPC and the rendered hand disagree")
        yield dict(group=group, hz=hz, gap=gap, **row)


if __name__ == "__main__":
    hands = sys.argv[1:] == ["--hands"]
    data = []
    for play in replay(["--hands"] if hands else ["broadcast", "broadcast-feet", "sky"]):
        rows = list(arrival(play) if hands else warnings(play))
        print(rows[0], [r["pieces"] for r in rows if r["segment"] is None], flush=True)
        data.extend(rows)
    if hands and len(data) != 40:
        raise ValueError("Missing camera fit for the high catch")
    name = "reception-hand-intervals" if hands else "reception-rim-check"
    with (ROOT / "reports" / (name + ".csv")).open("w", newline="") as output:
        table = csv.DictWriter(output, fieldnames=list(data[0]), lineterminator="\n")
        table.writeheader()
        table.writerows(data)
