"""Independent checks on the camera offset for the O12 high pass."""

import sys
from itertools import product

import numpy as np

from reception_clock import RUNNERS, landmarks
from reception_cut import DELAY
from reception_flight import PLAY, RATE, ROOT, during_pan
from sun_flight import save

# MVUS imports its reconstruction and tools directories as top-level packages.
sys.path.insert(0, str(ROOT / "upstream/mvus/multiviewunsynch"))
from reconstruction.synchronization import sync_iter
from tools.util import match_overlap


def runner_sites(player, model, part, crop=0):
    high = np.arange(PLAY["first"], PLAY["last"] + 1)
    right = np.arange(434, 466)
    a = landmarks("high", high, player, model, crop, part)
    b = landmarks("right", right, player, model, crop, part)
    return np.vstack([high, during_pan(high, a).T]), np.vstack([right, b.T])


def one_leg(player, model, part, seed):
    """Run the published single-target solver with the common clock as its prior."""
    if player not in RUNNERS:
        raise ValueError("Keep O9 out of the clock check")
    a, b = runner_sites(player, model, part)
    f = PLAY["reference"]
    n = (f - DELAY) // 2
    # The nine-point solver draws from min(65, 32) - 2 * 2**p rows.
    # At p=4 none remain in the recorded overlap.
    state = np.random.get_state()
    try:
        np.random.seed(seed)
        delay, ratio = sync_iter(2 / RATE, 1 / RATE, a, b, f, n, p_max=3)
    finally:
        np.random.set_state(state)
    overlap, _ = match_overlap(np.vstack([a[0]/2, a[1:]]), np.vstack([b[0]+delay/2, b[1:]]))
    start = (PLAY["first"] - delay) / 2
    last = (f - delay) / 2
    return dict(id=player, model=model, part=part, seed=seed, delay=delay,
                differenceMs=(delay-DELAY)*RATE*500, inliers=ratio, common=len(overlap[0]),
                frames=a.shape[1], first=start, last=last,
                paired438=abs(last-438) <= .25)


def clock_trials():
    for player, model, part in product(RUNNERS, ("vitpose", "body7", "rtmw"),
                                       ("Left Ankle", "Right Ankle")):
        result = one_leg(player, model, part, 253)
        print(result, flush=True)
        yield result


if __name__ == "__main__":
    save("reception-single-track", clock_trials())
