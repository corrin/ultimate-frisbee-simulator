"""Locate the O9 strip of turf on the SOMA23 reference body for the high pass."""

import json
from pathlib import Path

import mujoco as mj
import numpy as np
import torch
import trimesh
from convert_soma23_to_proto import (
    MJCF_BODY_NAMES, SOMASKEL77_BONE_NAMES, SOMASKEL77_TO_MJCF_INDICES,
    create_motion_from_soma23_data,
)
from protomotions.components.pose_lib import extract_kinematic_info
from protomotions.utils.rotations import quaternion_to_matrix
from scipy.interpolate import make_interp_spline, make_smoothing_spline
from scipy.spatial.transform import Rotation

ROOT = Path(__file__).resolve().parent
RUN = ROOT / "artifacts/high-camera"
SIGHTS = json.loads((ROOT / "examples/sky-sights.json").read_text())
SOMA = ROOT / "upstream/ProtoMotions/protomotions/data/assets/mjcf/soma23_humanoid.xml"


def boot_marks(model, info, rotations):
    """Vertical distances from the pelvis to the sole and the shoe centre."""
    n = len(rotations)
    local = rotations[:, SOMASKEL77_TO_MJCF_INDICES]
    pose = create_motion_from_soma23_data(torch.from_numpy(local).float(),
                                          torch.zeros((n, 3)), info, fps=30)
    xyz = pose.rigid_body_pos.numpy()
    world = quaternion_to_matrix(pose.rigid_body_rot, w_last=True).numpy()
    soles, shoes = [], []
    for side in ("Left", "Right"):
        centres = []
        for part in ("Foot", "ToeBase"):
            name = side + part
            i = MJCF_BODY_NAMES.index(name)
            body = model.body(name)
            geom = model.geom(body.geomadr[0])
            if body.geomnum[0] != 1 or geom.type[0] != mj.mjtGeom.mjGEOM_BOX:
                raise ValueError("O9 shoe readings require the stock SOMA23 foot boxes")
            box = trimesh.creation.box(extents=2 * geom.size)
            basis = Rotation.from_quat(np.roll(geom.quat, -1))
            points = basis.apply(box.vertices) + geom.pos
            soles.append(xyz[:, i, 2] + (points @ world[:, i, 2, :].T).min(axis=0))
            centres.append(xyz[:, i, 2] + world[:, i, 2] @ geom.pos)
        shoes.append(np.mean(centres, axis=0))
    return np.min(soles, axis=0), np.stack(shoes, axis=1)


def references(model, info, clip):
    import csv

    with (ROOT / "reports/sky-camera.csv").open() as stream:
        sights = [r for r in csv.DictReader(stream) if (r["part"], r["lens"], r["sun"])
                  == ("shoe", "fixed", "both")]
    for name, method in (("linear", make_interp_spline), ("survey", make_smoothing_spline)):
        with np.load(RUN / "soma" / f"{clip}-{name}.npz") as photo:
            joints, angles = photo["posed_joints"], photo["local_rot_mats"]
        low, shoes = boot_marks(model, info, angles)
        marked = {n-384: -low[n-384] for n in SIGHTS["plants"]}
        for n in (434, 436, 440, 444):
            heights = [float(r["height"]) for r in sights if int(r["video"]) == n]
            if n < 440 and len(heights) != 1 or n >= 440 and len(heights) != 2:
                raise ValueError("Expected the lead shoe, then both shoes")
            marked[n-384] = np.mean(heights) - np.mean(shoes[n-384, :len(heights)])
        frames, sites = np.array(sorted(marked.items())).T
        fit = method(frames, sites, k=1) if name == "linear" else method(frames, sites)
        h = fit(np.arange(len(angles)))
        joints[:, :, 1] += (h - joints[:, 0, 1])[:, None]
        for start in (384, 396, 414, 429):
            i = start - 384
            yield f"{clip}-sole-{name}-{start}", angles[i:], joints[i:]


def rising(model, info, clip):
    """Use head displacement through takeoff while the trailing foot is hidden."""
    with np.load(RUN / "soma" / f"{clip}-linear.npz") as photo:
        joints, angles = photo["posed_joints"], photo["local_rot_mats"]
    low, _ = boot_marks(model, info, angles)
    plants = np.array([n-384 for n in SIGHTS["plants"] if n <= 430])
    head = np.array([n-384 for n, *_ in SIGHTS["head"] if n not in (434, 438)])
    plants = np.intersect1d(plants, head)
    if len(plants) < 5:
        raise ValueError("Missing head marks at approach plants")
    # A fixed offset measures the systematic crown-to-sole discrepancy
    # on the run-up. No hand position or disc measurement enters the fit.
    bias = np.median(joints[plants, 0, 1] + low[plants])
    heights = joints[head, 0, 1] - bias
    down = [n-384 for n in SIGHTS["plants"] if n >= 450]
    frames = np.r_[head, down]
    sites = np.r_[heights, -low[down]]
    for method in ("linear", "survey"):
        with np.load(RUN / "soma" / f"{clip}-{method}.npz") as source:
            points = source["posed_joints"]
        fit = (make_interp_spline(frames, sites, k=1) if method == "linear"
               else make_smoothing_spline(frames, sites))
        height = fit(np.arange(len(angles)))
        points[:, :, 1] += (height - points[:, 0, 1])[:, None]
        print(clip, method, "crown offset", round(bias, 3),
              "takeoff rise", round(max(np.diff(height[45:55]))*30, 2))
        for start in (384, 396, 414, 429):
            i = start - 384
            yield f"{clip}-rise-{method}-{start}", angles[i:], points[i:]


def run(rise=False):
    folder = RUN / ("rise" if rise else "soles")
    prepare = rising if rise else references
    folder.mkdir(exist_ok=True)
    model = mj.MjModel.from_xml_path(str(SOMA))
    info = extract_kinematic_info(str(SOMA))
    for label, trial in (("head", "o9-0"), ("player", "o9-person")):
        with np.load(RUN / trial / "postprocessed-incam.npz") as anatomy:
            if anatomy["names"].tolist() != SOMASKEL77_BONE_NAMES:
                raise ValueError("O9 joint labels differ from SOMA23 input")
        for code, angles, joints in prepare(model, info, label):
            np.savez_compressed(folder / f"{code}.npz", local_rot_mats=angles, posed_joints=joints)


if __name__ == "__main__":
    run()
    run(rise=True)
