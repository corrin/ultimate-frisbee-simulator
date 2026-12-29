"""Compare the moving O6 swing and the isolated O7 release to recorded arm motion."""

import csv
import json
import subprocess
from pathlib import Path

import numpy as np
from numpy.linalg import norm
from scipy.io import loadmat
from scipy.signal import savgol_filter


def backhand_examples(mat):
    """Test both release labels on the Valero lab's Hummel-based example."""
    data = loadmat(mat, squeeze_me=True)
    for posture in [63, 64]:
        for interval in [0.0038, 0.010]:
            row = {"posture": posture, "dt": interval}
            for joint in ["horiz_add", "elbow", "wrist"]:
                angles = np.rad2deg(data[f"angle_{joint}_ds_rad"])
                row[joint + "_deg"] = angles[posture - 1]
                row[joint + "_dps"] = np.gradient(angles, interval)[posture - 1]
            yield row


def positions(samples, name):
    return np.asarray([[s[name][axis] for axis in "xyz"] for s in samples])


def trial(name, track, frames):
    dt = track["dt"]
    poses = track["samples"]
    t = np.asarray([p["t"] for p in poses])
    if not np.allclose(np.diff(t), dt, atol=3e-6) or dt <= 0:
        raise ValueError("Expected an uninterrupted swing clock")
    key = track.get("key")
    # Compare the same elapsed windows at 120, 240 and 480 Hz.
    half = round((frames // 2) / (120 * dt))
    palm = positions(poses, "wristR")
    shoulder = positions(poses, "shoulderR")
    elbow = positions(poses, "elbowR")
    flexion = np.asarray([p["flexion"] for p in poses])
    if not np.isfinite([palm, shoulder, elbow]).all() or not np.isfinite(flexion).all():
        raise ValueError("Incomplete throwing arm")
    candidates = np.arange(half, len(t) - half)
    if key is not None:
        event = int(np.argmin(abs(t - key)))
        if abs(t[event] - key) > 1e-6 or event < half * 2:
            raise ValueError("Missing release pose")
        candidates = candidates[
            (t[candidates] >= key - 0.325 - 1e-6) & (candidates + half <= event)
        ]

    def speed(points):
        return norm(
            savgol_filter(points, 2 * half + 1, 2, axis=0, deriv=1, delta=dt), axis=1
        )

    right = speed(palm)
    relative = speed(palm - shoulder)
    left = speed(positions(poses, "wristL"))
    peak = int(candidates[np.argmax(right[candidates])])
    step = norm(np.diff(palm, axis=0), axis=1) / dt
    arm = norm(palm[peak] - elbow[peak]) + norm(elbow[peak] - shoulder[peak])
    row = {
        "trial": name,
        "dt": dt,
        "samples": len(t),
        "window_steps": half * 2,
        "release_s": key,
        "blocked": track.get("blocked"),
        "peak_s": t[peak],
        "edge_peak": peak in (candidates[0], candidates[-1]),
        "peak_right_mps": right[peak],
        "peak_relative_mps": relative[candidates].max(),
        "peak_left_mps": left[candidates].max(),
        "arm_m": arm,
        "peak_arms_per_s": right[peak] / arm,
        "peak_flexion_deg": poses[peak]["flexion"],
    }
    if key is not None:
        # The disc may leave the hand at the key. Keep derivatives up to that
        # frame distinct from centred display curves spanning follow-through.
        duration = dt * half * 2
        row.update(
            ms_before_key=(key - t[peak]) * 1000,
            last_wrist_step_mps=step[event - 1],
            key_flexion_deg=poses[event]["flexion"],
            last_flexion_dps=(flexion[event] - flexion[event - 1]) / dt,
            incoming_flexion_dps=(flexion[event] - flexion[event - 2 * half])
            / duration,
        )
    if name.startswith("O7/"):
        return row, None

    reach = round(0.1 / dt)
    if peak < reach or peak + reach >= len(t):
        raise ValueError("Incomplete stance around wrist peak")
    for joint in ["ankleL", "ankleR", "toeL", "toeR"]:
        foot = positions(poses, joint)[peak - reach : peak + reach + 1]
        row[joint + "_horizontal_m"] = norm(
            foot[:, [0, 2]] - foot[0, [0, 2]], axis=1
        ).max()
        row[joint + "_vertical_m"] = np.ptp(foot[:, 1])

    if frames != 7:
        return row, None
    # Align peaks for display. Only the simulated arm has a release key.
    if peak < 30 + half or peak + 30 + half >= len(t):
        raise ValueError("Incomplete swing around the wrist peak")
    view = []
    for i in range(peak - 30, peak + 31):
        item = poses[i]
        view.append(
            {
                "frame": i + 1 if key is None else round(t[i] / dt),
                "t": round(float(t[i]), 6),
                "flexion": round(item["flexion"], 3),
                "right": round(float(right[i]), 4),
                "relative": round(float(relative[i]), 4),
                "left": round(float(left[i]), 4),
                "incoming": round(float(step[i - 1]), 4),
                "joints": {
                    joint: [round(point[a], 4) for a in "xyz"]
                    for joint, point in item.items()
                    if isinstance(point, dict)
                },
            }
        )
    return row, {
        "key": event - peak if key is not None else None,
        "blocked": track.get("blocked"),
        "poses": view,
    }


def write_results(name, rows):
    with Path(name).open("w", newline="") as out:
        table = csv.DictWriter(
            out,
            fieldnames=list(dict.fromkeys(k for row in rows for k in row)),
            lineterminator="\n",
        )
        table.writeheader()
        table.writerows(rows)


def main():
    examples = list(backhand_examples("upstream/valero/FiveDOF_Model.mat"))
    data = json.loads(subprocess.check_output(["node", "play/check-swings.js"]))
    results = []
    replay = {}
    for name, track in data.items():
        for frames in (5, 7, 13):
            row, samples = trial(name, track, frames)
            results.append(row)
            if samples is not None:
                replay[name] = samples
    write_results("reports/swings.csv", results)
    write_results("reports/backhand-release.csv", examples)
    Path("reports/swing-poses.json").write_text(
        json.dumps(replay, allow_nan=False, separators=(",", ":")) + "\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    main()
