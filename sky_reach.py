"""Compare complete jumps with O9's filmed flight and the high pass."""

import argparse
import csv
import json
from pathlib import Path
from xml.etree import ElementTree

import numpy as np
from scipy.ndimage import find_objects, label
from scipy.spatial.transform import Rotation

ROOT = Path(__file__).resolve().parent
REPORTS = ROOT / "reports"
SIGHTS = json.loads((ROOT / "examples/sky-sights.json").read_text())
FRAME = 1001 / 30000
SKILLS = ("layup", "turnlayup", "rebound", "catch", "turnhook",
          "shot_style1", "shot_style2", "shot_style3")


def film_offsets(t, span):
    """Bound the time of exposure 433 in the simulated jump's clock."""
    a, b = SIGHTS["takeoff"]
    c, d = SIGHTS["landing"]
    take, land = span.start, span.stop
    earliest = max(t[take-1] - (b-a)*FRAME, t[land-1] - (d-a)*FRAME)
    latest = min(t[take], t[land] - (c-a)*FRAME)
    return earliest, latest


def limits(t, span, head, crown, shoe, hand):
    first, last = film_offsets(t, span)
    if last < first:
        return None
    if first + (436 - SIGHTS["takeoff"][0]) * FRAME < t[0] or last + (442 - SIGHTS["takeoff"][0]) * FRAME > t[-1]:
        raise ValueError("Incomplete O9 jump interval")
    # Give each measurement its own most favourable alignment. For a
    # piecewise-linear replay, a maximum displacement occurs at an endpoint
    # or when one of the two exposures crosses a simulation tick.
    a = SIGHTS["takeoff"][0]
    offsets = [first, last]
    for n in (436, 438, 440, 442):
        delta = t - (n-a)*FRAME
        offsets.extend(delta[(delta > first) & (delta < last)])

    def sample(x, n):
        return np.interp(np.asarray(offsets) + (n-a)*FRAME, t, x)

    dx, dy = (sample(v, 440) - sample(v, 436) for v in head.T)
    return dict(earliest433=first, latest433=last, travel440=np.hypot(dx, dy).max(),
                head438=sample(crown, 438).max(), shoe442=sample(shoe, 442).max(),
                hand438=sample(hand, 438).max())


def score(t, hips, head, crown, hand, shoe, sole, free, cue=0):
    if (len(t) < 3 or free.shape != t.shape or free.dtype != np.bool_ or
            not np.isfinite(np.column_stack((t, hips, head, crown, hand, shoe, sole))).all()):
        raise ValueError("Missing reach sample")
    dt = t[1] - t[0]
    if dt <= 0 or not np.allclose(np.diff(t), dt, rtol=1e-5, atol=1e-8):
        raise ValueError("Unexpected approach clock")
    spans = [s for (s,) in find_objects(label(free)[0])
             if 0 < s.start and t[s.start] >= cue and s.stop < len(t)]
    matches = [s for s in spans if film_offsets(t, s)[0] <= film_offsets(t, s)[1]]
    if len(matches) > 1:
        raise ValueError("Multiple long jumps in the attempt")
    jump = max(matches or spans, key=lambda s: s.stop-s.start, default=None)
    row = dict(dt=dt, through=t[-1], low=sole.min(), peakSole=sole.max(),
               peakShoe=shoe.max(), peakHead=crown.max(), peakHand=hand.max(),
               takeoff=None, land=None, air=0, travel=None, timing=bool(matches),
               earliest433=None, latest433=None, travel440=None,
               head438=None, shoe442=None, hand438=None)
    if jump:
        i, j = jump.start, jump.stop
        row.update(takeoff=t[i], land=t[j], air=t[j]-t[i], travel=np.linalg.norm(hips[j]-hips[i]))
        if matches:
            row.update(limits(t, jump, head, crown, shoe, hand))
    return row


def trial(trace, cue=0):
    series = dict(zip(trace["fields"], trace["series"].T))
    hips = np.column_stack((series["x"], series["y"]))
    head = np.column_stack((series["headX"], series["headY"]))
    hand = np.maximum(series["left"], series["right"])
    shoe = np.minimum(series["shoeL"], series["shoeR"])
    free = (series["sole"] > 0) & (series["other"] <= 0.1)
    if not np.isfinite(series["other"]).all():
        raise ValueError("Missing non-foot contact reading")
    if "normal" in series:
        if not np.isfinite(series["normal"]).all():
            raise ValueError("Missing ground load")
        free &= series["normal"] + series["other"] <= 0.1
    return score(series["t"], hips, head, series["crown"], hand, shoe,
                 series["sole"], free, cue)


def native(folder, name):
    if name == "motivo":
        for source in ("sky-motivo", "sky-motivo-early"):
            with (REPORTS / (source + ".csv")).open() as f:
                for r in csv.DictReader(f):
                    key = "-".join(r[k] for k in ("method", "route", "cue", "ticks", "follow"))
                    with np.load(folder / (key + ".npz")) as trace:
                        result = trial(trace, int(r["cue"]) / 30)
                    yield dict(motion=key, nonFoot=r["nonFoot"], **result)
    else:
        for i in range(7):
            with np.load(folder / f"reach-{i}.npz") as trace:
                result = trial(trace)
                label = Path(trace["motion"].item()).stem
                data = dict(zip(trace["fields"], trace["series"].T))
                yield dict(motion=label, nonFoot=bool(data["other"].any()), **result)


def basketball(clip, xml):
    """SkillMimic stores body frames. Identify the filmed landmarks on its MJCF."""
    import trimesh

    names = list(clip["names"])
    pos, quat = clip["pos"], clip["rot"]
    feet, tips, shoes, soles = [], [], [], []

    for i, name in enumerate(names):
        if not (name.endswith(("Ankle", "Toe", "3")) or name == "Head"):
            continue
        shape = xml.find(f".//body[@name='{name}']/geom")
        size = np.fromstring(shape.get("size"), sep=" ")
        frame = Rotation.from_quat(quat[:, :, i].reshape(-1, 4))
        origin = pos[:, :, i]

        def world(local):
            return origin + frame.apply(local).reshape(origin.shape)

        if name.endswith("3"):
            segment = np.fromstring(shape.get("fromto"), sep=" ").reshape(2, 3)
            tips.append(np.maximum(*(world(v)[:, :, 2] for v in segment)) + size[0])
        elif name == "Head":
            head = world(np.fromstring(shape.get("pos"), sep=" "))
            crown = head[:, :, 2] + size[0]
        else:
            feet.append(i)
            center = np.fromstring(shape.get("pos"), sep=" ")
            if shape.get("type") != "box" or not np.allclose(
                    np.fromstring(shape.get("quat"), sep=" "), [1, 0, 0, 0]):
                raise ValueError("Unexpected shoe on SkillMimic")
            if name.endswith("Ankle"):
                shoes.append(world(center)[:, :, 2])
            for corner in trimesh.bounds.corners(np.array([-size, size])):
                soles.append(world(corner + center)[:, :, 2])
    if (len(shoes), len(feet), len(tips)) != (2, 4, 10):
        raise ValueError("Missing receiver landmarks")
    hand, sole, shoe = np.max(tips, axis=0), np.min(soles, axis=0), np.min(shoes, axis=0)
    load = np.linalg.norm(clip["force"][:, :, feet], axis=-1).max(-1)
    # Any automatic reset starts a new attempt. Never bridge the reset.
    for j, done in enumerate(clip["done"].T):
        stops = np.flatnonzero(done)
        end = stops[0]+1 if len(stops) else len(done)
        t = (1+np.arange(end)) * float(clip["dt"])
        free = (load[:end, j] <= 0.1) & (sole[:end, j] > 0)
        review = score(t, pos[:end, j, 0, :2], head[:end, j, :2], crown[:end, j],
                       hand[:end, j], shoe[:end, j], sole[:end, j], free)
        yield dict(lane=j, endedEarly=end < len(done), **review)


def skills(folder):
    xml = ElementTree.parse(ROOT / "upstream/SkillMimic/skillmimic/data/assets/mjcf/mocap_humanoid.xml")
    for name in SKILLS:
        with np.load(folder / ("reach-" + name + ".npz")) as clip:
            for result in basketball(clip, xml):
                yield dict(motion=name, **result)


def main(model, folder):
    rows = list(skills(folder) if model == "skillmimic" else native(folder, model))
    with (REPORTS / f"sky-air-{model}.csv").open("w", newline="") as f:
        writer = csv.DictWriter(f, rows[0], lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)
    print(model, len(rows), "trials", sum(r["timing"] for r in rows), "fit the clock")
    for key in ("air", "travel440", "head438", "shoe442", "hand438"):
        values = [r[key] for r in rows if r[key] is not None]
        print(key, max(values, default=None))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model", choices=("motivo", "soma", "skillmimic"))
    parser.add_argument("folder", type=Path)
    main(**vars(parser.parse_args()))
