"""Test whether each photographed Ultimate chase is compatible with both UFA views."""

import argparse
import csv
import hashlib
import json
from itertools import product
from pathlib import Path

import cv2
import numpy as np
from scipy.interpolate import make_interp_spline
from scipy.linalg import lstsq

from fit_cuts import pass_track
from pass_clock import CAMERAS
from team_sightlines import hip_miss, read
from track_clock import ROOT, runners


PLAY = json.loads((ROOT / "examples/chase-edges.json").read_text())
RIGHT = next(v for v in CAMERAS if v["clip"] == PLAY["clip"])


def display_change(path, digest, board):
    """Verify the ad change independently of the runners and their track."""
    with path.open("rb") as stream:
        if hashlib.file_digest(stream, "sha256").hexdigest() != digest:
            raise ValueError("Wrong UFA recording")
    x, y, w, h = board["window"]
    first, last = board["change"]
    stream = cv2.VideoCapture(str(path))
    levels = []
    try:
        for t in range(last + 3):
            if not stream.grab():
                raise ValueError("Missing LED exposure")
            if t >= first - 3:
                ok, frame = stream.retrieve()
                if not ok:
                    raise ValueError("Missing frame at the midfield board")
                levels.append(frame[y:y + h, x:x + w, 0].mean())
    finally:
        stream.release()
    # Red sponsor strip to blue Shred panels. A partial refresh is visible at left.
    if np.min(np.diff(levels)[2:3 + last - first]) <= 5 or np.ptp(levels[:3]) >= 5:
        raise ValueError("Unresolved scoreboard transition")
    return levels


def camera_offset():
    """Left exposure at the start of roster zero, timed on the midfield board."""
    board = PLAY["display"]
    left = np.mean(board["left"]["change"])
    right = board["right"]["change"][0] - 0.5
    return 2 * RIGHT["offset"] + round(left - 2 * right)


def lineup_edges(actor):
    """A left exposure is one sixth of a UFA roster interval."""
    return tuple(round((actor[k][1] - camera_offset()) / 6) for k in ("exit", "entry"))


def edge_choices(actor):
    """Check both edges against one common clock shift of up to a right exposure."""
    pairs = set()
    for shift in range(-2, 3):
        def frames(edge):
            lo, _, hi = actor[edge]
            return {round((f - camera_offset() - shift) / 6) for f in range(lo, hi + 1)}
        pairs.update(product(frames("exit"), frames("entry")))
    return sorted(pairs)


def journeys():
    """O9 does not have D1's paired exit and return. Try that bracket as a control."""
    for actor in PLAY["leavesAndReturns"]:
        yield actor["id"], lineup_edges(actor)
    yield PLAY["control"], lineup_edges(PLAY["leavesAndReturns"][0])


def excursion(track, boundaries):
    """Distance vector from the straight run between the two edge sightings."""
    a, b = boundaries
    if not 0 <= a < b < len(track):
        raise ValueError("Missing edge of the chase")
    part = np.arange(a, b + 1)
    chord = make_interp_spline([a, b], track[[a, b]], k=1)(part)
    deviation = np.zeros_like(track)
    deviation[part] = track[part] - chord
    return deviation


def hip_trials(poses, actor, model):
    rows = poses[(poses["clip"] == 2) & (poses["id"] == actor) & (poses["model"] == model)]
    rows.sort(order="frame")
    frame = rows["frame"]
    if np.any(np.diff(frame) <= 0) or np.any(3 * frame + RIGHT["offset"] != rows["video"]):
        raise ValueError("Misaligned pursuit observation")
    return frame, np.c_[rows["hipsU"], rows["hipsV"]]


def edge_trials(verification):
    """Use the same core sightings for all timings of an excursion."""
    start, path, _ = pass_track(2, 4)
    xy = runners(2)[:, :, :2]
    for actor in PLAY["leavesAndReturns"]:
        player = actor["id"]
        track = xy[:, player - 1]
        nominal = lineup_edges(actor)
        pairs = edge_choices(actor)
        frame, sights = hip_trials(verification, player, "soccer")
        inside = (frame > max(a for a, _ in pairs)) & (frame < min(b for _, b in pairs))
        frame = frame[inside]
        during = (frame >= start) & (frame < start + len(path))
        shifts = np.array([excursion(track, pair) for pair in pairs])
        positions = track + shifts
        misses = abs(hip_miss(sights[inside], positions[:, frame], "fixed"))
        raw = abs(hip_miss(sights[inside], track[frame], "fixed"))
        discrepancy = np.linalg.norm(shifts - shifts[pairs.index(nominal)], axis=-1)
        for i, (a, b) in enumerate(pairs):
            # A useful interior correction can still leave an impossible
            # change of pace when the other camera regains the runner.
            jumps = 10 * np.linalg.norm(np.diff(positions[i], n=2, axis=0), axis=-1)
            for label, chosen in (("pass", during), ("core", np.ones_like(during))):
                m = misses[i, chosen]
                yield dict(
                    id=player, first=a, last=b, nominal=(a, b) == nominal,
                    span=label, count=len(m), published=np.median(raw[chosen]),
                    median=np.median(m), peak=max(m), over10=sum(m > 0.10),
                    spread=max(discrepancy[i, frame[chosen]]),
                    exitVelocityChange=jumps[a - 1], entryVelocityChange=jumps[b - 1],
                )


def comparison_rows(pilot, verification):
    """Fit outside the O12 throw. Test fresh views and retain all misses."""
    start, path, _ = pass_track(2, 4)
    finish = start + len(path) - 1
    xy = runners(2)[:, :, :2]
    for actor, bracket in journeys():
        a, b = bracket
        track = xy[:, actor - 1]
        shift = excursion(track, bracket)
        # A half-share in a straight interpolant would halve every departure
        # from the line. Fit the gain separately to test that hypothesis.
        f, sights = hip_trials(pilot, actor, "soccer")
        train = (f > a) & (f < b) & ((f < start) | (f > finish))
        o = hip_miss(sights[train], track[f[train]], "fixed")
        d = hip_miss(sights[train], track[f[train]] + shift[f[train]], "fixed") - o
        if len(o) < 5 or np.linalg.norm(d) < 0.1:
            raise ValueError("Not enough views of this cut")
        gain = lstsq(d[:, None], -o)[0].item()
        for model in ("soccer", "body7"):
            seen = set()
            for batch, poses in [("scout", pilot), ("between", verification)]:
                frame, sites = hip_trials(poses, actor, model)
                if not seen.isdisjoint(frame):
                    raise ValueError("Reused pursuit frame")
                seen.update(frame)
                for lens in ("fixed", "field", "radial"):
                    raw = hip_miss(sites, track[frame], lens)
                    test = hip_miss(sites, track[frame] + shift[frame], lens)
                    for i, t in enumerate(frame):
                        if not a < t < b:
                            continue
                        yield dict(
                            clip=2, id=actor, model=model, lens=lens, first=a, last=b,
                            frame=t, video=t * 3 + RIGHT["offset"], batch=batch,
                            during=start <= t <= finish, control=actor == PLAY["control"],
                            raw=raw[i], doubled=test[i], fit=raw[i] + gain * (test[i] - raw[i]),
                            gain=gain, x=track[t, 0], y=track[t, 1],
                            dx=shift[t, 0], dy=shift[t, 1],
                        )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--video", type=Path, help="Folder with both original UFA cameras")
    args = parser.parse_args()
    if args.video:
        for key, file, digest in [("left", PLAY["left"], PLAY["sha256"]),
                                  ("right", "uf3.mp4", RIGHT["sha256"])]:
            print(key, display_change(args.video / file, digest, PLAY["display"][key]))
    pilot = np.concatenate([read("pursuit"), read("check")])
    verification = read("pursuit-check")
    for name, trials in [("camera", comparison_rows(pilot, verification)),
                         ("timing", edge_trials(verification))]:
        rows = list(trials)
        with (ROOT / f"reports/chase-{name}.csv").open("w", newline="") as stream:
            writer = csv.DictWriter(stream, fieldnames=list(rows[0]), lineterminator="\n")
            writer.writeheader()
            writer.writerows(rows)
        print(name, len(rows))
