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
    for (field, _), side in zip(rig(GROUPS[group], PAN), ("high", "right"), strict=True):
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
    source = GROUPS[group]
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


def contact_check(group, hz):
    _, end, last = approach(group, hz)
    pairs = table(f"sweep-{group}-2-4-{hz}-rim-pairs")
    relevant = [r for r in pairs if (r["a"], r["b"]) == ("9", "0")]
    before, touch = relevant[-2:]
    if (not np.isclose(int(before["tick"]) / hz, end) or touch["tick"] != last["tick"]
            or int(touch["tick"]) != int(before["tick"]) + 1
            or before["parts"] != "48" or before["clear"] != "48" or not float(before["gap"]) > 0
            or any(touch[k] != "True" for k in ("three", "ipc", "tight", "additive"))
            or float(touch["gap"]) != 0):
        raise ValueError("Expected an independently checked hand overlap")
    return dict(lastClear=float(before["gap"]), through=end, at=float(last["t"]),
                shift=float(last["gap"]), tilt=float(last["normalAngle"]),
                speed=float(last["incomingSpeed"]))


def camera_card(group):
    source = GROUPS[group]
    (high, _), (right, _) = rig(source, PAN)
    f, rim = plates(142)
    card = dict(high=field_optics(high), right=field_optics(right), light=lighting(source)[1].tolist(),
                first=int(f[0]), last=int(f[-1]) + 2, offset=DELAY,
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
    cards = {group: camera_card(group) for group in GROUPS}
    (ROOT / "examples/reception-review.json").write_text(
        json.dumps(cards, allow_nan=False, indent=2) + "\n", encoding="utf8", newline="\n"
    )
    for key, compute in (("hands", visible_wrists), ("arrival", run_up)):
        save("reception-" + key, (r for group in GROUPS for hz in (120, 240)
                                   for r in compute(group, hz)))
