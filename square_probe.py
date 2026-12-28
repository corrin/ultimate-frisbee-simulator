"""Run the two Q2 player 9 aims from a single CMU running state."""
import json
from pathlib import Path

import imageio.v2 as imageio
import numpy as np
import torch
from dm_control.locomotion.mocap import cmu_mocap_data, loader
from dm_control.locomotion.tasks.reference_pose import utils
from dm_control.utils import transformations

from d5_cut import DT, run


def u9_start(physics, walker, start, *, clip_id="CMU_143_42", frame=68):
    source = loader.HDF5TrajectoryLoader(cmu_mocap_data.get_path_for_cmu(version="2020"))
    clip = source.get_trajectory(clip_id).as_dict()
    sample = {k.removeprefix("walker/"): v[frame] for k, v in clip.items()}
    pose, velocity = utils.get_qpos_qvel_from_features(sample)
    vx, vy = start["velocity_m_s"]
    yaw = np.arctan2(vy, vx) - np.arctan2(velocity[1], velocity[0])
    utils.set_walker(physics, walker, pose, velocity, offset=[-pose[0], -pose[1], 0],
                     rotation_shift=transformations.euler_to_quat([0, 0, yaw]))
    physics.forward()
    if any(c.dist < -.01 for c in physics.data.contact if 0 in (c.geom1, c.geom2)):
        raise ValueError("Excessive initial floor overlap")


if __name__ == "__main__":
    torch.set_num_threads(1)
    play = json.loads(Path("examples/square.json").read_text())
    out = Path("reports/m03")
    out.mkdir(exist_ok=True)
    for bundle in ("locomotion", "general"):
        failure = {}
        with imageio.get_writer(out / f"{bundle}.mp4", fps=1/DT, quality=8) as movie:
            rows = run(play, movie, bundle, failure, square_start=u9_start)
        print(bundle, rows[0]["feet"], rows[0]["qvel"][:2], len(rows), failure, flush=True)
        trial = dict(play=play, bundle=bundle, samples=rows, failure=failure or None)
        (out / f"{bundle}.json").write_text(json.dumps(trial, allow_nan=False))
