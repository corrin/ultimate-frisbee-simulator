"""Grass contact for the same Ultimate disc used in the player's view."""

import json
import subprocess
from functools import cache
from pathlib import Path

import numpy as np
from scipy.spatial.transform import Rotation


class LandingDuringFit(ValueError):
    """An airborne launch perturbation cannot reach the final early image."""


def airborne_probes(evaluate, launches):
    # SciPy can reject a grounded trial step, but its slope needs a full
    # airborne window on each side it samples.
    for shot in launches:
        error = evaluate(shot)
        if np.isposinf(error).all():
            raise LandingDuringFit("A flight probe landed during the fit")
        yield error


@cache
def disc_volume():
    mesh = subprocess.check_output(
        ["node", "play/disc-volume.js"], cwd=Path(__file__).resolve().parent
    )
    plate = np.unique(np.array(json.loads(mesh)).reshape(-1, 3), axis=0)
    return plate, np.linalg.norm(plate, axis=1).max()


def clearance(height, attitude):
    """Height of the lowest part of the disc above a flat pitch, Z up."""
    plate, _ = disc_volume()
    return height + attitude.apply(plate)[:, 2].min()


def frispy_grass(t, state):
    if state[2] > disc_volume()[1]:
        return state[2]
    return clearance(state[2], Rotation.from_euler("XYZ", state[6:9]))


frispy_grass.terminal = True
