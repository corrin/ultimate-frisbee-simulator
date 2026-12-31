"""Compare each photographed Ultimate lineup with the simulated bodies from the same view."""

import csv
import hashlib
import json
import subprocess
from pathlib import Path

import cv2
from playwright.sync_api import sync_playwright

from field_view import VIDEOS
from jersey_check import facing_group, intervening

ROOT = Path(__file__).resolve().parent
FILM = ROOT / "artifacts" / "facing"


def exposures(group="facing"):
    cameras = json.loads((ROOT / "examples/pass-cameras.json").read_text())
    extra = json.loads((ROOT / "examples/whole-view.json").read_text())
    with (ROOT / "reports/registered-play.csv").open() as f:
        stops = {(int(s["clip"]), int(s["pass"])): s for s in csv.DictReader(f)
                 if s["hz"] == "120"}
    for cam, check in zip(cameras, extra, strict=True):
        clip = cam["clip"]
        if check["clip"] != clip:
            raise ValueError("Wrong end of the field")
        filename = ROOT / "data/reference/video" / VIDEOS[clip]
        with filename.open("rb") as stream:
            if hashlib.file_digest(stream, "sha256").hexdigest() != cam["sha256"]:
                raise ValueError("Unexpected recording")
        with_marks = dict(cam["feet"] + check["feet"])
        for number, window in enumerate(cam["passes"], 1):
            if (clip, number) not in stops:
                continue
            stop = stops[clip, number]
            release = window["release"][1]
            last = float(stop["through"])
            marks = intervening(clip, number, with_marks) if group == "facing-verify" else with_marks
            if not marks:
                continue
            # A shirt estimate tests the rendered pose at the nearest tick.
            # The comparison with film also needs the exposure inside the run.
            sightings = {n: people for n, people in sorted(marks.items())
                         if 0 <= (n - release) * 1001 / 30000 < float(stop["reviewAt"])
                         and round((n - release) * 1001 * 120 / 30000) <= round(last * 120)}
            if group == "facing-verify" and len(sightings) != len(marks):
                raise ValueError("Validation exposure outside the shared run")
            yield clip, number, filename, last, sightings


def photograph(page, play, filename, through, sightings):
    clip, number = play["clip"], play["number"]
    page.evaluate("options => review.begin(options)", dict(play=play, last=through, hz=120))
    source = cv2.VideoCapture(str(filename))
    try:
        for n, marks in sightings.items():
            if not source.set(cv2.CAP_PROP_POS_FRAMES, n):
                raise ValueError("Missing photographed lineup")
            ok, frame = source.read()
            if not ok or frame.shape[:2] != (1080, 1920) or source.get(cv2.CAP_PROP_POS_FRAMES) != n + 1:
                raise ValueError("Missing exposure")
            if len(marks) != len({m[0] for m in marks}):
                raise ValueError("Repeated runner in photograph")
            bodies = page.evaluate("n => review.show(n)", n)
            if len(bodies) != 14:
                raise ValueError("Incomplete simulated lineup")
            page.locator("canvas").screenshot(path=FILM / f"sim-{clip}-{n}.png")
            if not cv2.imwrite(str(FILM / f"film-{clip}-{n}.png"), frame):
                raise ValueError("Failed to cache the original exposure")
            feet = {i: (u, v) for i, u, v in marks}
            for body in bodies:
                u, v = feet.get(body["id"], (None, None))
                yield dict(clip=clip, number=number, video=n, footU=u, footV=v, **body)
    finally:
        source.release()


def collect(group="facing"):
    FILM.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        ["node", "--input-type=module", "-e",
         """import {build} from 'esbuild';
         await build({stdin:{contents:`import {facingReview} from './play/facing-view.js';
         window.review=facingReview(document.querySelector("canvas"));`,resolveDir: process.cwd()},
         bundle:true,format:'esm',
         outfile:'artifacts/facing/test.js'});"""],
        check=True, cwd=ROOT,
    )
    cases = json.loads((ROOT / "examples/registered.json").read_text())
    runs = {(p["clip"], p["number"]): p for p in cases}
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True, channel="chromium", args=[
            "--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11",
        ])
        page = browser.new_page(viewport=dict(width=1920, height=1080))
        page.context.set_offline(True)
        page.set_content('<body style="margin:0"><canvas></canvas></body>')
        page.on("pageerror", lambda error: print(error, flush=True))
        page.add_script_tag(path=FILM / "test.js", type="module")
        page.wait_for_function("!!window.review")
        for clip, number, filename, through, sightings in exposures(group):
            print(clip, number, list(sightings), flush=True)
            yield from photograph(page, runs[clip, number], filename, through, sightings)
        browser.close()


if __name__ == "__main__":
    group = facing_group()
    rows = list(collect(group))
    with (ROOT / f"reports/{group}-frames.csv").open("w", newline="") as out:
        writer = csv.DictWriter(out, fieldnames=list(rows[0]), lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)
