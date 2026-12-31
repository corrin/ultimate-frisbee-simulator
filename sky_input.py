"""Prepare calibrated crops of O9 during the high reception for GEM-X."""

import hashlib
import json
import subprocess

import cv2
import numpy as np

from camera_flight import FILM, ROOT, field_calibration

RUN = ROOT / "artifacts" / "high-camera"
RECORDING = ROOT / "data/reference/video/uf3.mp4"


def prepare():
    sky = json.loads((ROOT / "examples/sky-sights.json").read_text())
    metadata = json.loads((ROOT / "examples/pass-cameras.json").read_text())
    right, = [r for r in metadata if r["clip"] == sky["clip"]]
    with RECORDING.open('rb') as recording:
        if hashlib.file_digest(recording, "sha256").hexdigest() != right["sha256"]:
            raise ValueError("O9 requires the right UFA camera from clip 2")
    _, k, distortion, (r,), (t,) = field_calibration(FILM)
    if np.any(distortion):
        raise ValueError("Expected the rectilinear field calibration")
    head = [row[:3] for row in sky["head"]] + sky["lastHeadOnly"]
    time, u, v = np.asarray(head).T
    numbers = np.arange(time[0], time[-1]+1)
    # Same head-centred rectangle as the O9 RTMPose comparison.
    x = np.interp(numbers, time, u)
    y = np.interp(numbers, time, v)
    crop = np.column_stack((x - sky["width"]/2, y - 15, x + sky["width"]/2,
                            y + sky["height"] + 5))
    rotation = cv2.Rodrigues(r)[0]
    return dict(intrinsics=k.tolist(), rotation=rotation.tolist(), camera=(-rotation.T @ t.ravel()).tolist(),
                video=numbers.tolist(), crop=crop.tolist())


def segment(camera, path):
    # The UFATrack MP4 starts its video 122 ms into the file. Use exposure
    # numbers from the first decoded image. GEM contact IK requires 30 Hz.
    first, last = camera["video"][0], camera["video"][-1]
    subprocess.run([
        "ffmpeg", "-v", "error", "-y", "-i", str(RECORDING), "-an", "-filter:v",
        f"trim=start_frame={first}:end_frame={last+1},settb=expr=1/30,setpts=N",
        "-pix_fmt", "yuv420p", "-c:v", "ffv1", "-r", "30", "-fps_mode", "cfr", str(path)
    ], check=True)
    raw, selected = (cv2.VideoCapture(str(p)) for p in (RECORDING, path))
    try:
        for _ in range(first):
            if not raw.grab():
                raise ValueError("Missing approach to O9")
        for n in camera["video"]:
            read, before = raw.read()
            ok, after = selected.read()
            if not read or not ok or not np.array_equal(before, after):
                raise ValueError(f"O9 sideline exposure mismatch at {n}")
        if selected.grab() or selected.get(cv2.CAP_PROP_FPS) != 30:
            raise ValueError("Wrong number or timing of O9 exposures")
    finally:
        raw.release()
        selected.release()


if __name__ == "__main__":
    RUN.mkdir(parents=True, exist_ok=True)
    camera = prepare()
    segment(camera, RUN / "o9.mkv")
    (RUN / "camera.json").write_text(json.dumps(camera, indent=2) + "\n", encoding="utf8")
