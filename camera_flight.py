"""Project the clip 5 opening throw onto the observed right-camera arc."""

import csv
import json
import subprocess
from pathlib import Path

import cv2
import numpy as np
from scipy.optimize import least_squares

from plate_contact import LandingDuringFit, airborne_probes

ROOT = Path(__file__).resolve().parent
FILM = json.loads((ROOT / "examples/clip5-camera.json").read_text())
with (ROOT / "data" / f"{FILM['source']}.csv").open() as stream:
    PLAYERS = {
        (int(r["frame"]), int(r["id"])): (float(r["x"]), float(r["y"]), 0)
        for r in csv.DictReader(stream)
        if r["class"] != "disc"
    }


def field_calibration(film, radial=False):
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
    return cv2.calibrateCamera(
        [np.column_stack((x, y, np.zeros_like(x)))],
        [np.column_stack((u, v))],
        tuple(film["size"]),
        None,
        None,
        flags=flags,
    )


def camera(film, radial=False):
    rms, k, d, (r,), (t,) = field_calibration(film, radial)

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
    tag = settings["tagTime"]

    def replay(action, half=False, fit_times=None):
        exposures = np.append(times, tag) if fit_times is None else fit_times
        request = {
            "type": style,
            "pose": pose,
            "action": None if action is None else list(action),
            "half": half,
            "keepPlane": keep_plane,
            "times": exposures.tolist(),
            "checkReach": fit_times is None,
        }
        print(json.dumps(request), file=motor.stdin, flush=True)
        result = json.loads(motor.stdout.readline())
        path = np.array(result.pop("path"))
        return result, path, project(path[:-1] if fit_times is None else path)

    for release in film["release"]:
        if radial and release != 264:
            continue
        times = (frames - release) * film["rate"][1] / film["rate"][0]
        if times.min() < 0 or times.max() >= tag or np.any(np.diff(times) <= 0):
            raise ValueError("Check the camera exposure and tag times")
        for style in ["backhand", "forehand"]:
            for scope in scopes:
                action = None
                if scope != "AI":
                    use = early if scope == "early" else np.ones(len(times), dtype=bool)

                    def residual(shot, use=use, window=times[use]):
                        trial, _, predicted = replay(shot, fit_times=window)
                        if "ground" in trial:
                            return np.full(2 * len(window), np.inf)
                        return (predicted - measurements[use]).ravel()

                    dimensions = 3 if keep_plane else 4
                    bounds = settings["low"][:dimensions], settings["high"][:dimensions]
                    fits = []
                    lost_probe = False
                    for elevation in (0.1, bounds[1][2]):
                        for power in (0.3, 0.6):
                            guess = [np.pi / 8, power, elevation, 0][:dimensions]
                            if "ground" not in replay(guess, fit_times=times[use])[0]:
                                try:
                                    visit = least_squares(
                                        residual,
                                        guess,
                                        bounds=bounds,
                                        max_nfev=100,
                                        workers=airborne_probes,
                                    )
                                except LandingDuringFit:
                                    lost_probe = True
                                    continue
                                fits.append(visit)
                        if fits:
                            break
                    if not fits:
                        yield (
                            {
                                "lens": "radial" if radial else "fixed",
                                "pose": pose,
                                "release": release,
                                "type": style,
                                "scope": scope,
                                "converged": False,
                                "fitStatus": "Probe landing"
                                if lost_probe
                                else "No airborne start",
                            },
                            [],
                        )
                        continue
                    fit = min(fits, key=lambda f: f.cost)
                    if not fit.success:
                        print("No convergence", pose, scope, style, release)
                    action = fit.x
                outcome, path, pixels = replay(action)
                fine, _, fine_pixels = replay(action, True)
                d = np.linalg.norm(pixels - measurements, axis=1)
                ground = outcome.get("ground", np.inf)
                valid = times < ground
                if scope != "AI" and not valid[use].all():
                    raise ValueError("A grounded pass cannot fit the airborne window")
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
                    "fitStatus": None if scope == "AI" else fit.message,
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
                    "teamContact": outcome.get("contactAt"),
                    "cutImpulse": outcome.get("cutFault", {}).get("t"),
                    "cutPlayer": outcome.get("cutFault", {}).get("id"),
                    "ids": "/".join(map(str, touch.get("ids", []))),
                    "time": touch.get("t"),
                    "siteAtTag": np.linalg.norm(path[-1, :2] - PLAYERS[37, 10][:2])
                    if ground > tag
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
