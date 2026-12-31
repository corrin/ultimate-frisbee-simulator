"""Compare receiving hands around annotated UCF101 Frisbee catches."""

import argparse
import csv
import json
from pathlib import Path
import re
import subprocess

import cv2
import numpy as np

from reception_keypoints import ROOT, sightings

BOOK = json.loads((ROOT / "examples/catch-moments.json").read_text())
# The simulated disc diameter supplies a scale at the disc plane only.
# Neither depth nor camera calibration is available in these recordings.
DIAMETER_CM = 27.3
OFFSETS = (0, -2, 2)


def catch_frames(annotations):
    labels = {}
    for line in annotations.read_text().splitlines():
        if not line.startswith("FrisbeeCatch/"):
            continue
        name, at, split = line.split()
        clip = Path(name).name
        if clip in labels or int(at) < 1 or not split:
            raise ValueError("Expected a single completion label for " + clip)
        labels[clip] = int(at)
    if len(labels) != 125:
        raise ValueError("Expected the 125 UCF101 Frisbee completion moments")
    return labels


def recordings(folder, labels):
    clips = {}
    for source in folder.rglob("v_FrisbeeCatch_*.avi"):
        if source.stem not in labels:
            continue
        if source.stem in clips:
            raise ValueError("Repeated Frisbee clip " + source.stem)
        clips[source.stem] = source
    if clips.keys() != labels.keys():
        raise ValueError("Incomplete UCF101 Frisbee recordings")
    return clips


def catches(folder, labels):
    clips = recordings(folder, labels)
    for case in BOOK["cases"]:
        clip = case["clip"]
        movie = cv2.VideoCapture(str(clips[clip]))
        try:
            if not movie.isOpened() or movie.get(cv2.CAP_PROP_FPS) != BOOK["rate"]:
                raise ValueError("Wrong clock on " + clip)
            for mark in case["observations"]:
                frame = labels[clip] + mark["offset"]
                movie.set(cv2.CAP_PROP_POS_FRAMES, frame - 1)
                ok, image = movie.read()
                if (not ok or list(image.shape[1::-1]) != BOOK["size"]
                        or movie.get(cv2.CAP_PROP_POS_FRAMES) != frame):
                    raise ValueError("Missing receiving frame on " + clip)
                keys = [(clip, mark["offset"], shift) for shift in OFFSETS]
                boxes = np.array([np.add(mark["box"], [x, 0, x, 0]) for x in OFFSETS], float)
                yield keys, boxes, image
        finally:
            movie.release()


def clock(source, at):
    # A repeat flagged by mpdecimate is a warning. Slow motion and
    # camera cuts can also separate video time from time on the field.
    process = subprocess.run([
        "ffmpeg", "-hide_banner", "-threads", "1", "-i", str(source),
        "-vf", "mpdecimate,showinfo", "-an", "-f", "null", "-",
    ], check=True, capture_output=True, text=True)
    kept = {round(float(s) * BOOK["rate"]) + 1 for s in
            re.findall(r"\bpts_time:\s*(\S+)", process.stderr)}
    if not kept or min(kept) != 1:
        raise ValueError("No video times on " + source.stem)
    return [source.stem, len(kept & set(range(at - 5, at + 1))),
            at - 2 in kept, at - 1 in kept, at in kept]


def marks_at_hands(case, mark, readings):
    from scipy.optimize import linear_sum_assignment
    from scipy.spatial.distance import cdist

    if mark["disc"] is None:
        raise ValueError("No disc scale for " + case["clip"])
    x, y, diameter = mark["disc"]
    if diameter <= 0 or len(mark["wrists"]) not in (1, 2):
        raise ValueError("Missing rim or wrist marks")
    factor = DIAMETER_CM / diameter
    wrists = np.array([readings[side + " Wrist"] for side in ("Left", "Right")])
    distances = cdist(mark["wrists"], wrists) * factor
    a, b = linear_sum_assignment(distances)
    errors = distances[a, b]
    near, far = sorted(np.linalg.norm(wrists - (x, y), axis=1) * factor)
    gap = float(np.linalg.norm(wrists[0] - wrists[1]) * factor)
    above = (y - wrists[:, 1]) * factor
    return [len(errors), np.max(errors), near, far, gap, min(above), max(above)]


def results():
    for pose in ("rtmw", "vitpose"):
        by_clip = {}
        with (ROOT / f"reports/catch-{pose}.csv").open(newline="") as f:
            for row in csv.DictReader(f):
                key = row["clip"], int(row["offset"]), int(row["crop"])
                by_clip.setdefault(key, {})[row["part"]] = [float(row[k]) for k in ("u", "v")]
        for case in BOOK["cases"]:
            for mark in case["observations"]:
                for dx in OFFSETS:
                    key = case["clip"], mark["offset"], dx
                    readings = by_clip.pop(key)
                    if len(readings) != 13 or not np.isfinite(list(readings.values())).all():
                        raise ValueError("Incomplete receiving pose")
                    if mark["disc"]:
                        yield [*key, pose, case["attempt"], *marks_at_hands(case, mark, readings)]
        if by_clip:
            raise ValueError("Unscored receiving poses")


def table(name, columns, rows):
    with (ROOT / f"reports/catch-{name}.csv").open("w", newline="") as f:
        writer = csv.writer(f, lineterminator="\n")
        writer.writerow(columns.split())
        writer.writerows(rows)


def local_footage(folder, labels):
    import base64

    clips = recordings(folder, labels)
    poses = {}
    for name in ("rtmw", "vitpose"):
        with (ROOT / f"reports/catch-{name}.csv").open(newline="") as f:
            for row in csv.DictReader(f):
                if row["part"].endswith(" Wrist") and row["crop"] == "0":
                    key = row["clip"], int(row["offset"])
                    poses.setdefault(key, {}).setdefault(name, []).append([float(row[k]) for k in ("u", "v")])
    with (ROOT / "reports/catch-moments.csv").open(newline="") as f:
        rows = list(csv.DictReader(f))
    films = []
    for case in BOOK["cases"]:
        clip = case["clip"]
        movie = cv2.VideoCapture(str(clips[clip]))
        at = labels[clip]
        frames = {}
        try:
            if not movie.isOpened() or movie.get(cv2.CAP_PROP_FPS) != BOOK["rate"]:
                raise ValueError("Wrong video rate at " + clip)
            movie.set(cv2.CAP_PROP_POS_FRAMES, at - 9)
            for offset in range(-8, 5):
                ok, image = movie.read()
                if (not ok or list(image.shape[1::-1]) != BOOK["size"] or
                        movie.get(cv2.CAP_PROP_POS_FRAMES) != at + offset):
                    raise ValueError("Missing play at " + clip)
                ok, encoded = cv2.imencode(".jpg", image, [cv2.IMWRITE_JPEG_QUALITY, 95])
                if not ok:
                    raise ValueError("Could not save " + clip)
                frames[offset] = base64.b64encode(encoded).decode("ascii")
        finally:
            movie.release()
        marks = {}
        for mark in case["observations"]:
            if not mark["disc"]:
                continue
            k = mark["offset"]
            crop = poses[clip, k]
            gaps = [float(r["gapCm"]) for r in rows if r["clip"] == clip and int(r["offset"]) == k]
            if (len(gaps) != 6 or set(crop) != {"rtmw", "vitpose"} or
                    any(len(w) != 2 for w in crop.values())):
                raise ValueError("Incomplete wrist evidence in " + clip)
            marks[k] = dict(manual=mark["wrists"], disc=mark["disc"], **crop,
                            gap=[min(gaps), max(gaps)])
        films.append(dict(clip=clip, title=case["title"], shirt=case["shirt"], note=case["note"],
                          before=case["observations"][0]["offset"], marks=marks, frames=frames))
    return dict(rate=BOOK["rate"], films=films)


def local_review(folder, labels):
    footage = local_footage(folder, labels)
    source = (ROOT / "artifacts/Catch-practice.html").read_text(encoding="utf8")
    slot = '<div id="catchesPanel" hidden>'
    if source.count(slot) != 1 or 'id="catchStudy"' not in source:
        raise ValueError("Build the catch practice player with the recording panel first")
    data = json.dumps(footage, separators=(",", ":")).replace("<", "\\u003c")
    local = source.replace(slot, f'<script id="catchFootage" type="application/json">{data}</script>{slot}')
    path = ROOT / "artifacts/Catch-film.html"
    path.write_text(local, encoding="utf8", newline="\n")
    print(path)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=["rtmw", "vitpose", "clock", "review", "local"])
    parser.add_argument("--weights", type=Path)
    parser.add_argument("--annotations", type=Path)
    parser.add_argument("--clips", type=Path)
    args = parser.parse_args()
    if args.action == "review":
        table("moments", "clip offset crop model attempt marks worstCm nearCm farCm gapCm lowerCm upperCm",
              list(results()))
    else:
        if not args.annotations or not args.clips:
            parser.error("Supply --clips and --annotations")
        labels = catch_frames(args.annotations)
        if args.action == "local":
            local_review(args.clips, labels)
        elif args.action == "clock":
            films = recordings(args.clips, labels)
            table("clock", "clip keptOfSix minusTwo minusOne label",
                  [clock(films[k], labels[k]) for k in sorted(labels)])
        elif args.weights:
            cv2.setNumThreads(2)
            rows = sightings(args.action, args.weights, catches(args.clips, labels))
            table(args.action, "clip offset crop model part u v score", list(rows))
        else:
            parser.error("Supply --weights")
