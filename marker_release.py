"""Fit one UTAFrisbee release to the three moving disc markers."""

import json
import subprocess
from contextlib import contextmanager
from itertools import product

import numpy as np
from numpy.linalg import norm
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation

from marker_gaps import TRIO, reflections, tape
from marker_origin import as_centre, disc_offset
from optitrack import (
    CHECK, PLATE, ROOT, capture, launch, plate_frame, ultrastar_air, ultrastar_passes,
)


@contextmanager
def measured_replays():
    with subprocess.Popen(
        ["node", "play/measured-flight.js", "--passes"], cwd=ROOT,
        stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True,
    ) as engine, ultrastar_passes() as other:
        def fly(model, state, times):
            x, v, r, w = state
            if model == "TDisc":
                loc, faces, ground = ultrastar_air(state, times, other, markers=True)
            else:
                entry = dict(
                    position=x.tolist(), velocity=v.tolist(), orient=r.as_quat().tolist(),
                    omega=w.tolist(), times=times.tolist(), half=model == "disc240",
                )
                print(json.dumps(entry, allow_nan=False), file=engine.stdin, flush=True)
                row = json.loads(engine.stdout.readline())
                ground = row["ground"]
                if ground is not None:
                    raise ValueError("Grounded before the final UTA sighting")
                samples = np.array(row["samples"])
                loc = samples[:, :3]
                faces = Rotation.from_quat(samples[:, 3:])
            if ground is not None or len(loc) != len(times):
                raise ValueError("Incomplete UTA reconstruction")
            return loc, faces

        try:
            yield fly
        finally:
            engine.stdin.close()
    if engine.returncode:
        raise RuntimeError("Failed to replay UTA throw")


def restore(fly, take, points, frame, centre, count, model):
    offset = dict(reported=0, ring=1, opposite=-1)[centre] * disc_offset(take)
    data = as_centre(take, offset)
    plate = plate_frame(take, "markers")
    x, v, attitude, omega = launch(data, frame, 2, plate)
    local = plate.inv().apply(tape(take) - offset)
    measured = points[CHECK][:, TRIO]
    if not np.isfinite(measured).all():
        raise ValueError("Missing named UTA marker")
    normals = (Rotation.from_quat(take[CHECK, 2:6]) * plate).apply(PLATE)
    ticks = CHECK - frame

    def replay(rates, selected, engine):
        state = x, rates[:3], attitude, rates[3:]
        times = np.arange(1 + selected[-1]) / 100
        positions, rotations = fly(engine, state, times)
        if norm(positions[0] - x) > 1e-8 or (rotations[0].inv() * attitude).magnitude() > 1e-8:
            raise ValueError("The engine changed the measured pose")
        locations = positions[selected]
        poses = rotations[selected]
        markers = locations[:, None, :] + local @ poses.as_matrix().swapaxes(-1, -2)
        return locations, poses, markers

    def residual(rates):
        _, _, markers = replay(rates, ticks[:count], model)
        return (markers - measured[:count]).ravel()

    fit = least_squares(residual, np.r_[v, omega], max_nfev=40)
    engines = ["disc120", "disc240"] if model == "disc120" else ["TDisc"]
    checks = []
    for engine in engines:
        positions, poses, markers = replay(fit.x, ticks, engine)
        point = norm(positions - data[CHECK, 6:9], axis=1)
        rim = norm(markers - measured, axis=2).max(axis=1)
        angles = np.rad2deg(np.arccos(np.clip(np.sum(poses.apply(PLATE) * normals, axis=1), -1, 1)))
        checks.append(dict(
            engine=engine, fitPoint=max(point[:count]), fitMarker=max(rim[:count]),
            fitAngle=max(angles[:count]), latePoint=max(point[count:], default=None),
            lateMarker=max(rim[count:], default=None), lateAngle=max(angles[count:], default=None),
            point=point.tolist(), markers=rim.tolist(), deg=angles.tolist(),
        ))
    return dict(
        frame=frame, centre=centre, fitCount=count, model=model, velocity=fit.x[:3].tolist(),
        omega=fit.x[3:].tolist(), deltaSpeedVector=norm(fit.x[:3] - v),
        deltaOmega=norm(fit.x[3:] - omega), status=fit.message, nfev=fit.nfev, checks=checks,
    )


def releases():
    take, points = capture(), reflections()
    with measured_replays() as fly:
        for model, centre, frame, count in product(
            ("disc120", "TDisc"), ("reported", "ring", "opposite"),
            (165, 169), (len(CHECK) // 2, len(CHECK)),
        ):
            yield restore(fly, take, points, frame, centre, count, model)


if __name__ == "__main__":
    rows = []
    for row in releases():
        a = row["checks"][0]
        print(row["model"], row["centre"], row["frame"], row["fitCount"],
              a["fitPoint"], a["latePoint"], a["fitMarker"], a["lateMarker"], flush=True)
        rows.append(row)
    (ROOT / "reports/marker-release.json").write_text(
        json.dumps(rows, indent=2, allow_nan=False) + "\n", encoding="utf8", newline="\n"
    )
