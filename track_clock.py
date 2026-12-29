"""Check the timing of the 14 incoming vectors in each UFATrack play."""

import csv
from pathlib import Path

import numpy as np
from scipy.signal import lfilter, savgol_coeffs

ROOT = Path(__file__).resolve().parent


def runners(clip):
    with (ROOT / "data" / f"2_{clip}.csv").open() as f:
        rows = [r for r in csv.DictReader(f) if r["class"] != "disc"]
    rows.sort(key=lambda r: (int(r["frame"]), int(r["id"])))
    for i, r in enumerate(rows):
        if int(r["frame"]) != i // 14 or int(r["id"]) != i % 14 + 1:
            raise ValueError("Expected a complete Q2 sequence")
    columns = ["x", "y", "vx", "vy", "ax", "ay", "v_mag", "v_angle"]
    values = np.array([[float(r[k]) for k in columns] for r in rows])
    if not np.isfinite(values).all():
        raise ValueError("Nonfinite player vector")
    return values.reshape(-1, 14, 8)


def incoming(rows):
    v = rows[:, :, 2:4]
    yield "stride", v
    for label, length in [("five", 5), ("seven", 7)]:
        weights = savgol_coeffs(length, 2, pos=length - 0.5)
        fit = lfilter(weights, [1], v, axis=0)
        fit[: length - 1] = v[: length - 1]
        yield label, fit


def check_clock(clip):
    r = runners(clip)
    xy, source, acceleration = np.split(r[:, :, :6], 3, axis=-1)
    angle = np.deg2rad(r[:, :, 7])
    polar = r[:, :, 6, None] * np.stack((np.cos(angle), np.sin(angle)), axis=-1)
    centred = (xy[2:] - xy[:-2]) / 0.2
    intervals = np.diff(xy, axis=0) / 0.1
    # The magnitude column starts at zero in the first frame, even
    # for players moving across the recording boundary.
    mismatch = np.abs(np.linalg.norm(source[1:], axis=-1) - r[1:, :, 6])
    accel_error = np.linalg.norm(
        np.diff(source, axis=0) / 0.1 - acceleration[1:], axis=-1
    )
    for mode, vector in [*incoming(r), ("polar", polar)]:
        diff = np.linalg.norm(vector[1:-1] - centred, axis=-1)
        frame, index = np.unravel_index(diff.argmax(), diff.shape)
        speed = np.linalg.norm(vector, axis=-1)
        peak, player = np.unravel_index(speed.argmax(), speed.shape)
        yield {
            "clip": clip,
            "method": mode,
            "samples": diff.size,
            "speedChecks": mismatch.size,
            "speedConflict": (mismatch >= 1).sum(),
            "maxAccelerationDifference": accel_error.max(),
            "preceding": np.linalg.norm(vector[1:] - intervals, axis=-1).mean(),
            "following": np.linalg.norm(vector[:-1] - intervals, axis=-1).mean(),
            "mean": diff.mean(),
            "p95": np.percentile(diff, 95),
            "worst": diff.max(),
            "worstFrame": frame + 1,
            "worstId": index + 1,
            "peak": speed.max(),
            "peakFrame": peak,
            "peakId": player + 1,
        }


if __name__ == "__main__":
    results = [row for clip in range(1, 21) for row in check_clock(clip)]
    with (ROOT / "reports/track-clock.csv").open("w", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=results[0], lineterminator="\n")
        writer.writeheader()
        writer.writerows(results)
