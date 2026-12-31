"""Locate O9's crown, feet and hands with the released SOMA body model."""

import argparse
from pathlib import Path

import numpy as np
import torch
from gem.inference.postprocess import select_motion_result
from gem.motion.geometry import MotionGeometry
from gem.motion.postprocess.api import ieee_geometry
from scipy.spatial.transform import Rotation


def joints(result, display):
    for mode in ("raw", "postprocessed"):
        if "postprocessing" not in result and mode == "postprocessed":
            break
        original = select_motion_result(result, mode)
        for space in ("incam", "global"):
            params = original[f"pred_soma_params_{space}"]
            with ieee_geometry():
                geometry = display(params)
            rotvec = torch.cat((params["global_orient"], params["body_pose"]), -1)
            local = Rotation.from_rotvec(rotvec.reshape(-1, 3).numpy()).as_matrix()
            yield mode + "-" + space, dict(
                joints=geometry["joints"][0].numpy(),
                vertices=geometry["vertices"][0].numpy(),
                local=local.reshape(-1, 77, 3, 3),
            )


def measure(folder, assets, output, device):
    output.mkdir(exist_ok=True, parents=True)
    model = MotionGeometry(assets, device=device)
    runtime = model.body_model.runtime
    root, *names = runtime.public_joint_names
    if root != "Root":
        raise ValueError("SOMA expects a virtual frame above the pelvis")
    weights = runtime.public_skinning_weights()
    print("weights", weights.shape)
    labels = np.asarray(runtime.public_joint_names)[weights.argmax(-1).cpu().numpy()]
    np.savez_compressed(output / "labels.npz", labels=labels, faces=model.faces.numpy())
    print(names[:18], names[-10:])
    if len(names) != 77 or names[0] != "Hips":
        raise ValueError("Expected the 77 SOMA joints")
    source = folder / "temporal.pt"
    if not source.is_file():
        source = folder / "raw.pt"
    trial = torch.load(source, map_location="cpu", weights_only=False)
    print("length", trial["length"],"diagnostics", str(trial.get("postprocessing"))[:320])
    for name, fields in joints(trial, model):
        positions = fields["joints"]
        if positions.shape[1:] != (77, 3):
            raise ValueError("O9 needs a complete skeleton")
        print(name, "hips at start/end", positions[[0, -1], 0].round(2))
        np.savez_compressed(output / (name + ".npz"), names=names, **fields)
    if (folder / "pose.pt").is_file():
        clip = torch.load(folder / "pose.pt", map_location="cpu", weights_only=False)
        stack = [row["instances"][0] for row in clip["frames"]]
        np.savez_compressed(output / "pose-incam.npz", names=names,
                            vertices=np.stack([q["vertices_camera"].numpy() for q in stack]),
                            joints=np.stack([q["joints_camera"].numpy() for q in stack]))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("assets", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--device", default="cpu")
    measure(**vars(parser.parse_args()))
