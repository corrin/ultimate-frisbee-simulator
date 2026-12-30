"""Ask O10 for a single pivot, wind-up and airborne throw to O6."""

import csv
import json
import subprocess
import sys
from contextlib import contextmanager
from itertools import groupby

import numpy as np
from numpy.linalg import norm
from scipy.optimize import least_squares

from arc_fit import shots
from plate_contact import LandingDuringFit, airborne_probes
from track_clock import ROOT

CLOCKS = (120, 240)


@contextmanager
def throws():
    with subprocess.Popen(
        ["node", "play/fit-pivot.js"], cwd=ROOT,
        stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True,
    ) as engine:
        def replay(command, rate, mode="command"):
            request = dict(command, hz=rate, mode=mode)
            print(json.dumps(request, allow_nan=False), file=engine.stdin, flush=True)
            row = json.loads(engine.stdout.readline())
            if row.get("blocked"):
                raise ValueError(row["blocked"])
            return row

        try:
            yield replay
        finally:
            engine.stdin.close()
    if engine.returncode:
        raise RuntimeError("Interrupted return pass")


def seeds():
    with (ROOT / "reports/grip-screen.csv").open(newline="") as f:
        rows = list(csv.DictReader(f))

    def key(r):
        return r["type"], r["delay"], r["face"], r["tilt"]

    both = []
    for _, group in groupby(sorted(rows, key=key), key=key):
        pair = list(group)
        if not all(r["peak"] for r in pair) or {int(r["hz"]) for r in pair} != set(CLOCKS):
            continue
        best = max(float(r["peak"]) for r in pair)
        both.append((best, pair[0]))
    for style in ("push", "backhand", "forehand"):
        pool = sorted([p for p in both if p[1]["type"] == style], key=lambda p: p[0])
        # The camera places release between exposures 408 and 411. Test
        # timing errors separately from letting go early in the arm swing.
        first = pool[0][1]
        for timing, delay, phase in (
            ("first", -8, first), ("middle", int(first["delay"]), first),
            ("last", 4, next(r for _, r in pool if r["delay"] == "0")),
            ("key", -8, next(r for _, r in pool if r["delay"] == "0")),
        ):
            order = {k: float(phase[k]) for k in ["heading", "power", "angle", "bank", "nose", "spin"]}
            cue = delay - int(phase["delay"])
            if not -8 <= cue <= 4:
                continue
            yield timing, dict(
                face=float(phase["face"]), tilt=float(phase["tilt"]), delay=delay, cue=cue,
                order=dict(order, type=style, hand="R"),
            )


def hand_seeds():
    with (ROOT / "reports/pivot-exit.csv").open(newline="") as f:
        rows = list(csv.DictReader(f))
    with (ROOT / "reports/grip-screen.csv").open(newline="") as f:
        requests = list(csv.DictReader(f))
    common = {}
    for r in rows:
        delay = int(r["delay"]) * 120 / int(r["hz"])
        if r["blocked"] or r["ground"] or not delay.is_integer():
            continue
        key = r["type"], int(delay), float(r["faceTurn"]), float(r["tilt"])
        common.setdefault(key, []).append(float(r["peak"]))
    for style in ("push", "backhand", "forehand"):
        pool = sorted((max(v), k) for k, v in common.items() if k[0] == style and len(v) == 2)
        seen = set()
        for _, (_, phase, turn, tilt) in pool:
            if turn in seen:
                continue
            seen.add(turn)
            case = next(r for r in requests if r["type"] == style)
            knobs = {k: float(case[k]) for k in ["heading", "power", "angle", "bank", "nose", "spin"]}
            for delay in dict.fromkeys([phase, -8, 0]):
                if not -8 <= delay - phase <= 4:
                    continue
                yield f"phase {phase} at {delay}", dict(
                    face=knobs["heading"] + np.radians(turn), tilt=tilt, delay=delay, cue=delay - phase,
                    order=dict(knobs, type=style, hand="R"),
                )
            if len(seen) == 2:
                break


def aim(replay, config, seed, mode="command", effort=18):
    order = seed["order"]
    params = ["heading", "power", "angle", "spin"]
    start = np.array([seed["face"], seed["tilt"], *[order[k] for k in params]])
    low = [start[0] - np.pi, -1, start[2] - np.pi, 0, config["low"][2], 0]
    high = [start[0] + np.pi, 1, start[2] + np.pi, 1, config["high"][2], 1]
    if mode == "mounted":
        # The mounted trajectory depends on the swing. Its departure
        # speed, tilt and rotation come directly from the departing disc.
        start, low, high = start[:4], low[:4], high[:4]

    def orders(q):
        update = dict(zip(params[:len(q) - 2], q[2:], strict=True))
        return dict(seed, face=q[0], tilt=q[1], order=dict(order, **update))

    attempts = []

    def residual(q):
        command = orders(q)
        pair = [replay(command, hz, mode) for hz in CLOCKS]
        offsets = np.array([r.pop("offsets") for r in pair])
        if offsets.shape != (2, 15, 3):
            raise ValueError("Incomplete camera comparison")
        if any(r["peak"] is None for r in pair):
            return np.full(offsets.size, np.inf)
        peak = max(r["peak"] for r in pair)
        attempts.append(dict(peak=peak, command=command, clocks=pair))
        return offsets.ravel()

    if not np.isfinite(residual(start)).all():
        return dict(status="grounded seed", command=seed)
    try:
        fit = least_squares(
            residual, start, bounds=(low, high), max_nfev=effort, diff_step=1e-5,
            workers=airborne_probes,
        )
        status = fit.message
    except LandingDuringFit:
        status = "Ground during probe"
    best = min(attempts, key=lambda r: r["peak"])
    return dict(best, tried=len(attempts), status=status,
                rms=float(norm([r["rms"] for r in best["clocks"]]) / np.sqrt(2)))


def search(mounted_only=False):
    with shots() as (settings, _):
        bounds = settings
    with throws() as replay:
        for timing, seed in hand_seeds() if mounted_only else seeds():
            result = aim(replay, bounds, seed, "mounted" if mounted_only else "command", 36)
            if "peak" in result and not mounted_only:
                mounted = [replay(result["command"], hz, "mounted") for hz in CLOCKS]
                for row in mounted:
                    row.pop("offsets")
                result["mounted"] = mounted
            yield dict(timing=timing, **result)


if __name__ == "__main__":
    results = []
    physical = "--hand" in sys.argv
    for row in search(physical):
        print(row["command"]["order"]["type"], row["timing"], row.get("peak"), row["status"], flush=True)
        results.append(row)
    (ROOT / ("reports/pivot-hand.json" if physical else "reports/pivot-aim.json")).write_text(
        json.dumps(results, indent=2, allow_nan=False) + "\n", encoding="utf8", newline="\n"
    )
