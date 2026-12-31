"""Use O9's approach and reach as sparse constraints on released Kimodo motions."""

import argparse
from pathlib import Path

import numpy as np

FOLDER = Path(__file__).resolve().parent / "artifacts/high-camera"
SEED = 12648430
SETS = {
    "rise": (430, 436, 440, 452),
    "sky": (436, 440),
    "top": (440,),
    "route": (),
    "stride": (384, 396, 414, 430, 440, 452),
    "plant": (384, 387, 396, 405, 414, 429, 432, 436, 440, 444, 450, 452),
}


def exposures_only(texts):
    import torch

    # Both SOMA models mask the entire encoder output for an empty prompt.
    # The one-token batch has no visible text positions.
    if any(t.strip() for t in texts):
        raise ValueError("No text or catch instruction in the high pass")
    return torch.zeros(len(texts), 1, 4096), [0] * len(texts)


def observations(skel, path, frames, start, dense, constraints=None):
    import torch

    if constraints is None:
        from kimodo import constraints
    with np.load(path) as clip:
        hip = clip["posed_joints"][start-384:, 0].copy()
        local = clip["local_rot_mats"][start-384:]
    if len(hip) != 453 - start or len(local) != len(hip):
        raise ValueError("The measured O9 approach must end on 452")
    origin = hip[0, [0, 2]].copy()
    hip[:, [0, 2]] -= origin
    samples = torch.as_tensor([n - start for n in frames if n >= start], dtype=torch.long,
                              device=skel.device)
    rotations = skel.from_SOMASkeleton77(torch.as_tensor(local, device=skel.device, dtype=torch.float32))
    roots = torch.as_tensor(hip, device=skel.device, dtype=torch.float32)
    turn, pose, _ = skel.fk(rotations, roots)
    orders = []
    if len(samples):
        orders.append(constraints.FullBodyConstraintSet(skel, samples, pose, turn, to_crop=True))
    if dense:
        other = torch.arange(len(roots), device=skel.device)
        other = other[~torch.isin(other, samples)]
        orders.append(constraints.Root2DConstraintSet(skel, other, roots[:, [0, 2]], to_crop=True))
    angle = constraints.compute_heading_angle(pose, skel)[0]
    return orders, angle, origin, len(hip)


def approach_file(name, crop):
    path = FOLDER / "approach" / (crop + "-boot-linear.npz")
    if name not in ("stride", "plant"):
        path = FOLDER / "soles" / (crop + "-sole-linear-384.npz")
    return path


def conditions(name):
    return (False, True) if name in ("stride", "plant") else (True,)


def series(model, folder, name, crop, start, count, dense):
    import torch
    from kimodo.tools import seed_everything

    path = approach_file(name, crop)
    orders, angle, origin, length = observations(model.skeleton, path, SETS[name], start, dense)
    code = f"{crop}-{name}-{'path' if dense else 'keys'}-{start}"
    seed_everything(SEED)
    with torch.no_grad():
        batch = model("", length, num_denoising_steps=100, constraint_lst=orders, num_samples=count,
                      first_heading_angle=angle, post_processing=True, return_numpy=True)
    for i in range(count):
        poses = batch["posed_joints"][i]
        local = batch["local_rot_mats"][i]
        if poses.shape != (length, 77, 3) or not np.isfinite(poses).all():
            raise ValueError("Expected a complete SOMA reference")
        poses[:, :, [0, 2]] += origin
        output = folder / f"{code}-{i}.npz"
        np.savez_compressed(output, posed_joints=poses, local_rot_mats=local)
        print(output.stem, np.around(poses[-1, 0] - poses[0, 0], 2),
              "low", round(poses[:, :, 1].min().item(), 3))


if __name__ == "__main__":
    from kimodo import load_model

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("--frames", choices=SETS, nargs="+", default=["stride", "plant"])
    parser.add_argument("--crop", choices=("head", "player"), default="player")
    parser.add_argument("--start", type=int, default=384)
    parser.add_argument("--count", type=int, default=2)
    args = parser.parse_args()
    args.folder.mkdir(exist_ok=True, parents=True)
    motion = load_model("kimodo-soma-rp-v1.2", device="cuda", text_encoder=exposures_only)
    for choice in args.frames:
        for path in conditions(choice):
            series(motion, args.folder, choice, args.crop, args.start, args.count, path)
