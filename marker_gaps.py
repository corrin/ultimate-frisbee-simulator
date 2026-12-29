"""Check the triangle taped to the UTA disc when tracking loses the rigid body."""

import csv
from itertools import permutations, product

import cv2
import numpy as np
from scipy.spatial.transform import Rotation

from marker_origin import as_centre, disc_offset
from optitrack import CHECK, PLATE, TAKE, capture, launch, plate_frame, predict
from return_flight import report

FIRST = 159
LAST = 202
TRIO = (0, 1, 2)
REFLECTIONS = (7, 5, 6)
CHANNELS = {
    0: "Rigid Body 1_1",
    1: "Rigid Body 1_2",
    2: "Rigid Body 1_3",
    5: "Marker_11329",
    6: "Marker_11342",
    7: "Marker_11353",
}


def reflections(path=TAKE):
    with path.open() as source:
        reader = csv.reader(source)
        meta, _, kind, name, _, quantity, axis = [next(reader) for _ in range(7)]
    if "Take 2017-10-25 05.35.02 PM" not in meta or len(axis) != 70:
        raise ValueError("Expected the UTA HyvaHeitto marker export")
    if (
        kind[22:] != ["Marker"] * 48
        or quantity[22:] != ["Position"] * 48
        or axis[22:] != ["X", "Y", "Z"] * 16
    ):
        raise ValueError("Expected 16 physical marker channels")
    for i, tag in CHANNELS.items():
        if name[22 + 3 * i : 25 + 3 * i] != [tag] * 3:
            raise ValueError("Unexpected UTA disc marker order")
    return np.genfromtxt(
        path, usecols=range(22, 70), delimiter=",", skip_header=7
    ).reshape(431, 16, 3)


def tape(take):
    row = take[FIRST]
    model = row[10:22].reshape(3, 4)[:, :3]
    return Rotation.from_quat(row[2:6]).inv().apply(model - model.mean(0))


def plate_orders(model, spots):
    observed = np.flatnonzero(np.isfinite(spots).all(1)).tolist()
    for order in permutations(observed, 3):
        triangle = spots[list(order)]
        centroid = triangle.mean(0)
        if np.linalg.matrix_rank(triangle[1:] - triangle[0]) < 2:
            continue
        pose, error = Rotation.align_vectors(triangle - centroid, model)
        check, scale = cv2.estimateAffine3D(
            np.ascontiguousarray(model), triangle, force_rotation=True
        )
        difference = (Rotation.from_matrix(check[:, :3]) * pose.inv()).magnitude()
        yield {
            "order": order,
            "pivot": centroid,
            "pose": pose,
            "rms": error / np.sqrt(3),
            "turn": np.degrees(difference),
            "offset": np.linalg.norm(check[:, 3] - centroid),
            "scale": scale,
        }


def review(take, points):
    model = tape(take)
    plate = plate_frame(take, "markers")
    named = [i for i in range(FIRST, LAST + 1) if np.isfinite(take[i, 2:9]).all()]
    trials = {
        n: sorted(plate_orders(model, points[n]), key=lambda t: t["rms"])
        for n in range(FIRST, LAST + 1)
    }
    if any(not trials[i] or trials[i][0]["order"] != TRIO for i in named):
        raise ValueError("Named disc markers do not match the template")
    cutoff = max(trials[i][0]["rms"] for i in named)
    rows = []
    for n, all_fits in trials.items():
        labelled = n in named
        count = sum(p["rms"] <= cutoff for p in all_fits)
        marker_names = np.flatnonzero(np.isfinite(points[n]).all(1))
        row = {
            "frame": n,
            "markers": " ".join(map(str, marker_names)),
            "orders": len(all_fits),
            "within": count,
            "limitM": cutoff,
            "status": "incomplete",
        }
        if not all_fits:
            rows.append(row)
            continue
        best, other = all_fits[:2]
        pos, orient = best["pivot"], best["pose"]
        order = best["order"]
        if best["turn"] > 1e-6 or best["offset"] > 1e-7:
            raise ValueError("The disc pose fits disagree")
        row.update(
            {
                "order": " ".join(map(str, order)),
                "rmsM": best["rms"],
                "nextM": other["rms"],
                "crossCheckDeg": best["turn"],
                "crossCheckM": best["offset"],
                "scale": best["scale"],
            }
        )
        if labelled:
            actual = Rotation.from_quat(take[n, 2:6])
            pair = (Rotation.concatenate([actual, orient]) * plate).apply(PLATE)
            if count != 1 or pair[0] @ pair[1] <= 0:
                raise ValueError("Labelled disc assignment ambiguous")
            row.update(
                status="named",
                pivotResidual=np.linalg.norm(take[n, 6:9] - pos),
                turnResidual=np.degrees((actual * orient.inv()).magnitude()),
                tiltResidual=np.degrees(np.arccos(np.clip(pair[0] @ pair[1], -1, 1))),
            )
        elif order != REFLECTIONS:
            row["status"] = "other labels"
        elif count != 1:
            row["status"] = "disputed" if count else "outside"
        else:
            row["status"] = "compatible"
        if row["status"] in ("named", "compatible"):
            row.update(
                zip(
                    ("x", "y", "z", "qx", "qy", "qz", "qw"),
                    [*pos, *orient.as_quat()],
                    strict=True,
                )
            )
        rows.append(row)
    return rows


def extra_measurements(take, centre, displacement):
    data = as_centre(take, displacement)
    sample = 197
    if sample in CHECK or not np.isfinite(data[sample, :10]).all():
        raise ValueError("Missing isolated UTA pose")
    frames = np.sort(np.append(CHECK, sample))
    for n, degree, calibration in product([165, 169], [2, 1], ["markers", "rest"]):
        plate = plate_frame(data, calibration)
        state = launch(data, n, degree, plate)
        clock = np.r_[0, data[frames, 1] - data[n, 1]]
        for engine, sim, angles in predict(state, clock):
            if engine == "FrisPy":
                continue
            actual = data[frames, 6:9]
            target = (Rotation.from_quat(data[frames, 2:6]) * plate).apply(PLATE)
            delta = sim[1:] - actual
            miss = np.linalg.norm(delta, axis=1)
            index = frames == sample
            cosine = (angles[1:].apply(PLATE) * target).sum(axis=1)
            tilt = np.degrees(np.arccos(np.clip(cosine, -1, 1)))
            yield {
                "centre": centre,
                "start": n,
                "degree": degree,
                "plate": calibration,
                "engine": engine,
                "miss197": miss[index].item(),
                "height197": delta[index, 1].item(),
                "tilt197": tilt[index].item() if engine != "gravity" else "",
                "originalRMS": np.sqrt(np.mean(miss[~index] ** 2)),
                "extraRMS": np.sqrt(np.mean(miss**2)),
                "originalWorst": max(miss[~index]),
                "extraWorst": max(miss),
                "originalNormal": np.sqrt(np.mean(tilt[~index] ** 2))
                if engine != "gravity"
                else "",
                "extraNormal": np.sqrt(np.mean(tilt**2)) if engine != "gravity" else "",
            }


def forecasts(take):
    ring = disc_offset(take[: FIRST + 1])
    for centre, sign in [("reported", 0), ("ring", 1), ("opposite", -1)]:
        yield from extra_measurements(take, centre, sign * ring)


if __name__ == "__main__":
    take = capture()
    report("marker-gaps", review(take, reflections()))
    report("marker-check", forecasts(take))
