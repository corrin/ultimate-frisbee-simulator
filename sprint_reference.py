"""Measure one published Pred_Sim_Sprinting solution for comparison with future runs."""
from urllib.request import urlopen

import numpy as np

REV = "faf146014535c599f3db4bb10a9e4a8849eb1477"
BASE = f"https://raw.githubusercontent.com/nicos1993/Pred_Sim_Sprinting/{REV}/Results/"


def columns(filename, *names):
    with urlopen(BASE + filename, timeout=20) as response:
        lines = response.read().decode().split("endheader", 1)[1].strip().splitlines()
    header = lines[0].split()
    data = np.loadtxt(lines[1:], usecols=[header.index(n) for n in ("time", *names)])
    if not np.isfinite(data).all() or (np.diff(data[:, 0]) < 0).any():
        raise ValueError(f"Invalid samples in {filename}")
    return data.T


def measure(time, x, force_time, vertical_force):
    # Coordinate samples include repeated timestamps at interval boundaries.
    duration = time[-1] - time[0]
    if duration <= 0 or not np.allclose(time[[0, -1]], force_time[[0, -1]], atol=1e-6, rtol=0):
        raise ValueError("Expected matching time windows of positive duration")
    distance = x[-1] - x[0]
    return distance, duration, distance / duration, vertical_force.max()


def main():
    motion = columns("pred_sprinting_coords_26-October-2023__10-52-28___Nominal.mot",
                     "/jointset/ground_pelvis/pelvis_tx/value")
    force = columns("pred_sprinting_26-October-2023__10-52-28___Nominal_GRF_Single.mot",
                    "ground_force_vy")
    distance, duration, speed, peak = measure(*motion, *force)
    print(f"Published simulation · Pred_Sim_Sprinting @ {REV}")
    print(f"Pelvis advance: {distance:.3f} m in {duration:.6f} s")
    print(f"Mean forward speed: {speed:.3f} m/s ({speed * 3.6:.2f} km/h)")
    print(f"Peak vertical ground reaction in single force trace: {peak:.1f} N")


if __name__ == "__main__":
    main()
