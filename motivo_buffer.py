"""Read just the required rows from Meta's published inference buffer."""
from pathlib import Path
import sys

import fsspec
import h5py
import numpy as np


if __name__ == "__main__":
    with fsspec.open(sys.argv[1], block_size=65536) as stream, h5py.File(stream, "r") as source:
        sample = {k: source[k][:20000] for k in ("next_qpos", "next_qvel", "action", "next_observation")}
    target = Path(".venv/weights/sample.npz")
    np.savez(target.with_suffix(".tmp.npz"), **sample)
    target.with_suffix(".tmp.npz").replace(target)
