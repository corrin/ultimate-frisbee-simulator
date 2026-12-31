"""Check the O9 run-up and high rim attempt in the two UFA camera views."""

import numpy as np
from numpy.linalg import norm
from scipy.interpolate import make_interp_spline

from high_hands import address
from reception_cut import RELEASE
from reception_flight import RATE
from reception_review import GROUPS, approach
from sky_camera import SIGHTS
from sky_keyframes import FOLDER, SEED, SETS, approach_file, conditions
from sun_flight import save

VIDEO = np.arange(384, 453)


def jump_frames(source):
    with np.load(source) as run:
        joints = run["posed_joints"]
        if "seed" in run and int(run["seed"]) != SEED:
            raise ValueError("Different O9 motion seed")
    if joints.shape != (len(VIDEO), 77, 3) or not np.isfinite(joints).all():
        raise ValueError("O9 requires all 69 SOMA77 poses")
    return joints[:, :, [0, 2, 1]].astype(float)


def compare(group, position):
    time = (VIDEO - RELEASE) * RATE
    score, end, _ = approach(group, 240)
    if end < (438 - RELEASE) * RATE:
        raise ValueError("No O12 disc at the last wrist measurement")
    tracks = {"plate": score["plate"]}
    for side, part in (("left", 14), ("right", 42)):
        tracks[side] = make_interp_spline(time, position[:, part], k=1)
    # The foot and toe joints can disqualify a reference if underground.
    # Positive joint height cannot establish sole clearance or support.
    low = position[:, [69, 70, 71, 74, 75, 76], 2].min(axis=1)
    air = (VIDEO >= SIGHTS["takeoff"][1]) & (VIDEO < SIGHTS["landing"][0])
    last, = np.flatnonzero(VIDEO == 438)
    peak = position[last]
    row = dict(low=low.min(), lowAt=int(VIDEO[low.argmin()]), lowestInAir=low[air].min(),
               toe438=low[last], hips438=peak[0, 2], shoulders=norm(peak[12] - peak[40]))
    for side, i in (("Left", 12), ("Right", 40)):
        a, b, c = peak[i:i+3]
        row.update({f"span{side}": norm(b - a) + norm(c - b), f"height{side}": c[2]})
    return {**row, **address(group, 30, tracks, time[0])}


def high_approaches():
    # Keep both samples of every method, even when a jump is absent.
    for name in ("stride", "rise"):
        yield "GEM-X", "reference", approach_file(name, "player")
    for name, samples in SETS.items():
        if not set(samples).isdisjoint((434, 438)):
            raise ValueError("O9 check passed to the motion generator")
        for path in conditions(name):
            for draw in (0, 1):
                stem = f"player-{name}-{'path' if path else 'keys'}-384-{draw}.npz"
                folder = "pictures" if name in ("stride", "plant") else "routes"
                yield "Kimodo", "post", FOLDER / folder / stem
                for model in ("primary", "kimodorep"):
                    for stage in ("native", "post"):
                        yield "ARDY-" + model, stage, FOLDER / "ardy" / model / stage / stem


def review():
    for model, stage, source in high_approaches():
        poses = jump_frames(source)
        for group in GROUPS:
            yield dict(group=group, model=model, stage=stage, source=source.stem,
                       **compare(group, poses))


if __name__ == "__main__":
    save("sky-approaches", list(review()))
