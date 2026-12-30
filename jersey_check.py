"""Separate the UFA shirt views used to choose a turn from those used to check it."""

import argparse
import json
from collections import defaultdict
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent
WINDOWS = {(5, 2): (411, 426), (5, 4): (573, 600), (2, 4): (402, 432)}


def facing_group():
    parser = argparse.ArgumentParser()
    parser.add_argument("--verify", action="store_true", help="Use the intervening UFA exposures")
    return "facing-verify" if parser.parse_args().verify else "facing"


def intervening(clip, number, marked):
    """Estimate a crop centre from nearby filmed feet. Never use it as a track or a direction."""
    if (clip, number) not in WINDOWS:
        return {}
    first, last = WINDOWS[clip, number]
    anchors = dict(marked)
    if (clip, number) == (5, 4):
        anchors.update(json.loads((ROOT / "examples/jersey-anchors.json").read_text()))
    return crop_hints(anchors, first, last, marked)


def crop_hints(anchors, first, last, marked):
    players = defaultdict(list)
    for n, sightings in sorted(anchors.items()):
        if first <= n <= last + 6:
            for player, u, v in sightings:
                players[player].append((n, u, v))
    result = {}
    for n in range(first, last + 1, 3):
        if n in marked:
            continue
        sites = []
        for player, observations in sorted(players.items()):
            t, x, y = np.array(observations).T
            if t[0] <= n <= t[-1]:
                sites.append([player, round(np.interp(n, t, x)), round(np.interp(n, t, y))])
        if not sites:
            raise ValueError("No shirt anchors for this exposure")
        result[n] = sites
    return result

def pursuit_views():
    """Independently score intervening lineups of the Q2 chase in the right camera."""
    anchors = dict(json.loads((ROOT / "examples/pursuit-crops.json").read_text()))
    view = next(c for c in json.loads((ROOT / "examples/whole-view.json").read_text())
                if c["clip"] == 2)
    for n, marks in view["feet"]:
        if n in anchors:
            raise ValueError("Duplicate D1 crop")
        anchors[n] = [m for m in marks if m[0] in {1, 4, 6, 9}]
    return sorted(crop_hints(anchors, min(anchors), max(anchors), anchors).items())
