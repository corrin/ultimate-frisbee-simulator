"""Project the clip 5 opening throw onto the observed right-camera arc."""

import csv
import json
import subprocess
from pathlib import Path

import cv2
import numpy as np
from scipy.interpolate import interp1d
from scipy.optimize import least_squares

ROOT = Path(__file__).resolve().parent
FILM = json.loads((ROOT / "examples/clip5-camera.json").read_text())
with (ROOT / "data" / f"{FILM['source']}.csv").open() as stream:
    PLAYERS = {
        (int(r["frame"]), int(r["id"])): (float(r["x"]), float(r["y"]), 0)
        for r in csv.DictReader(stream)
        if r["class"] != "disc"
    }


def camera(film, radial=False):
    # UFATrack y increases towards the camera. The right-handed world has +z down.
    ref = film["calibration"]
    ground = [
        (*PLAYERS[ref["track"], int(pid)][:2], *foot)
        for pid, foot in ref["feet"].items()
    ]
    x, y, u, v = np.float32(film["field"] + ground).T
    flags = (
        cv2.CALIB_FIX_ASPECT_RATIO
        | cv2.CALIB_FIX_PRINCIPAL_POINT
        | cv2.CALIB_ZERO_TANGENT_DIST
        | cv2.CALIB_FIX_K2
        | cv2.CALIB_FIX_K3
    )
    if not radial:
        flags |= cv2.CALIB_FIX_K1
    rms, k, d, (r,), (t,) = cv2.calibrateCamera(
        [np.column_stack((x, y, np.zeros_like(x)))],
        [np.column_stack((u, v))],
        tuple(film["size"]),
        None,
        None,
        flags=flags,
    )

    def project(points):
        return cv2.projectPoints(np.ascontiguousarray(points, dtype=float), r, t, k, d)[
            0
        ][:, 0]

    return project, rms


def checks(film, project):
    for group in film["checks"]:
        for pid, point in group["feet"].items():
            xy = PLAYERS[group["track"], int(pid)]
            uv = project([xy])[0]
            yield {
                "frame": group["frame"],
                "player": pid,
                "u": point[0],
                "v": point[1],
                "predU": uv[0],
                "predV": uv[1],
                "error": np.linalg.norm(uv - point),
            }


def compare(
    film,
    motor,
    settings,
    pose,
    radial=False,
    scopes=("AI", "early", "all"),
    keep_plane=False,
):
    project, _ = camera(film, radial)
    frames, u, v = np.array(film["disc"]).T
    measurements = np.column_stack((u, v))
    early = frames <= film["fitThrough"]
    dt = settings["dt"]

    def replay(action, half=False):
        request = {
            "type": style,
            "pose": pose,
            "action": None if action is None else list(action),
            "half": half,
            "keepPlane": keep_plane,
        }
        print(json.dumps(request), file=motor.stdin, flush=True)
        result = json.loads(motor.stdout.readline())
        path = np.array(result.pop("path"))
        clock = dt * np.arange(len(path))
        samples = interp1d(clock, path, axis=0)(times)
        return result, path, project(samples)

    for release in film["release"]:
        if radial and release != 264:
            continue
        times = (frames - release) * film["rate"][1] / film["rate"][0]
        if times.min() < 0:
            raise ValueError("Observation before release")
        for style in ["backhand", "forehand"]:
            for scope in scopes:
                action = None
                if scope != "AI":
                    use = early if scope == "early" else np.ones(len(times), dtype=bool)

                    def residual(shot, use=use):
                        _, _, predicted = replay(shot)
                        return (predicted[use] - measurements[use]).ravel()

                    dimensions = 3 if keep_plane else 4
                    fits = [
                        least_squares(
                            residual,
                            [np.pi / 8, power, 0.1, 0][:dimensions],
                            bounds=(
                                settings["low"][:dimensions],
                                settings["high"][:dimensions],
                            ),
                            max_nfev=100,
                        )
                        for power in [0.3, 0.6]
                    ]
                    fit = min(fits, key=lambda f: f.cost)
                    if not fit.success:
                        print("No convergence", pose, scope, style, release)
                    action = fit.x
                outcome, path, pixels = replay(action)
                fine, _, fine_pixels = replay(action, True)
                d = np.linalg.norm(pixels - measurements, axis=1)
                ground = outcome.get("ground", np.inf)
                valid = times < ground
                touch = outcome.get("reach", {})
                matched = valid & (times < fine.get("ground", np.inf))
                heading, power, angle, bank = outcome["action"]
                row = {
                    "lens": "radial" if radial else "fixed",
                    "pose": pose,
                    "release": release,
                    "type": style,
                    "scope": scope,
                    "converged": None if scope == "AI" else fit.success,
                    "heading": heading,
                    "power": power,
                    "angle": angle,
                    "bank": None if keep_plane else bank,
                    "spin": outcome["spin"],
                    "speed": outcome["speed"],
                    "gripX": outcome["grip"][0],
                    "gripY": outcome["grip"][2],
                    "gripHeight": outcome["grip"][1],
                    "normalChange": outcome["normalChange"],
                    "velocityChange": outcome["velocityChange"],
                    "ground": outcome.get("ground"),
                    "opening": d[0],
                    "earlyRMS": np.sqrt(np.mean(d[early] ** 2))
                    if all(valid[early])
                    else None,
                    "lateRMS": np.sqrt(np.mean(d[~early] ** 2)) if all(valid) else None,
                    "stepPixels": np.linalg.norm(
                        pixels[matched] - fine_pixels[matched], axis=1
                    ).max(),
                    "reach": touch.get("kind"),
                    "ids": "/".join(map(str, touch.get("ids", []))),
                    "time": touch.get("t"),
                    "siteAtTag": np.linalg.norm(path[-1, :2] - PLAYERS[37, 10][:2])
                    if ground > dt * (len(path) - 1)
                    else None,
                }
                yield (
                    row,
                    [
                        {
                            "lens": row["lens"],
                            "pose": pose,
                            "release": release,
                            "type": style,
                            "scope": scope,
                            "frame": n,
                            "observedU": a,
                            "observedV": b,
                            "predU": c if ok else None,
                            "predV": e if ok else None,
                            "error": err if ok else None,
                        }
                        for (n, a, b), (c, e), ok, err in zip(
                            film["disc"], pixels, valid, d, strict=True
                        )
                    ],
                )


if __name__ == "__main__":
    runs = []
    points = []
    controls = []
    held = []
    with subprocess.Popen(
        ["node", "play/camera-pass.js"],
        cwd=ROOT,
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        text=True,
    ) as motor:
        settings = json.loads(motor.stdout.readline())
        try:
            for radial in [False, True]:
                project, rms = camera(FILM, radial)
                feet = list(checks(FILM, project))
                controls.extend({"radial": radial, "fitRMS": rms, **p} for p in feet)
                print(
                    "radial",
                    radial,
                    "fit",
                    rms,
                    "check",
                    np.sqrt(np.mean([p["error"] ** 2 for p in feet])),
                )
                for pose in settings["poses"]:
                    for row, observations in compare(
                        FILM, motor, settings, pose, radial
                    ):
                        runs.append(row)
                        points.extend(observations)
                    held.extend(
                        row
                        for row, _ in compare(
                            FILM, motor, settings, pose, radial, keep_plane=True
                        )
                    )
        finally:
            motor.stdin.close()
    if motor.returncode:
        raise RuntimeError("Flight replay failed")
    for name, data in [
        ("camera-flight", runs),
        ("camera-pixels", points),
        ("camera-ground", controls),
        ("camera-handoff", held),
    ]:
        with (ROOT / "reports" / (name + ".csv")).open("w", newline="") as stream:
            out = csv.DictWriter(stream, fieldnames=data[0].keys(), lineterminator="\n")
            out.writeheader()
            out.writerows(data)
