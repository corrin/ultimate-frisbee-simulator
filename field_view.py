"""Align the four Q2 passes with the right camera for observer review."""

import argparse
import base64
import hashlib
import json
from pathlib import Path

import cv2
import numpy as np
from scipy.spatial.transform import Rotation

from airborne_slices import EARLY_PAIRS, ROOT, pass_timing
from camera_flight import FILM, field_calibration
from cross_field import PASS, RIGS, SHIFT, SIDES, TICK, RELEASE, evidence, recorded
from opening_sights import throw_sights
from pass_clock import CAMERAS
from pass_sightlines import unpaired
from receiver_shadow import reception_pairs
from return_flight import lighting, observations

VIDEOS = {2: "uf3.mp4", 5: "q4r.mp4"}
LENS = ROOT / "examples/field-view.json"


def field_optics(film):
    rms, k, distortion, (rv,), (tv,) = field_calibration(film)
    w, h = film["size"]
    if np.any(distortion) or not np.allclose(
        k, [[k[0, 0], 0, (w - 1) / 2], [0, k[0, 0], (h - 1) / 2], [0, 0, 1]]
    ):
        raise ValueError("The UFA view needs the centred, fixed camera")
    directions = Rotation.from_rotvec(rv.ravel())
    return {
        "size": film["size"], "rms": rms, "f": k[0, 0],
        "position": directions.inv().apply(-tv.ravel()).tolist(),
        "orientation": directions.as_quat().tolist(),
    }


def midfield_lenses():
    scene = evidence()
    views = {}
    for side, (film, _) in zip(SIDES, RIGS["field"], strict=True):
        sights = recorded(side)
        views[side] = dict(**field_optics(film),
                           disc={int(n): [u, v] for n, u, v, _ in sights},
                           crop=PASS[side]["crop"])

    def pairs(view):
        return {int(t): [x, h, y] for t, (x, y, h) in zip(view.paired, view.site, strict=True)}

    return dict(views, paired=pairs(scene), earlier=pairs(evidence(shift=SHIFT - 1)),
                offset=SHIFT, release=RELEASE, tick=TICK)


def field_view():
    views = {}
    for clip, number in EARLY_PAIRS:
        movie, tracking = pass_timing((clip, number))
        marks = (
            reception_pairs()
            if (clip, number) == (5, 1)
            else observations((clip, number))
        )
        views[f"{clip}-{number}"] = {
            "video": movie["release"][1],
            "track": tracking["release"][1],
            "light": lighting(clip, "fixed", "both")[1].tolist(),
            "disc": {
                int(n): [x, y] for n, x, y, *_ in marks if np.isfinite([x, y]).all()
            },
        }
        disc = views[f"{clip}-{number}"]["disc"]
        if (clip, number) == (5, 1):
            disc.update({int(n): [u, v] for n, u, v in unpaired((clip, number))})
        trial, _, _, readings = throw_sights((clip, number))
        view = views[f"{clip}-{number}"]
        view["trial"] = trial
        view["shadow"] = {}
        for n, u, v, a, b in readings:
            if np.isfinite(u):
                if int(n) in disc and disc[int(n)] != [u, v]:
                    raise ValueError("Two disc sightings for one UFA exposure")
                disc[int(n)] = [u, v]
            if np.isfinite(a):
                view["shadow"][int(n)] = [a, b]
    return dict(**field_optics(FILM), rate=FILM["rate"], passes=views)


def film_windows(geometry):
    num, den = geometry["rate"]
    early = {(p["clip"], p["number"]): p
             for p in json.loads((ROOT / "examples/opening.json").read_text())}
    for play in json.loads((ROOT / "examples/airborne-checks.json").read_text()):
        clip = play["clip"]
        view = geometry["passes"][f"{clip}-{play['pass']}"]
        last = view["video"] + round((play["tag"] - view["track"]) * num / (10 * den))
        first = min(view["video"], view["trial"])
        # The earlier launch uses the measured delay to the first lineup.
        # Its last tag can fall on a different shutter from the nominal pass.
        plan = early.get((clip, play["pass"]))
        if plan:
            duration = (play["tag"] - plan["frame"]) / 10 + plan["lineupLag"]
            first = min(first, plan["releaseVideo"])
            last = max(last, plan["releaseVideo"] + round(duration * num / den))
        yield clip, first, last


def local_stills(geometry, directory):
    # The published player contains coordinates only. Frames stay in artifacts.
    w, h = geometry["size"]
    num, den = geometry["rate"]
    images = {}
    for clip, filename in VIDEOS.items():
        source = directory / filename
        check = next(c["sha256"] for c in CAMERAS if c["clip"] == clip)
        with source.open("rb") as stream:
            if hashlib.file_digest(stream, "sha256").hexdigest() != check:
                raise ValueError(f"Unexpected Q2 clip {clip} recording")
        frames = {}
        reader = cv2.VideoCapture(str(source))
        try:
            if abs(reader.get(cv2.CAP_PROP_FPS) - num / den) > 1e-6:
                raise ValueError("Wrong exposure rate")
            for play, start, end in film_windows(geometry):
                if play != clip:
                    continue
                if not reader.set(cv2.CAP_PROP_POS_FRAMES, start):
                    raise ValueError("Cannot find the start of the pass")
                for n in range(start, end + 1):
                    ok, bgr = reader.read()
                    if (
                        not ok
                        or bgr.shape[:2] != (h, w)
                        or reader.get(cv2.CAP_PROP_POS_FRAMES) != n + 1
                    ):
                        raise ValueError(f"Missing exposure {clip}/{n}")
                    ok, encoded = cv2.imencode(
                        ".webp", bgr, [cv2.IMWRITE_WEBP_QUALITY, 95]
                    )
                    if not ok:
                        raise ValueError(f"Cannot prepare exposure {clip}/{n}")
                    frames[n] = base64.b64encode(encoded).decode("ascii")
        finally:
            reader.release()
        images[clip] = frames
    return images


def cross_stills(directory):
    # Keep only the midfield crops around O2's launch, the mark and O9.
    images = {}
    for side in SIDES:
        spec = PASS[side]
        path = directory / (spec["file"] + ".mp4")
        with path.open("rb") as stream:
            if hashlib.file_digest(stream, "sha256").hexdigest() != spec["sha256"]:
                raise ValueError("Unexpected O2 pass camera")
        x, y, w, h = spec["crop"]
        cap = cv2.VideoCapture(str(path))
        frames = {}
        first = 2 * RELEASE + SHIFT if side == "left" else RELEASE
        try:
            cap.set(cv2.CAP_PROP_POS_FRAMES, first)
            last = PASS["right"]["windows"][-1][0]
            for n in range(first, (2 * last + SHIFT if side == "left" else last) + 1):
                ok, image = cap.read()
                if not ok or image.shape[:2] != (1080, 1920) or cap.get(cv2.CAP_PROP_POS_FRAMES) != n + 1:
                    raise ValueError("Missing O2 pass exposure")
                ok, encoded = cv2.imencode(".webp", image[y:y+h, x:x+w], [cv2.IMWRITE_WEBP_QUALITY, 98])
                if not ok:
                    raise ValueError("Cannot prepare midfield crop")
                frames[n] = base64.b64encode(encoded).decode("ascii")
        finally:
            cap.release()
        images[side] = frames
    return images


def broadcast_stills(directory):
    """Keep the second view of O9 local, registered to the last separate rim."""
    from reception_camera import PLAY, SHOT, extract
    from reception_flight import registration

    source = directory / PLAY["broadcast"]
    if not source.is_file():
        return None
    extract(source)
    transforms = registration()
    frames = {}
    cap = cv2.VideoCapture(str(SHOT))
    try:
        for n in range(PLAY["first"], PLAY["reference"] + 3):
            ok, bgr = cap.read()
            if not ok or bgr.shape[:2] != (1080, 1920):
                raise ValueError("Missing view of O9 in the broadcast")
            image = cv2.warpPerspective(bgr, transforms[n], (1920, 1080), flags=cv2.INTER_CUBIC)
            ok, encoded = cv2.imencode(".webp", image, [cv2.IMWRITE_WEBP_QUALITY, 98])
            if not ok:
                raise ValueError("Cannot prepare reception exposure")
            frames[n] = base64.b64encode(encoded).decode("ascii")
    finally:
        cap.release()
    return frames


def local_review(geometry, directory):
    player = (ROOT / "Play.html").read_text(encoding="utf8")
    slot = '<div id="readPanel" hidden>'
    if player.count(slot) != 1 or 'id="readFilm"' not in player:
        raise ValueError("Build Play.html with the UFA field camera first")
    images = local_stills(geometry, directory)
    images["cross"] = cross_stills(directory)
    if high := broadcast_stills(directory):
        images["broadcast"] = high
    footage = json.dumps(images, separators=(",", ":"))
    local = player.replace(
        slot,
        f'<script id="ufaFootage" type="application/json">{footage}</script>{slot}',
    ).replace('href="reports/', 'href="../reports/').replace(
        'href="WHOLE-PLAY.md"', 'href="../WHOLE-PLAY.md"'
    )
    path = ROOT / "artifacts/Review.html"
    path.parent.mkdir(exist_ok=True)
    path.write_text(local, encoding="utf8", newline="\n")
    print(path)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--local",
        action="store_true",
        help="Build a private replay with UFA source footage",
    )
    parser.add_argument("--videos", type=Path, default=ROOT / "data/reference/video")
    args = parser.parse_args()
    if args.local:
        local_review(json.loads(LENS.read_text()), args.videos)
    else:
        (ROOT / "examples/cross-view.json").write_text(
            json.dumps(midfield_lenses(), allow_nan=False, indent=2) + "\n",
            encoding="utf8", newline="\n",
        )
        LENS.write_text(
            json.dumps(field_view(), allow_nan=False, indent=2) + "\n",
            encoding="utf8",
            newline="\n",
        )
