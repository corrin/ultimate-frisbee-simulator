"""Replay O9 at four plants and two later exposures with the complete imported state."""

import argparse
from pathlib import Path

import numpy as np
import torch
from protomotions.components.motion_lib import MotionLib, MotionLibConfig

STEPS = (396, 414, 429, 432, 434, 436)
END = 452


def snapshots(pack, folder):
    lib = MotionLib(MotionLibConfig(motion_file=str(pack)), device="cpu")
    for index, name in enumerate(lib.motion_files):
        if int(lib.motion_num_frames[index]) != END - 384 + 1:
            continue
        if not np.isclose(float(lib.motion_dt[index]), 1 / 30):
            raise ValueError("Expected a 30 Hz O9 approach")
        for video in STEPS:
            step = torch.arange(video - 384, END - 384 + 1)
            state = lib.get_motion_state_exact_frame(torch.full_like(step, index), step)
            state.fps = 30
            first = int(lib.length_starts[index]) + video - 384
            for source, segment in (
                (lib.gvs, state.rigid_body_vel), (lib.gavs, state.rigid_body_ang_vel),
                (lib.gts, state.rigid_body_pos), (lib.grs, state.rigid_body_rot),
                (lib.dps, state.dof_pos), (lib.dvs, state.dof_vel),
            ):
                torch.testing.assert_close(source[first:first+len(step)], segment, rtol=0, atol=0)
            # MotionLib requires one contact schema per pack. Some of the
            # O9 clips have no reference labels after the native import.
            batch = folder / ("soles" if state.rigid_body_contacts is None else "labels")
            batch.mkdir(exist_ok=True)
            path = batch / f"{Path(name).stem}-at-{video}.motion"
            torch.save(state.to_dict(), path)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("packs", type=Path, nargs="+")
    args = parser.parse_args()
    args.folder.mkdir(parents=True, exist_ok=True)
    for source in args.packs:
        snapshots(source, args.folder)
