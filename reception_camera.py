"""Register the second camera on the O12 to O9 reception."""

import hashlib
import json
import subprocess

import cv2
import numpy as np

from camera_flight import ROOT
from sun_flight import save

PLAY = json.loads((ROOT / "examples/reception-views.json").read_text())
BROADCAST = ROOT / "data/reference/video" / PLAY["broadcast"]
SHOT = ROOT / "artifacts/high-camera/reception.mkv"


def extract(video=BROADCAST):
    with video.open("rb") as source:
        if hashlib.file_digest(source, "sha256").hexdigest() != PLAY["sha256"]:
            raise ValueError("Expected the 60000/1001 UFA highlight cut")
    SHOT.parent.mkdir(parents=True, exist_ok=True)
    # The tracking recording and the broadcast have different video start
    # timestamps. All sightings use zero-based decoded exposure numbers.
    first = PLAY["first"]
    last = 3478
    subprocess.run([
        "ffmpeg", "-v", "error", "-threads", "4", "-i", str(video), "-y",
        "-vf", f"trim=start_frame={first}:end_frame={last + 1},setpts=PTS-STARTPTS",
        "-frames:v", str(last - first + 1), "-an", "-c:v", "ffv1",
        "-threads:v", "4", "-fps_mode", "passthrough", str(SHOT)
    ], check=True)


def disc_before_grip(frame, image):
    """The white rim is separate from O9's gloves through broadcast frame 3117."""
    strip = image[633:692, 1280:1390]
    rows = []
    for threshold in (142, 165):
        mask = cv2.threshold(strip, threshold, 255, cv2.THRESH_BINARY)[1]
        _, _, areas, centres = cv2.connectedComponentsWithStats(mask)
        rim = [i for i, (_, _, w, h, size) in enumerate(areas)
               if i and 12 <= w <= 29 and h < 11 and size > 20]
        if len(rim) != 1:
            raise ValueError(f"Ambiguous rim in broadcast frame {frame}")
        i, = rim
        u, v = np.round(centres[i] + [1280, 633], 1)
        rows.append(dict(frame=frame, threshold=threshold, u=u, v=v, area=areas[i, 4]))
    return rows


def filmed_marks():
    """Use the broadcast pan after the catch to see the UFA midfield marks."""
    broadcast = cv2.VideoCapture(str(SHOT))
    seen = {}
    disc = []
    try:
        for n in range(PLAY["first"], 3479):
            if n > PLAY["last"] and n not in (3244, 3418, 3478):
                if not broadcast.grab():
                    raise ValueError("Missing pan across midfield")
                continue
            ok, image = broadcast.read()
            if not ok or image.shape[:2] != (1080, 1920):
                raise ValueError("Missing broadcast view")
            grey = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
            if n <= PLAY["reference"]:
                disc.extend(disc_before_grip(n, grey))
            # The network score strip and ticker stay in place as the camera pans.
            mask = np.zeros_like(grey)
            mask[:923, 10:1910] = 255
            pts, features = cv2.SIFT_create(nfeatures=7400, contrastThreshold=.026).detectAndCompute(
                grey, mask
            )
            seen[n] = np.float32([p.pt for p in pts]), features
        if broadcast.grab():
            raise ValueError("Unexpected broadcast duration")
    finally:
        broadcast.release()
    return seen, disc


def register_shot(seen):
    goal, features = seen[PLAY["reference"]]
    for n, (points, query) in seen.items():
        if n == PLAY["reference"]:
            pan = np.eye(3)
            count = len(points)
        else:
            matches = cv2.BFMatcher().knnMatch(query, features, k=2)
            clear = [a for a, b in matches if a.distance < .72 * b.distance]
            here = points[[a.queryIdx for a in clear]]
            there = goal[[a.trainIdx for a in clear]]
            pan, inliers = cv2.findHomography(
                here, there, cv2.USAC_MAGSAC, 2., maxIters=10000, confidence=.999
            )
            if pan is None or int(inliers.sum()) < 40:
                raise ValueError(f"Unresolved camera pan at {n}")
            count = int(inliers.sum())
        yield dict(frame=n, inliers=count, **{f"h{i}": p for i, p in enumerate(pan.ravel())})


if __name__ == "__main__":
    cv2.setNumThreads(3)
    extract()
    seen, disc = filmed_marks()
    save("reception-pan", register_shot(seen))
    save("reception-rim", disc)
