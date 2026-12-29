"""Check what each recorded velocity can know at the start of an Ultimate slice."""

import csv
import json

import numpy as np
from numpy.linalg import norm
from scipy.interpolate import PchipInterpolator
from scipy.signal import lfilter, savgol_coeffs

from track_clock import ROOT, runners

NAGOYA = ROOT / "upstream" / "VTCS" / "data" / "input" / "UltimateTrack"
FIRST_REJECTED = json.loads(
    (ROOT / "examples" / "ultimate-track-review.json").read_text()
)


def scrimmage(path):
    with path.open(encoding="utf-8-sig") as f:
        rows = [r for r in csv.DictReader(f) if r["class"] != "disc"]
    rows.sort(key=lambda r: (int(r["frame"]), int(r["id"])))
    first = int(rows[0]["frame"])
    if (
        first not in (0, 1)
        or len(rows) % 14
        or any(
            int(r["frame"]) != first + i // 14 or int(r["id"]) != i % 14 + 1
            for i, r in enumerate(rows)
        )
    ):
        raise ValueError(f"Incomplete scrimmage in {path.name}")
    data = np.array(
        [[float(r[k]) for k in ("x", "y", "vx", "vy")] for r in rows]
    ).reshape(-1, 14, 4)
    if not np.isfinite(data).all():
        raise ValueError(f"Missing motion in {path.name}")
    return first, data


def recorded_support(xy, hz):
    # Check a centred five-row mean of incoming steps. A zero opening
    # step participates in the first three divisors. Ends are truncated.
    row = np.arange(len(xy))
    before = np.maximum(row - 3, 0)
    after = np.minimum(row + 2, len(xy) - 1)
    count = after - np.maximum(row - 2, 0) + 1
    return (xy[after] - xy[before]) * hz / count[:, None, None], count, after


def check_support(dataset, clip, first, track, hz):
    xy = track[:, :, :2]
    velocity = track[:, :, 2:4]
    expected, count, after = recorded_support(xy, hz)
    absolute = np.abs(velocity - expected)
    # Each endpoint and each velocity component is published to 0.01.
    bound = 0.005 + 0.01 * hz / count
    gap = norm(velocity - expected, axis=-1)
    steps = norm(velocity, axis=-1)
    past = norm(velocity[1:] - np.diff(xy, axis=0) * hz, axis=-1)
    bad = dataset == "UltimateTrack" and first == 0
    if bad and np.max(xy[0]) <= 94:
        raise ValueError("Review the opening coordinates")
    # Simultaneous displacements three frames from the end recur in
    # several of the scrimmage files.
    edge = norm((xy[-3] - xy[-4]) - (xy[-4] - xy[-5]), axis=-1) * hz
    return {
        "dataset": dataset,
        "clip": clip,
        "hz": hz,
        "first": first,
        "frames": len(track),
        "vectors": gap.size,
        "uses_later": int(np.sum(after > np.arange(len(track))) * 14),
        "outside_rounding": int((absolute > bound[:, None, None] + 1e-9).sum()),
        "peak_discrepancy": gap.max(),
        "mean_discrepancy": gap.mean(),
        "peak_interior": gap[3:-2].max(),
        "mean_last_step": past.mean(),
        "max_open_coordinate": np.max(xy[0]),
        "max_speed": steps.max(),
        "first_position": 1 if bad else first,
        "first_vector": 4 if bad else first,
        "max_remaining_speed": steps[4 if bad else 0 :].max(),
        "tail_change": edge.max(),
        "tail_player": int(edge.argmax() + 1),
        "first_rejected_tail": FIRST_REJECTED.get(clip)
        if dataset == "UltimateTrack"
        else None,
    }


def candidates(xy, hz, source):
    yield "export", source
    for size in (2, 3, 4, 5, 6, 7, 9):
        for degree in range(1, min(4, size)):
            weights = savgol_coeffs(size, degree, deriv=1, delta=1 / hz, pos=size - 1)
            yield f"{size}p{degree}", lfilter(weights, [1], xy, axis=0)
    windows = np.lib.stride_tricks.sliding_window_view(xy, 3, axis=0)
    curve = PchipInterpolator(np.arange(-2, 1) / hz, windows, axis=-1)
    yield "pchip", np.concatenate((np.full_like(xy[:2], np.nan), curve.derivative()(0)))


def check_players(dataset, clip, first, track, hz):
    # All candidates get nine position samples and a 0.2 s evaluation.
    # Nagoya frame 0 contains image-scale coordinates in mixed-unit files.
    raw_start = first
    if dataset == "UltimateTrack":
        end = FIRST_REJECTED.get(clip, first + len(track))
        if not 1 < end <= first + len(track):
            raise ValueError("Review the scrimmage boundaries")
        track = track[1 - first : end - first]
        first = 1
    xy = track[:, :, :2]
    horizon = round(0.2 * hz)
    at = np.arange(8, len(xy) - horizon)
    centred = (xy[at + 1] - xy[at - 1]) * (hz / 2)
    for method, estimates in candidates(xy, hz, track[:, :, 2:4]):
        v = estimates[at]
        speed = norm(v, axis=-1)
        next_error = norm(xy[at] + v / hz - xy[at + 1], axis=-1)
        later = norm(xy[at] + v * 0.2 - xy[at + horizon], axis=-1)
        peak, player = np.unravel_index(next_error.argmax(), next_error.shape)
        yield {
            "dataset": dataset,
            "clip": clip,
            "raw_first": raw_start,
            "method": method,
            "samples": next_error.size,
            "motion": norm(v - centred, axis=-1).mean(),
            "next": next_error.mean(),
            "next_p95": np.quantile(next_error, 0.95),
            "point_two": later.mean(),
            "worst": next_error.max(),
            "frame": at[peak] + first,
            "id": player + 1,
            "above_default": int(np.sum(speed > 8.7)),
        }


def all_plays():
    for clip in range(1, 21):
        yield "UFATrack", f"2_{clip}", 0, runners(clip), 10
    files = sorted(NAGOYA.glob("*.csv"))
    if len(files) != 64:
        raise ValueError("Expected 64 VTCS input files in upstream/VTCS")
    for path in files:
        yield "UltimateTrack", path.stem, *scrimmage(path), 15


def main():
    support, forecast = [], []
    for args in all_plays():
        support.append(check_support(*args))
        forecast.extend(check_players(*args))
    for name, rows in (("velocity-support", support), ("position-starts", forecast)):
        with (ROOT / "reports" / f"{name}.csv").open(
            "w", newline="", encoding="utf-8"
        ) as output:
            writer = csv.DictWriter(output, fieldnames=rows[0], lineterminator="\n")
            writer.writeheader()
            writer.writerows(rows)


if __name__ == "__main__":
    main()
