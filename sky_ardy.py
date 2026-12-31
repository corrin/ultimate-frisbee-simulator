"""Compare ARDY with Kimodo on the same O9 run-up, plant and reach."""

import argparse
from pathlib import Path

import numpy as np
import torch
from ardy import constraints
from ardy.model import load_model
from ardy.motion_rep.tools import length_to_mask
from ardy.postprocess import post_process_motion
from ardy.tools import seed_everything, to_numpy

from sky_keyframes import SEED, SETS, approach_file, conditions, exposures_only, observations


def high_pass(model, folder, name, dense, count, seed, crop):
    # The two cameras have separate measurements at 434 and 438. Withhold
    # the poses at those instants. The path condition includes the hip track.
    path = approach_file(name, crop)
    if not set(SETS[name]).isdisjoint((434, 438)):
        raise ValueError("Wrist check used in the O9 approach")
    keys, angle, origin, length = observations(model.skeleton, path, SETS[name], 384, dense, constraints)
    seed_everything(seed)
    batch = torch.full((count,), length, device=model.device, dtype=torch.long)
    observations_2d, mask = model.motion_rep.create_conditions_from_constraints_batched(
        keys, batch, to_normalize=True, device=model.device,
    )
    with torch.no_grad():
        flight = model([""] * count, length, num_denoising_steps=int(model.diffusion.num_base_steps),
                       pad_mask=length_to_mask(batch), first_heading_angle=angle.expand(count),
                       motion_mask=mask, observed_motion=observations_2d, cfg_weight=(2.0, 2.0))
        poses = model.motion_rep.inverse(flight, is_normalized=True)
        corrected = post_process_motion(
            poses["local_rot_mats"], poses["root_positions"], poses["foot_contacts"],
            model.skeleton, constraint_lst=keys,
        )
        for label, trial in (("native", poses), ("post", {**poses, **corrected})):
            result = to_numpy(model.skeleton.output_to_SOMASkeleton77(trial))
            for i in range(count):
                joints = result["posed_joints"][i].copy()
                rotations = result["local_rot_mats"][i]
                if (joints.shape != (length, 77, 3) or rotations.shape != (length, 77, 3, 3)
                        or not np.isfinite(joints).all() or not np.isfinite(rotations).all()):
                    raise ValueError("Incomplete SOMA jump for O9")
                joints[:, :, [0, 2]] += origin
                key = f"{crop}-{name}-{'path' if dense else 'keys'}-384-{i}"
                out = folder / label / (key + ".npz")
                out.parent.mkdir(exist_ok=True, parents=True)
                np.savez_compressed(out, posed_joints=joints, local_rot_mats=rotations, seed=seed)
                print(label, key, "approach", np.round(joints[-1, 0] - joints[0, 0], 3), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("--frames", choices=SETS, nargs="+", default=["stride", "plant"])
    parser.add_argument("--model", choices=("soma", "ARDY-SOMA-RP-30FPS-KimodoRep-Horizon60"), default="soma")
    parser.add_argument("--crop", choices=("player", "head"), default="player")
    parser.add_argument("--count", type=int, default=2)
    parser.add_argument("--seed", type=int, default=SEED)
    args = parser.parse_args()
    receiver = load_model(args.model, device="cpu", text_encoder=exposures_only)
    if receiver.motion_rep.fps != 30:
        raise ValueError("Compare O9 at the 30 Hz SOMA clock")
    for approach in args.frames:
        for track in conditions(approach):
            high_pass(receiver, args.folder, approach, track, args.count, args.seed, args.crop)
