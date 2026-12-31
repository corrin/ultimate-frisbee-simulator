"""Compare UFA broadcast clock estimates on the same 25 off-disc frames."""

from itertools import product

import numpy as np
from scipy.interpolate import make_interp_spline
from scipy.stats import pearsonr

from cross_field import camera_pair
from reception_body import VARIANTS
from reception_clock import OFFSETS, RUNNERS, STRIDES, landmarks
from reception_cut import DELAY
from reception_flight import PANS, PLAY, RATE, RIGHT_VIEWS, broadcast, rig
from sun_flight import save
from wrist_window import offsets

# The broadcast has twice the sideline frame rate. Subframes are
# sensitivity tests. Neither view contains observations between shutters.
GRID = np.linspace(OFFSETS[0], OFFSETS[-1], 8 * (len(OFFSETS) - 1) + 1)
PARTS = ("Left Ankle", "Right Ankle", "Left Knee", "Right Knee")


def sights(player, model, crop, degree):
    if player not in RUNNERS or (model, crop) not in VARIANTS or degree not in (1, 3):
        raise ValueError("Use off-disc O12 clock references")
    frames = np.arange(PLAY["first"], PLAY["last"] + 1)
    at = 2 * STRIDES[None, :] + GRID[:, None]
    high = np.stack([landmarks("high", frames, player, model, crop, part) for part in PARTS], axis=1)
    right = np.stack([landmarks("right", STRIDES, player, model, crop, part) for part in PARTS], axis=1)
    registered = np.stack([broadcast(n, row) for n, row in zip(frames, high, strict=True)])
    high = make_interp_spline(frames, high, k=degree)(at, extrapolate=False)
    side = np.broadcast_to(right, high.shape)
    if not np.isfinite(high).all() or not np.isfinite(right).all():
        raise ValueError("Every offset must see the same off-disc strides")
    # Compare with the original unsigned leg separation before correcting
    # the camera pan. A left-right label swap changes the stereo test.
    def widths(points):
        return abs(points[:, :, ::2, 0] - points[:, :, 1::2, 0])

    spread = pearsonr(widths(high), widths(side), axis=1).statistic.mean(axis=1)
    projected = make_interp_spline(frames, registered, k=degree)(at, extrapolate=False)
    return projected, side, spread


def paired_gaps(high, right, pair):
    if high.shape != (len(GRID), len(STRIDES), len(PARTS), 2) or right.shape != high.shape:
        raise ValueError("Incomplete clock comparison")
    sites = camera_pair(high.reshape(-1, 2), right.reshape(-1, 2), pair)
    values = offsets(pair, high, right, sites.reshape(*high.shape[:-1], 3))
    if not np.isfinite(values).all():
        raise ValueError("A stride has no paired ray")
    return values


def compare():
    i = GRID.tolist().index(DELAY)
    for player, (model, crop), degree in product(RUNNERS, VARIANTS, (1, 3)):
        high, right, spread = sights(player, model, crop, degree)
        for lens, pan in product(RIGHT_VIEWS, PANS):
            gap = paired_gaps(high, right, rig(lens, pan))
            median, tail = np.quantile(gap, [0.5, 0.95], axis=(1, 2))
            j, k, q = median.argmin(), tail.argmin(), spread.argmax()
            yield dict(id=player, model=model, crop=crop, degree=degree, lens=lens, pan=pan,
                       frames=len(STRIDES), pairs=gap.shape[1] * gap.shape[2],
                       spreadAt=GRID[q], spread=spread[q], medianAt=GRID[j], p95At=GRID[k],
                       median=median[j], p95=tail[k], atSpread=median[q], atReference=median[i],
                       p95Reference=tail[i], shiftMs=(GRID[j] - DELAY) * RATE * 500)


if __name__ == "__main__":
    save("reception-stride-window", compare())
