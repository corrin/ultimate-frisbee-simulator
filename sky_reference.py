"""Compare O9's local body estimates in the approach to the high pass."""

import json

import numpy as np
from scipy.interpolate import make_interp_spline, make_smoothing_spline
from scipy.spatial.transform import Rotation

from sky_placement import read
from sky_input import RUN
from sky_camera import SIGHTS

LAYOUT = ("Hips", "Head", "LeftHand", "RightHand", "LeftFoot", "RightFoot")
CROPS = {"head": "o9-0", "player": "o9-person"}
# UFATrack has +Z down. SOMA's motion archive uses +Y up.
TO_SOMA = Rotation.from_euler("x", 90, degrees=True)


def lift(camera):
    return TO_SOMA * Rotation.from_matrix(camera["rotation"]).inv()


def skeleton(folder, bank, camera):
    with np.load(folder / (bank + ".npz")) as f:
        names = f["names"].tolist()
        joints = f["joints"].astype(float)
        skin = f["vertices"].astype(float)
        local = f["local"] if "local" in f else None
    with np.load(folder / "labels.npz") as f:
        labels = f["labels"]
    if ([names[i] for i in (0, 6, 14, 42, 69, 74)] != list(LAYOUT)
            or skin.shape[1] != len(labels) or len(joints) != len(camera["video"])):
        raise ValueError("Unexpected O9 skeleton or sequence")
    if bank.endswith("incam"):
        align = lift(camera)
        origin = TO_SOMA.apply(camera["camera"])
        joints = joints @ align.as_matrix().T + origin
        skin = skin @ align.as_matrix().T + origin
        if local is not None:
            local[:, 0] = align.as_matrix() @ local[:, 0]
    return joints, skin, labels, local


def readings(skin, labels):
    head = skin[:, labels == "Head"]
    crown = head[np.arange(len(head)), np.argmax(head[:, :, 1], axis=1)]
    fingers = [skin[:, np.char.startswith(labels, side+"Hand")] for side in ("Left", "Right")]
    foot = [skin[:, np.char.startswith(labels, side+"Foot") |
                 np.char.startswith(labels, side+"Toe")] for side in ("Left", "Right")]
    shoes = np.stack([np.mean(v, axis=1) for v in foot], axis=1)
    hands = np.stack([v[:, :, 1].max(axis=1) for v in fingers], axis=1)
    return crown, hands, shoes


def head_sites(camera, lens="fixed", sun="both"):
    ref = [r for r in read("sky-camera") if (r["part"], r["lens"], r["sun"]) == ("head", lens, sun)]
    samples = np.array([camera["video"].index(int(r["video"])) for r in ref])
    # Convert the height measurement to SOMA Y up.
    return samples, np.array([[float(r[k]) for k in ("x", "height", "y")] for r in ref])


def landing(camera):
    # At 452 the trailing foot and its shadow meet just inside the sideline.
    # Use the ground ray as a final observation for the measured comparison.
    n, u, v = SIGHTS["trailingContact"]
    ray = np.linalg.solve(camera["intrinsics"], [u, v, 1.])
    direction = lift(camera).apply(ray)
    eye = TO_SOMA.apply(camera["camera"])
    return camera["video"].index(n), eye - direction * (eye[1] / direction[1])


def match(camera, joints, skin, labels, smoothing, reserve=(434, 438)):
    """Translate the observed skeleton from O9's crown or trailing boot.

    Each sighting supplies one 3D position for the photographed athlete.
    The estimate contains no speed request, collision rule or desired catch.
    """
    samples, positions = head_sites(camera)
    crown, _, _ = readings(skin, labels)
    fit = ~np.isin(np.asarray(camera["video"])[samples], reserve)
    ref = positions[fit] + (joints[samples[fit], 0] - crown[samples[fit]])
    last, foot = landing(camera)
    sole = skin[last, np.argmin(skin[last, :, 1])]
    points = np.concatenate((ref, (foot+joints[last, 0]-sole)[None]))
    stamps = np.r_[samples[fit], last]
    fit_path = (make_smoothing_spline(stamps, points) if smoothing
                else make_interp_spline(stamps, points, k=1))
    return fit_path(np.arange(len(joints))) - joints[:, 0]


def boot_height(camera, joints, skin, labels, smoothing):
    """Use ground and shoe sightings as the vertical reference for O9's run."""
    _, _, shoes = readings(skin, labels)
    stamps = np.array([camera["video"].index(n) for n in SIGHTS["plants"]])
    foot = np.minimum.reduce(skin[:, :, 1], axis=1)
    vertical = dict(zip(stamps, joints[stamps, 0, 1] - foot[stamps]))
    samples = [r for r in read("sky-camera") if (r["part"], r["lens"], r["sun"])
               == ("shoe", "fixed", "both")]
    # The lead shoe is visible on its own before both shadows separate.
    # Reserve the last single shoe at 438 and both shoes at 442 for checks.
    for n in (434, 436, 440, 444):
        i = camera["video"].index(n)
        sight = [float(r["height"]) for r in samples if int(r["video"]) == n]
        if n < 440:
            if len(sight) != 1 or shoes[i, 0, 0] <= shoes[i, 1, 0]:
                raise ValueError("Expected O9's left shoe ahead of the right")
            measured = shoes[i, 0, 1]
        else:
            if len(sight) != 2:
                raise ValueError("Expected both shoe shadows")
            measured = shoes[i, :, 1].mean()
        vertical[i] = joints[i, 0, 1] + np.mean(sight) - measured
    frames, hips = np.asarray(sorted(vertical.items())).T
    fit = (make_smoothing_spline(frames, hips) if smoothing
           else make_interp_spline(frames, hips, k=1))
    return fit(np.arange(len(joints)))


def approaches():
    camera = json.loads((RUN / "camera.json").read_text())
    for clip, subdir in CROPS.items():
        joints, skin, labels, local = skeleton(RUN / subdir, "postprocessed-incam", camera)
        world = skeleton(RUN / subdir, "postprocessed-global", camera)[0]
        for name, smooth in (("survey", True), ("linear", False)):
            offset = match(camera, joints, skin, labels, smooth)
            for label, height in (("boot", boot_height(camera, joints, skin, labels, smooth)),
                                  ("native", world[:, 0, 1])):
                offset[:, 1] = height - joints[:, 0, 1]
                yield f"{clip}-{label}-{name}", joints + offset[:, None], local


def sources():
    camera = json.loads((RUN / "camera.json").read_text())
    for clip, subdir in CROPS.items():
        for flavour in ("raw-global", "postprocessed-global", "postprocessed-incam"):
            joints, skin, labels, local = skeleton(RUN / subdir, flavour, camera)
            if flavour.endswith("global"):
                yield clip + "-" + flavour, joints, local
            else:
                for name, smooth in (("survey", True), ("linear", False)):
                    offset = match(camera, joints, skin, labels, smooth)
                    yield clip + "-" + name, joints + offset[:, None], local


def export(folder, references):
    folder.mkdir(parents=True, exist_ok=True)
    for name, points, rotations in references:
        print(name, "displacement", np.round(points[-1, 0] - points[0, 0], 2))
        np.savez_compressed(folder / f"{name}.npz", local_rot_mats=rotations, posed_joints=points)


if __name__ == "__main__":
    export(RUN / "soma", sources())
    export(RUN / "approach", approaches())
