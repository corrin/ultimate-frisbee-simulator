"""Compare O9's high catches against the same wrist marks in both cameras."""

from itertools import product
import json
import subprocess
import sys

import numpy as np
from numpy.linalg import norm
from scipy.interpolate import make_interp_spline

from reception_cut import RELEASE
from reception_flight import RATE, ROOT
from reception_review import GROUPS, table, wrist_errors
from sun_flight import save


def score(row, poses):
    group, hz = row["group"], int(row["hz"])
    identity = {k: row[k] for k in ("group", "grip", "bank", "hz")}
    frames = [p for p in poses if all(p[k] == v for k, v in identity.items())]
    t = np.array([float(p["t"]) for p in frames])
    if not len(t) or not np.allclose(t, np.arange(round(1.1*hz), int(row["tick"])) / hz,
                                     atol=1e-10, rtol=0):
        raise ValueError("Incomplete O9 jump before the first warning")
    through = (438 - RELEASE) * RATE
    if row.get("fault") or t[-1] < through:
        return dict(**identity, blocked=row.get("fault") or "Early stop")
    tracks = {}
    for key in ("left", "right", "plate"):
        xyz = [[float(p[key + axis]) for axis in ("X", "Y", "Height")] for p in frames]
        tracks[key] = make_interp_spline(t, xyz, k=1)
    return dict(**identity, blocked="", **address(group, hz, tracks, t[0]))


def address(group, hz, tracks, first):
    """Both wrists and the disc at the last shared sighting before the grab."""
    through = (438 - RELEASE) * RATE
    checks = list(wrist_errors(group, hz, tracks, through))
    if len(checks) != 9 or min(q["t"] for q in checks) < first:
        raise ValueError("Wrist outside the jump")
    left, right, disc = (tracks[k](through) for k in ("left", "right", "plate"))
    result = dict(wrists=norm(left-right), left=norm(left-disc),
                  right=norm(right-disc), marks=2*len(checks))
    values = []
    for camera in ("high", "right"):
        for hand in ("left", "right"):
            gaps = [q[hand] for q in checks if q["camera"] == camera]
            result[camera + hand.title()] = max(gaps)
            values.extend(gaps)
    result.update(peak=max(values), median=np.median(values), rms=np.sqrt(np.mean(np.square(values))))
    return result


def comparison():
    trials, poses = table("high-hands"), table("high-hand-poses")
    expected = set(product(GROUPS, ("edges", "paired", "parallel"), ("false", "true"), (120, 240)))
    if len(trials) != len(expected) or {
            (r["group"], r["grip"], r["bank"], int(r["hz"])) for r in trials} != expected:
        raise ValueError("Missing high catch comparison")
    return [score(r, poses) for r in trials]


def orders(option):
    # Score only the photographed approach, ending before possible contact.
    # Keep both clocks and camera solutions for every instruction.
    with subprocess.Popen(["node", "play/check-high-hands.js", option],
                          stdout=subprocess.PIPE, text=True, cwd=ROOT) as run:
        for i, line in enumerate(run.stdout):
            test = json.loads(line)
            trial = test["summary"]
            result = score(trial, test["clock"])
            if i % 32 == 0:
                print(i, trial["aim"], trial["lead"], trial["turn"], flush=True)
            yield {**trial, **result}
    if run.returncode:
        raise RuntimeError("Incomplete comparison of O9 approach orders")


if __name__ == "__main__":
    if sys.argv[1:] in (["--orders"], ["--pincers"]):
        rows = list(orders(sys.argv[1]))
        if len(rows) != 480:
            raise ValueError("Expected all the O12 crossing times")
        save("high-pincers" if sys.argv[1] == "--pincers" else "high-hand-orders", rows)
    else:
        save("high-hand-errors", comparison())
