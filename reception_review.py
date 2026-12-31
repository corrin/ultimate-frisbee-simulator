"""Score the full team's O9 reach in both UFA cameras before the first overlap."""

import csv
import json
from functools import lru_cache

import numpy as np
from numpy.linalg import norm
from scipy.interpolate import make_interp_spline

from field_view import field_optics
from pass_sightlines import bearings
from reception_body import VIDEO
from reception_check import broadcast_view
from reception_cut import DELAY, PAN, RELEASE, jump_line
from reception_flight import PLAY, RATE, ROOT, during_pan, lighting, plates, rig
from sun_flight import save

GROUPS = {"broadcast": "lines", "broadcast-feet": "feet"}
PINCERS = {"pincer": "lines", "pincer-feet": "feet"}
VIEWS = {**GROUPS, **PINCERS}


def table(stem):
    with (ROOT / "reports" / (stem + ".csv")).open(newline="") as f:
        return list(csv.DictReader(f))


@lru_cache
def approach(group, hz):
    entries = [r for r in table(group + "-rim-reach") if int(r["hz"]) == hz]
    t = np.array([float(r["t"]) for r in entries])
    summary, = table(f"sweep-{group}-2-4-{hz}-rim-play")
    if (len(entries) < 2 or not np.allclose(t, np.arange(len(t)) / hz, rtol=0, atol=1e-12)
            or any(int(r["tick"]) != i or r["id"] != "9" for i, r in enumerate(entries))
            or summary["ids"] != "9" or summary["variant"] != "rim"
            or float(summary["stopAt"]) != t[-1] or float(summary["through"]) != t[-2]):
        raise ValueError("Incomplete hand and disc clock")
    # Do not interpolate a measured point across the first overlap. The final
    # two samples are retained separately to audit the proposed grip.
    marks = {}
    for name in ("runner", "hips", "left", "right", "ankleL", "ankleR", "plate"):
        axes = ("X", "Y") if name == "runner" else ("X", "Y", "Height")
        path = np.array([[float(r[name + axis]) for axis in axes] for r in entries])
        marks[name] = make_interp_spline(t[:-1], path[:-1], k=1)
    return marks, t[-2], entries[-1]


def visible_wrists(group, hz):
    body, end, _ = approach(group, hz)
    yield from wrist_errors(group, hz, body, end)


def wrist_errors(group, hz, body, end):
    for (field, _), side in zip(rig(VIEWS[group], PAN), ("high", "right"), strict=True):
        marks = np.array(PLAY["wrists"][side])
        frames = marks[:, 0]
        video = (frames - DELAY) / 2 if side == "high" else frames
        when = (video - RELEASE) * RATE
        visible = (when >= 0) & (when <= end)
        gaps = []
        for hand, i in (("left", 1), ("right", 3)):
            points = marks[:, i:i+2]
            if side == "high":
                points = during_pan(frames, points)
            centre, rays = bearings(points[visible], film=field)
            gaps.append(norm(np.cross(body[hand](when[visible]) - centre, rays), axis=1))
        for f, n, t, left, right in zip(frames[visible], video[visible], when[visible],
                                        *gaps, strict=True):
            yield dict(group=group, hz=hz, camera=side, frame=f, video=n, t=t,
                       left=left, right=right)


def run_up(group, hz):
    source = VIEWS[group]
    body, end, _ = approach(group, hz)
    hips, _, speed, _ = jump_line(source, "body7")
    locations = dict(zip(VIDEO, hips, strict=True))
    f, video, origin, rays, both, sites = broadcast_view(source, PAN, 142, DELAY)
    t = (video - RELEASE) * RATE
    if min(t) < 0 or max(t) > end:
        raise ValueError("The disputed reach cuts off a disc sighting")
    stereo = dict(zip(video[both], sites, strict=True))
    disc = body["plate"](t)
    for i, n in enumerate(video):
        row = dict(group=group, hz=hz, frame=f[i], video=n, t=t[i], used=n <= 435,
                   high=norm(np.cross(disc[i] - origin, rays[i])))
        if n in stereo:
            point = stereo[n]
            target = locations[n]
            model = body["hips"](t[i])
            runner = body["runner"](t[i])
            row.update(stereo=norm(disc[i] - point), height=abs(disc[i, 2] - point[2]),
                       runner=norm(runner - target[:2]), hip=norm(model - target),
                       hipHeight=model[2] - target[2], speed=norm(speed),
                       ankleGap=norm(body["ankleL"](t[i]) - body["ankleR"](t[i])))
        yield row


def clear_approach(row):
    # Only IPC additive CCD can trigger the 16- and 32-way rim checks.
    if (any(row[k] != "False" for k in ("three", "ipc", "tight"))
            or not 0 < float(row["gap"]) < np.inf):
        return False
    return (row["additive"], row["parts"], row["clear"]) in {
        ("False", "0", "0"), ("True", "48", "48")
    }


def contact_check(group, hz):
    _, end, last = approach(group, hz)
    pairs = table(f"sweep-{group}-2-4-{hz}-rim-pairs")
    relevant = [r for r in pairs if (r["a"], r["b"]) == ("9", "0")]
    before, touch = relevant[-2:]
    if (not np.isclose(int(before["tick"]) / hz, end) or touch["tick"] != last["tick"]
            or int(touch["tick"]) != int(before["tick"]) + 1
            or not clear_approach(before)
            or any(touch[k] != "True" for k in ("three", "ipc", "tight", "additive"))
            or float(touch["gap"]) != 0):
        raise ValueError("Expected an independently checked hand overlap")
    fingers, = [r for r in table(group + "-rim-intersection") if int(r["hz"]) == hz]
    if (fingers["tick"] != touch["tick"] or fingers["id"] != "9"
            or float(fingers["t"]) != float(last["t"]) or not fingers["joints"]
            or not all(np.isfinite(float(fingers[k])) and float(fingers[k]) >= 0 for k in ("leftGap", "rightGap"))
            or any((float(fingers[key]) == 0) != any(j.endswith(side) for j in fingers["joints"].split())
                   for key, side in (("leftGap", "_L"), ("rightGap", "_R")))):
        raise ValueError("O9 hand patches disagree with the athlete intersection")
    summary, = table(f"sweep-{group}-2-4-{hz}-rim-play")
    sphere, = table(f"sweep-{group}-2-4-{hz}-surface-play")
    early, count = float(summary["capsuleAt"]), int(summary["capsules"])
    if early != float(sphere["stopAt"]) or not 0 <= early <= float(last["t"]) or count <= 0:
        raise ValueError("The early warning is outside O9's rim check")
    alerts = {}
    if early == 0:
        reach = [r for r in table(group + "-rim-reach") if int(r["hz"]) == hz]
        alerts["envelope"] = [[int(r["tick"]), int(r["envelope"])] for r in reach if r["envelope"]]
        warnings = alerts["envelope"]
        if (len(warnings) != count or warnings[0] != [0, 12]
                or warnings[-1] != [int(last["tick"]), 9]
                or any(player not in (12, 9) for tick, player in warnings)):
            raise ValueError("The release and arrival warnings disagree")
    return dict(lastClear=float(before["gap"]), through=end, at=float(last["t"]), **alerts,
                capsuleAt=early, capsules=count,
                leftGap=float(fingers["leftGap"]), rightGap=float(fingers["rightGap"]),
                joints=fingers["joints"],
                shift=float(last["gap"]), tilt=float(last["normalAngle"]),
                speed=float(last["incomingSpeed"]))


def camera_card(group):
    source = VIEWS[group]
    (high, _), (right, _) = rig(source, PAN)
    f, rim = plates(142)
    card = dict(high=field_optics(high), right=field_optics(right), light=lighting(source)[1].tolist(),
                first=int(f[0]), last=int(f[-1]) + (3 if group in PINCERS else 2), offset=DELAY,
                disc={int(i): xy.tolist() for i, xy in zip(f, rim, strict=True)})
    for hz in (120, 240):
        fit, = [r for r in table(f"reception-paired-{hz}") if
                r["source"] == source and int(r["rim"]) == int(r["threshold"]) == 142
                and int(r["delay"]) == DELAY and int(r["pan"]) == PAN and int(r["through"]) == 435]
        checks = list(run_up(group, hz))
        # The separate model run samples fractional ticks by advancing a copy.
        # The observer interpolates the team's stored positions at those times.
        for key in ("stereo", "high"):
            worst = max(r[key] for r in checks if key in r)
            if abs(worst - float(fit[key])) > .001:
                raise ValueError("Independent flight did not match the team reach")
        card[hz] = dict(contact_check(group, hz), **{k: float(fit[k]) for k in
                        ("rightHeld", "highHeld", "stereo")}, runner=checks[-1]["runner"])
    return card


if __name__ == "__main__":
    cards = {group: camera_card(group) for group in VIEWS}
    (ROOT / "examples/reception-review.json").write_text(
        json.dumps(cards, allow_nan=False, indent=2) + "\n", encoding="utf8", newline="\n"
    )
    for key, compute in (("hands", visible_wrists), ("arrival", run_up)):
        save("reception-" + key, (r for group in VIEWS for hz in (120, 240)
                                   for r in compute(group, hz)))
