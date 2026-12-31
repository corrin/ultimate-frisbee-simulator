"""Register the reception clocks by three off-disc runners' strides."""

import csv
from collections import defaultdict
from functools import lru_cache
from itertools import product

import numpy as np
from numpy.linalg import norm
from scipy.stats import pearsonr

from camera_flight import ROOT
from sun_flight import save

RUNNERS = (1, 13, 14)
MODELS = list(product(("soccer", "body7"), (-2, 0, 2)))
OFFSETS = np.arange(2234, 2250)
STRIDES = np.arange(437, 462)


@lru_cache
def poses(source):
    data = defaultdict(dict)
    with (ROOT / f"reports/reception-{source}.csv").open(newline="") as stream:
        for row in csv.DictReader(stream):
            key = row["view"], int(row["id"]), row["model"], int(row["offset"]), row["part"]
            n = int(row["video"])
            if n in data[key]:
                raise ValueError("Duplicate player sighting")
            data[key][n] = [float(row["u"]), float(row["v"])]
    return data


def landmarks(side, frames, player, model, offset, part):
    source = model if model in ("rtmw", "vitpose") else "poses"
    positions = poses(source)[side, player, model, offset, part]
    return np.array([positions[n] for n in frames])


def runner_clock(player, model, offset, joint):
    def spread(side):
        start, stop = (3108, 3173) if side == "high" else (432, 467)
        args = side, range(start, stop), player, model, offset
        return (landmarks(*args, "Left " + joint) - landmarks(*args, "Right " + joint))

    a = spread("right")[STRIDES - 432]
    b = spread("high")[2 * STRIDES[None] + OFFSETS[:, None] - 3108]
    # Unsigned horizontal separation tolerates RTMPose swapping the two legs.
    gap = pearsonr(abs(a[:, 0]), abs(b[:, :, 0]), axis=-1).statistic
    stride = pearsonr(norm(a, axis=1), norm(b, axis=2), axis=-1).statistic
    signed = pearsonr(a[:, 0], b[:, :, 0], axis=-1).statistic
    return np.column_stack((gap, stride, signed))


def clocks(models=MODELS):
    for player in RUNNERS:
        parts = []
        for joint in ("Ankle", "Knee"):
            parts.extend(runner_clock(player, m, o, joint) for m, o in models)
        yield np.mean(parts, axis=0)


def register(models=MODELS):
    scores = list(clocks(models))
    for player, rows in zip((*RUNNERS, "all"), scores + [np.mean(scores, axis=0)], strict=True):
        for delay, (spread, stride, signed) in zip(OFFSETS, rows, strict=True):
            yield dict(id=player, delay=delay, spread=spread, stride=stride, signed=signed)


def clock_range():
    chosen = [int(OFFSETS[q[:, 0].argmax()]) for q in clocks()]
    return sorted(set(chosen))


if __name__ == "__main__":
    save("reception-clocks", register())
    print(clock_range())
