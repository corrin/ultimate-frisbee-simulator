"""Register the camera-side UFATrack axis to a z-up runner for U9."""

import numpy as np
from scipy.spatial.transform import Rotation


def u9_field_to_motor(incoming, native, *, mirror=False):
    # UFATrack +x is screen right and +y towards the camera, so +z is down.
    up = 1 if mirror else -1
    yaw = np.arctan2(native[1], native[0]) - np.arctan2(up * incoming[1], incoming[0])
    return Rotation.from_euler("xz", [0 if mirror else np.pi, yaw])
