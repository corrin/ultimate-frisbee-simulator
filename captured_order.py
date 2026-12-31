"""Which throw orders can reproduce a tracked UTAFrisbee flight?"""

import json
from functools import partial
from itertools import product

import numpy as np
from numpy.linalg import norm
from scipy.spatial.transform import Rotation

from arc_fit import shots
from fit_throw import trial
from optitrack import CHECK, PLATE, ROOT, capture, launch, plate_frame


def recorded_shots(settings, fly, data):
    # Fit positions alone. The full plate, early spin estimate and velocity
    # stay outside selection. The order starts with an already airborne disc.
    plate = plate_frame(data, "markers")
    targets = data[CHECK, 6:9]
    normals = (Rotation.from_quat(data[CHECK, 2:6]) * plate).apply(PLATE)
    for frame in [165, 169]:
        position, velocity, attitude, omega = launch(data, frame, 2, plate)
        times = data[CHECK, 1] - data[frame, 1]
        for count, style, hand, seed in product(
            (len(CHECK) // 2, len(CHECK)), ("backhand", "forehand", "push"), ("R", "L"), (0.16, 0.45)
        ):
            order = partial(fly, hand=hand)
            fit = trial(
                settings, order, style, times[:count], targets[:count, [0, 2, 1]], seed,
                release_site=position[[0, 2, 1]],
            )
            case = dict(frame=frame, fitCount=count, style=style, hand=hand, seed=seed, **fit)
            if fit["status"] != "airborne":
                yield case
                continue
            clocks = []
            for hz in [120, 240]:
                r = order(style, fit["spin"], fit["shot"], times, half=hz == 240, normals=True)
                start = r["opening"]
                if not np.array_equal(start["position"], position):
                    raise ValueError("Throw changed the measured start")
                d = np.array(r["path"])[:, [0, 2, 1]]
                face = np.array(r["faces"])
                misses = norm(d - targets[:len(d)], axis=1)
                angles = np.rad2deg(np.arccos(np.clip(np.sum(face * normals[:len(d)], axis=1), -1, 1)))
                clocks.append(dict(
                    hz=hz, seen=len(d), ground=r.get("ground"),
                    fitMax=max(misses[:count]) if len(d) >= count else None,
                    lateMax=max(misses[count:]) if count < len(d) == len(CHECK) else None,
                    maxAngle=max(angles) if len(d) == len(CHECK) else None,
                    lateAngle=max(angles[count:]) if count < len(d) == len(CHECK) else None,
                    errors=misses.tolist(), angles=angles.tolist(),
                ))
            candidate = Rotation.from_quat(start["orient"]).apply(PLATE)
            yield dict(
                **case, clocks=clocks, speed=norm(start["velocity"]),
                measuredSpeed=norm(velocity), velocityGap=norm(start["velocity"] - velocity),
                axial=start["omega"][2], measuredAxial=omega[2], transverse=norm(omega[:2]),
                initialNormalError=np.degrees(np.arccos(np.clip(candidate @ attitude.apply(PLATE), -1, 1))),
            )


if __name__ == "__main__":
    with shots() as (settings, fly):
        cases = []
        for result in recorded_shots(settings, fly, capture()):
            cases.append(result)
            print(result["frame"], result["fitCount"], result["style"], result["hand"],
                  result["seed"], result.get("worst"), result.get("axial"), flush=True)
    (ROOT / "reports/captured-orders.json").write_text(
        json.dumps(cases, indent=2, allow_nan=False) + "\n", encoding="utf8", newline="\n"
    )
