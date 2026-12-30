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
from pass_clock import CAMERAS
from pass_sightlines import WINDUP, unpaired
from receiver_shadow import reception_pairs
from return_flight import lighting, observations

VIDEOS = {2: "uf3.mp4", 5: "q4r.mp4"}
LENS = ROOT / "examples/field-view.json"


def field_view():
    rms, k, distortion, (rv,), (tv,) = field_calibration(FILM)
    w, h = FILM["size"]
    if np.any(distortion) or not np.allclose(
        k, [[k[0, 0], 0, (w - 1) / 2], [0, k[0, 0], (h - 1) / 2], [0, 0, 1]]
    ):
        raise ValueError("The UFA view needs the centred, fixed camera")
    directions = Rotation.from_rotvec(rv.ravel())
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
        if (clip, number) == (5, 2):
            n, u, v, _ = np.loadtxt(WINDUP, delimiter=",", skiprows=1)[-1]
            if n != movie["release"][1]:
                raise ValueError("O10 release sighting uses a different exposure")
            disc[int(n)] = [u, v]
    return {
        "size": FILM["size"],
        "rate": FILM["rate"],
        "rms": rms,
        "f": k[0, 0],
        "position": directions.inv().apply(-tv.ravel()).tolist(),
        "orientation": directions.as_quat().tolist(),
        "passes": views,
    }


def film_windows(geometry):
    num, den = geometry["rate"]
    for play in json.loads((ROOT / "examples/airborne-checks.json").read_text()):
        clip = play["clip"]
        view = geometry["passes"][f"{clip}-{play['pass']}"]
        last = view["video"] + round((play["tag"] - view["track"]) * num / (10 * den))
        yield clip, view["video"], last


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


def local_review(geometry, directory):
    player = (ROOT / "Play.html").read_text(encoding="utf8")
    slot = '<div id="readPanel" hidden>'
    if player.count(slot) != 1 or 'id="readFilm"' not in player:
        raise ValueError("Build Play.html with the UFA field camera first")
    footage = json.dumps(local_stills(geometry, directory), separators=(",", ":"))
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
        help="Build a private replay with the two source clips",
    )
    parser.add_argument("--videos", type=Path, default=ROOT / "data/reference/video")
    args = parser.parse_args()
    if args.local:
        local_review(json.loads(LENS.read_text()), args.videos)
    else:
        LENS.write_text(
            json.dumps(field_view(), allow_nan=False, indent=2) + "\n",
            encoding="utf8",
            newline="\n",
        )
