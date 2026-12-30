"""Review the final interval of O9's reach with the same skinned hand and rim."""

import json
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


if __name__ == "__main__":
    import csv

    data = []
    for play in replay(["broadcast", "broadcast-feet", "sky"]):
        rows = list(warnings(play))
        print(rows[0], [r["pieces"] for r in rows if r["segment"] is None], flush=True)
        data.extend(rows)
    with (ROOT / "reports/reception-rim-check.csv").open("w", newline="") as output:
        table = csv.DictWriter(output, fieldnames=list(data[0]), lineterminator="\n")
        table.writeheader()
        table.writerows(data)
