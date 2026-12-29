"""Predict the closing second of O6's long pass with matched airborne starts."""

import csv
import sys
from functools import lru_cache

import numpy as np
from numpy.polynomial import Polynomial
from scipy.spatial.transform import Rotation

from arc_fit import EARLY_PAIRS, FIRST, FIT_THROUGH, RATE, TAG, shots
from camera_flight import PLAYERS, ROOT
from optitrack import PLATE, airborne
from shadow_pass import geometry, measure_pass, observations, pass_pixels, sites

WINDOWS = ROOT / "examples/clip5-reception.csv"
PARAMETERS = ("x", "y", "h", "heading", "power", "angle", "bank", "nose")


def airborne_inputs(row, settings):
    # Power is dimensionless. An unrestricted camera estimate supplies m/s.
    if ("power" in row) == settings["airspeed"]:
        raise ValueError("Check the speed convention for this pass")
    return [
        float(row["speed" if key == "power" and settings["airspeed"] else key])
        for key in PARAMETERS
    ]


def reception():
    extra = np.loadtxt(WINDOWS, delimiter=",", skiprows=1)
    if (
        not np.array_equal(extra[:, 0], [325, 326, 330, 331, 333, 334])
        or not np.isfinite(extra).all()
    ):
        raise ValueError("Missing reception marks")
    return extra


def state(sample):
    return (
        np.array(sample["position"]),
        np.array(sample["velocity"]),
        Rotation.from_quat(sample["orient"]),
        np.array(sample["omega"]),
    )


def observed_motion(early, xyh, n, degree, sequence=(5, 1)):
    frames = EARLY_PAIRS[sequence]
    if (
        not np.array_equal(early, frames)
        or xyh.shape != (len(frames), 3)
        or not np.isfinite(xyh).all()
        or not degree < n <= len(early)
    ):
        raise ValueError(f"Use only the visible pass through frame {frames[-1]}")
    # Gaps in the sightings make the camera times irregular.
    clock = (early[-n:] - frames[-1]) * RATE
    fits = [Polynomial.fit(clock, q, degree) for q in xyh[-n:, [0, 2, 1]].T]
    return np.array([p(0) for p in fits]), np.array([p.deriv()(0) for p in fits])


def openings(fly, row, early, xyz):
    shot = [float(row[k]) for k in PARAMETERS if row[k]]
    result = fly(row["type"], float(row["spin"]), shot, [(FIT_THROUGH - FIRST) * RATE])
    if result.get("ground") is not None:
        raise ValueError("The opening flight has landed")
    yield "airFit", FIRST, state(result["opening"])
    fitted = state(result["end"])
    yield "continuedFit", FIT_THROUGH, fitted
    if row["method"] == "paired" and float(row["spin"]) > 0.5:
        for n, degree in [(15, 2), (9, 2), (23, 3)]:
            pos, vel = observed_motion(early, xyz, n, degree)
            yield f"camera{n}", FIT_THROUGH, (pos, vel, *fitted[2:])


def rms(v):
    return np.sqrt(np.mean(np.sum(v**2, axis=1)))


def grade(project, sun, late, observed, start, launch, tdisc=True):
    # The track's holder tag and camera exposure differ by 2.3 ms.
    # Neither endpoint can establish an unobserved contact.
    if not np.array_equal(
        late[:, 0], np.r_[295:327, 330, 331, 333, 334]
    ) or observed.shape != (36, 3):
        raise ValueError("Incomplete clip 5 scoring window")
    t = (late[:, 0] - start) * RATE
    tag = TAG - (start - FIRST) * RATE
    times = np.sort(np.r_[0, t, tag])
    frame_idx = np.searchsorted(times, t)
    tag_idx = np.searchsorted(times, tag)
    for name, poses, attitudes, ground in airborne(launch, times, tdisc):
        np.testing.assert_allclose(poses[0], launch[0], atol=1e-9)
        np.testing.assert_allclose(
            attitudes[0].apply(PLATE), launch[2].apply(PLATE), atol=1e-9
        )
        if (ground is None and len(poses) != len(times)) or not np.isfinite(
            poses
        ).all():
            raise ValueError("Incomplete O6 flight")
        keep = frame_idx < len(poses)
        path = poses[frame_idx[keep]][:, [0, 2, 1]]
        err = path - observed[keep]
        pixels = (
            pass_pixels(project, sun, path) - late[keep, 1:5] if len(path) else None
        )
        present = np.sum(keep & (late[:, 0] <= 324))
        eligible = present == 30
        following = np.sum(keep & (late[:, 0] > 324) & (late[:, 0] < 333))
        around = len(path) >= 35
        tag_position = poses[tag_idx] if tag_idx < len(poses) else None
        yield {
            "engine": name,
            "groundFrom268": ground + (start - FIRST) * RATE
            if ground is not None
            else None,
            "visible": present,
            "lateRms": rms(err[:30]) if eligible else None,
            "lateP95": np.percentile(np.linalg.norm(err[:30], axis=1), 95)
            if eligible
            else None,
            "platePx": rms(pixels[:30, :2]) if eligible else None,
            "shadowPx": rms(pixels[:30, 2:]) if eligible else None,
            "endHeightError": err[29, 2] if eligible else None,
            "endGap": np.linalg.norm(err[29]) if eligible else None,
            "extensionRms": rms(err[30:34]) if following == 4 else None,
            "extensionPlatePx": rms(pixels[30:34, :2]) if following == 4 else None,
            "extensionShadowPx": rms(pixels[30:34, 2:]) if following == 4 else None,
            "at333": np.linalg.norm(err[34]) if around else None,
            "height333": path[34, 2] if around else None,
            "plate333": np.linalg.norm(pixels[34, :2]) if around else None,
            "shadow333": np.linalg.norm(pixels[34, 2:]) if around else None,
            "at334": np.linalg.norm(err[35]) if len(path) == 36 else None,
            "siteAtTag": np.linalg.norm(tag_position[[0, 2]] - PLAYERS[37, 10][:2])
            if tag_position is not None
            else None,
            "heightAtTag": tag_position[1] if tag_position is not None else None,
        }


@lru_cache
def reference(lens, calibration):
    p, s = geometry(lens == "radial", 0 if calibration == "both" else int(calibration))
    marks = np.vstack((observations(), reception()))
    pos = sites(p, s, marks)
    early = marks[:, 0] <= FIT_THROUGH
    return p, s, marks[early, 0], pos[early, :3], marks[~early], pos[~early]


def compare(fly, row):
    p, s, early, xyz, late, sites_late = reference(row["lens"], row["calibration"])
    for method, start, launch in openings(fly, row, early, xyz):
        details = {k: row[k] for k in ["lens", "calibration", "type", "spin", "method"]}
        details.update(motion=method, start=start)
        for k, v in zip(
            ["x", "height", "y", "vx", "vh", "vy"],
            np.r_[launch[0], launch[1]],
            strict=True,
        ):
            details[k] = v
        for summary in grade(p, s, late, sites_late[:, :3], start, launch):
            yield {**details, **summary}


def benchmark(video=None):
    if video:
        np.testing.assert_array_equal(measure_pass(video, True), reception())
    with (ROOT / "reports/clip5-fits.csv").open() as inp:
        rows = [r for r in csv.DictReader(inp) if r["method"] in ["paired", "preset"]]
    scores = []
    with shots() as (_, fly):
        for r in rows:
            if r["success"] != "True" or r["atBound"] != "False":
                raise ValueError("Unresolved opening")
            scores.extend(compare(fly, r))
            print(
                r["lens"],
                r["calibration"],
                r["type"],
                r["method"],
                r["spin"],
                len(scores),
                flush=True,
            )
    with (ROOT / "reports/clip5-predictions.csv").open("w", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=scores[0].keys(), lineterminator="\n")
        writer.writeheader()
        writer.writerows(scores)


if __name__ == "__main__":
    benchmark(*sys.argv[1:])
