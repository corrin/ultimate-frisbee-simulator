"""Start the fourteen runners while O6's pass is already in flight."""

import csv
import json
from itertools import product

import numpy as np

from arc_fit import (
    EARLY_PAIRS,
    FILM,
    FIRST,
    RATE,
    ROOT,
    fit_observed_flight,
    geometry,
    observations,
    shots,
    sites,
)
from plate_contact import LandingDuringFit

STARTS = (18, 21, 24, 25)


def clock(frame, anchor=264):
    if frame not in STARTS or anchor not in FILM["release"]:
        raise ValueError("Unreviewed timing for O6's airborne pass")
    return (frame - 14) / 10 - (FIRST - anchor) * RATE


def available_pairs(marks, frame):
    # The first plausible release frame puts the fewest pairs before the slice.
    elapsed = clock(frame, min(FILM["release"]))
    allowed = EARLY_PAIRS[5, 1]
    available = allowed[(allowed - FIRST) * RATE <= elapsed]
    rows = marks[marks[:, 0] <= available[-1], :5]
    if not np.array_equal(rows[:, 0], available) or not np.isfinite(rows).all():
        raise ValueError("Incomplete approach to O10")
    return rows


def start(settings, fly, view, sunlight, early, frame, style):
    spin = settings["spin"]
    t = (early[:, 0] - FIRST) * RATE
    row = {
        "frame": frame,
        "flight": style,
        "pairs": len(t),
        "through": int(early[-1, 0]),
        "startTime": clock(frame),
        "spin": spin,
    }
    try:
        fit = fit_observed_flight(
            settings,
            fly,
            early,
            t,
            view,
            sunlight,
            style,
            spin,
            field=(109.73, 48.77),
            opening=True,
        )
    except LandingDuringFit:
        return dict(row, status="grounded probe"), None
    except ValueError as err:
        if str(err) != "No airborne starting guess":
            raise
        return dict(row, status="grounded seed"), None
    row.update(
        bound=bool(fit.active_mask.any()),
        fitPx=np.linalg.norm(fit.fun) / np.sqrt(2 * len(t)),
        probeLandings=" ".join(map(str, fit.probe_landings)),
    )
    if not fit.success:
        return dict(row, status="fit failed"), None
    result = fly(style, spin, fit.x, [clock(frame)])
    if "ground" in result:
        return dict(row, status="landed", ground=result["ground"]), None
    return dict(row, status="airborne"), result["end"]


def benchmark():
    marks = observations()
    view, sunlight = geometry()
    launches = {}
    scores = []
    with shots() as (settings, fly):
        for frame, style in product(STARTS, ("forehand", "backhand")):
            early = available_pairs(marks, frame)
            row, disc = start(settings, fly, view, sunlight, early, frame, style)
            launches.setdefault(frame, {})[style] = disc
            scores.append(row)
            print(frame, style, row["status"], len(early), flush=True)
    with (ROOT / "reports/early-openings.csv").open("w", newline="") as f:
        table = csv.DictWriter(
            f, list(dict.fromkeys(k for r in scores for k in r)), lineterminator="\n"
        )
        table.writeheader()
        table.writerows(scores)
    (ROOT / "examples/early-openings.json").write_text(
        json.dumps(launches, indent=2, allow_nan=False) + "\n"
    )
    # The scorer reads the camera estimates after the opening states are saved.
    latest = clock(max(STARTS), max(FILM["release"]))
    late = marks[((marks[:, 0] - FIRST) * RATE > latest) & (marks[:, 0] <= 324)]
    with (ROOT / "reports/early-checks.csv").open("w", newline="") as f:
        table = csv.writer(f, lineterminator="\n")
        table.writerow(["video", "t", "x", "y", "height"])
        for obs, point in zip(late, sites(view, sunlight, late), strict=True):
            table.writerow([int(obs[0]), (obs[0] - 264) * RATE, *point[:3]])


if __name__ == "__main__":
    benchmark()
