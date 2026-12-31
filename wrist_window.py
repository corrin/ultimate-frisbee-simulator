"""Compare O9's wrists with the last distinct disc sightings from both cameras."""

import json
from functools import lru_cache
from itertools import product

import numpy as np
from numpy.linalg import norm

from cross_field import camera_pair
from pass_sightlines import bearings
from reception_body import VARIANTS, VIDEO, aligned, pair_sites
from reception_check import broadcast_view
from reception_clock import clock_range
from reception_cut import DELAY, PAN, RELEASE
from reception_flight import (PANS, PLAY, RATE, RIGHT_VIEWS, ROOT, SEQUENCE, broadcast,
                              during_pan, plates, rig)
from reception_review import VIEWS, approach, run_up, table, visible_wrists
from return_flight import observations
from sun_flight import save


@lru_cache
def hand_marks(side):
    return {f: np.reshape(uv, (2, 2)) for f, *uv in PLAY["wrists"][side]}


def offsets(pair, high, right, sites):
    gaps = []
    for marks, (lens, radial) in zip((high, right), pair, strict=True):
        centre, rays = bearings(marks.reshape(-1, 2), radial, lens)
        gaps.append(norm(np.cross(sites.reshape(-1, 3) - centre, rays), axis=1))
    return np.maximum(*gaps).reshape(sites.shape[:-1])


def wrist_sites(source, pan, delay):
    pair = rig(source, pan)
    left, right = (pair_sites(source, pan, delay, hand + " Wrist")
                   for hand in ("Left", "Right"))
    gaps = [offsets(pair, aligned("high", delay, part), aligned("right", 0, part), sites)
            for part, sites in zip(("Left Wrist", "Right Wrist"), (left, right), strict=True)]
    high, side = hand_marks("high"), hand_marks("right")
    for j, n in enumerate(VIDEO):
        frame = 2 * n + delay
        for i, (model, offset) in enumerate(VARIANTS):
            yield (int(n), model, offset, np.stack([left[i, j], right[i, j]]),
                   (gaps[0][i, j], gaps[1][i, j]))
        if frame in high and n in side:
            uv = broadcast(frame, high[frame])
            hands = camera_pair(uv, side[n], pair)
            yield int(n), "manual", None, hands, offsets(pair, uv, side[n], hands)


@lru_cache
def simulated(hz, t, group="broadcast"):
    body, end, _ = approach(group, hz)
    if not 0 <= t <= end:
        raise ValueError("Wrist check outside the separate poses")
    return np.stack([body[hand](t) for hand in ("left", "right")]) - body["plate"](t)


def relative_reach():
    # Hold the same team replay and flight while varying the interpretation
    # of the photographs. Only pair hands and disc seen on the same frames.
    right_rim = {n: (x, y) for n, x, y, *_ in observations(SEQUENCE)}
    for source, pan, delay in product(RIGHT_VIEWS, PANS, clock_range()):
        marks = list(wrist_sites(source, pan, delay))
        for threshold in (142, 165):
            frames, video, _, _, both, disc = broadcast_view(source, pan, threshold, delay)
            high = plates(threshold)[1][both]
            side = np.array([right_rim[n] for n in video[both]])
            gap = offsets(rig(source, pan), high, side, disc)
            positions = {n: (f, xyz, miss)
                         for n, f, xyz, miss in zip(video[both], frames[both], disc, gap, strict=True)}
            for n, model, offset, wrists, wrist_gap in marks:
                if n not in positions:
                    continue
                t = (n - RELEASE) * RATE
                frame, site, disc_gap = positions[n]
                if frame != 2 * n + delay:
                    raise ValueError("Disc and wrist frames disagree")
                delta = wrists - site
                left, right = norm(delta, axis=1)
                row = dict(source=source, pan=pan, delay=delay, threshold=threshold,
                           video=n, frame=int(frame), t=t, model=model, offset=offset,
                           left=left, right=right, rightLead=left-right,
                           between=norm(wrists[1]-wrists[0]), leftRay=wrist_gap[0],
                           rightRay=wrist_gap[1], discRay=disc_gap)
                for hz in (120, 240):
                    trial = simulated(hz, t)
                    a, b = norm(trial, axis=1)
                    error = norm(trial - delta, axis=1)
                    row.update({f"left{hz}": a, f"right{hz}": b,
                                f"leftVectorMiss{hz}": error[0], f"rightVectorMiss{hz}": error[1]})
                yield row


def hand_rays():
    # The manual marks also cover shutters with no corresponding disc or
    # wrist in the other view. Compare them directly, without inventing depth.
    for side in ("high", "right"):
        marks = hand_marks(side)
        frames = np.array(list(marks))
        for source, pan in product(RIGHT_VIEWS, PANS):
            if side == "right" and pan != PAN:
                continue
            field, radial = rig(source, pan)[0 if side == "high" else 1]
            points = np.stack(list(marks.values()))
            for i, hand in enumerate(("left", "right")):
                uv = points[:, i]
                if side == "high":
                    uv = during_pan(frames, uv)
                centre, rays = bearings(uv, radial, field)
                for delay, hz in product(clock_range() if side == "high" else [DELAY], (120, 240)):
                    body, end, _ = approach("broadcast", hz)
                    video = (frames - delay) / 2 if side == "high" else frames
                    t = (video - RELEASE) * RATE
                    for j in np.flatnonzero((t >= 0) & (t <= end)):
                        miss = norm(np.cross(body[hand](t[j]) - centre, rays[j]))
                        yield dict(side=side, frame=frames[j], video=video[j], hand=hand,
                                   source=source, pan=pan if side == "high" else None,
                                   delay=delay if side == "high" else None,
                                   t=t[j], hz=hz, miss=miss)


def comparison(rows):
    # The last distinct plate on each camera must coincide with two visible wrists.
    frame = PLAY["reference"]
    n = (frame - DELAY) // 2
    t = (n - RELEASE) * RATE
    matches = [r for r in rows if r["video"] == n and r["frame"] == frame and r["delay"] == DELAY]
    estimates, readings = {}, {}
    for group, source in VIEWS.items():
        local = [r for r in matches if r["source"] == source and r["model"] == "manual" and r["pan"] == PAN]
        estimates[group] = {}
        readings[group] = {}
        for threshold in (142, 165):
            row, = [r for r in local if r["threshold"] == threshold]
            estimates[group][threshold] = {k: row[k] for k in
                                           ("left", "right", "between", "leftRay", "rightRay", "discRay")}
        for hz in (120, 240):
            arms = simulated(hz, t, group)
            l, r = norm(arms, axis=1)
            estimates[group][hz] = dict(left=l, right=r, between=norm(arms[1]-arms[0]))
            first, = [r for r in table(f"sweep-{group}-2-4-{hz}-rim-pairs")
                      if (r["tick"], r["a"], r["b"]) == ("0", "12", "0")]
            readings[group][hz] = dict(
                free=float(first["gap"]),
                hands=[{k: r[k] for k in ("camera", "t", "left", "right")} |
                       {"frame": int(r["frame"])} for r in visible_wrists(group, hz)],
                paired=[dict(frame=int(r["frame"]), video=int(r["video"]), t=r["t"], stereo=r["stereo"])
                        for r in run_up(group, hz) if "stereo" in r],
            )
        sites = []
        for threshold in (142, 165):
            _, video, _, _, both, disc = broadcast_view(source, PAN, threshold, DELAY)
            point, = disc[video[both] == n]
            sites.append(point)
        estimates[group]["separation"] = norm(sites[0] - sites[1])
    models = [r for r in matches if r["model"] != "manual"]
    spans = [r["between"] for r in models]
    bright = {int(i): point.tolist() for i, point in zip(*plates(165), strict=True)}
    high = {int(f): broadcast(f, uv).tolist() for f, uv in hand_marks("high").items() if f <= frame+2}
    right = {int(i): uv.tolist() for i, uv in hand_marks("right").items() if i <= n+1}
    return dict(video=n, frame=frame, t=t, estimates=estimates, readings=readings,
                bright=bright, high=high, right=right,
                models=dict(trials=len(models), count=len({r["model"] for r in models}),
                            rightNearer=sum(int(r["rightLead"] > 0) for r in models),
                            low=min(spans), high=max(spans)))


if __name__ == "__main__":
    rows = list(relative_reach())
    card = comparison(rows)
    (ROOT / "examples/wrist-window.json").write_text(
        json.dumps(card, allow_nan=False, indent=2) + "\n", encoding="utf8", newline="\n"
    )
    save("wrist-window", rows)
    save("wrist-sightlines", hand_rays())
