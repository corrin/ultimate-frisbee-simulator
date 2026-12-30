"""Fit only the flight visible by the time all fourteen runners enter a UFA slice."""

import json

import numpy as np

from arc_fit import EARLY_PAIRS, RATE, ROOT, fit_observed_flight, shots
from pass_clock import CAMERAS, WINDOWS
from plate_contact import LandingDuringFit
from return_flight import LATE_PAIRS, lighting, observations, opener, report, sites


def pass_timing(sequence):
    clip, number = sequence

    def find(clips):
        return next(f for f in clips if f["clip"] == clip)["passes"][number - 1]

    return find(CAMERAS), find(WINDOWS)


def pairs(sequence):
    marks = opener() if sequence == (5, 1) else observations(sequence)
    marks = marks[np.isfinite(marks[:, :5]).all(1), :5]
    expected = np.r_[
        EARLY_PAIRS[sequence], LATE_PAIRS.get(sequence, np.arange(295, 325))
    ]
    if not np.array_equal(marks[:, 0], expected):
        raise ValueError("Unexpected disc and shadow pairs")
    return marks


def cut(sequence, frame, marks):
    film, track = pass_timing(sequence)
    release = track["release"][1]
    if not release < frame < track["tag"]:
        raise ValueError("Outside the pass")
    anchors = np.asarray(film["release"])
    # Express exposure time relative to the slice in 1/30000 seconds.
    offsets = (marks[:, 0:1] - anchors) * 1001 - (frame - release) * 3000
    earlier = np.max(offsets, axis=1) <= 0
    later = np.min(offsets, axis=1) > 0
    early = marks[earlier]
    if (anchors[-1] - film["arrival"][0]) * 1001 + (frame - release) * 3000 >= 0:
        status = "possible arrival"
    elif len(early) < 4 or early[-1, 0] - early[0, 0] < 3:
        status = "short history"
    elif not later.any():
        status = "no later pair"
    else:
        status = "eligible"
    return (
        {
            "clip": sequence[0],
            "pass": sequence[1],
            "frame": frame,
            "pairs": len(early),
            "through": int(early[-1, 0]) if len(early) else None,
            "ambiguous": int((~(earlier | later)).sum()),
            "later": int(later.sum()),
            "scoreFrom": int(marks[later, 0][0]) if later.any() else None,
            "status": status,
        },
        early,
        -offsets[0, 1] / 30000,
    )


def launch(settings, fly, view, sun, early, elapsed, style):
    times = (early[:, 0] - early[0, 0]) * RATE
    if (
        len(early) < 4
        or times[-1] < 0.1
        or times[-1] > elapsed
        or not np.isfinite(early).all()
        or not settings["airspeed"]
    ):
        raise ValueError("Incomplete airborne prefix")
    spin = settings["spin"]
    try:
        fit = fit_observed_flight(
            settings, fly, early, times, view, sun, style, spin, field=(109.73, 48.77)
        )
    except LandingDuringFit:
        return {"status": "grounded probes"}
    info = {
        "bound": bool(fit.active_mask.any()),
        "fitPx": float(np.linalg.norm(fit.fun) / np.sqrt(2 * len(times))),
        "probeLandings": list(fit.probe_landings),
    }
    if not fit.success:
        return dict(info, status="fit failed")
    result = fly(style, spin, fit.x, [elapsed])
    if result.get("ground") is not None:
        return dict(info, status="landed")
    return dict(info, status="airborne", disc=result["end"])


def openings():
    windows = []
    starts = []
    with shots(airspeed=True) as (settings, fly):
        for sequence in EARLY_PAIRS:
            _, tracking = pass_timing(sequence)
            marks = pairs(sequence)
            view, sun = lighting(sequence[0], "fixed", "both")
            for frame in range(tracking["release"][1] + 1, tracking["tag"]):
                window, early, elapsed = cut(sequence, frame, marks)
                windows.append(window)
                if window["status"] != "eligible":
                    continue
                fits = {
                    style: launch(settings, fly, view, sun, early, elapsed, style)
                    for style in ("forehand", "backhand")
                }
                print(
                    sequence,
                    frame,
                    len(early),
                    *[f["status"] for f in fits.values()],
                    flush=True,
                )
                starts.append(
                    {
                        k: window[k]
                        for k in ("clip", "pass", "frame", "pairs", "through")
                    }
                    | {"fits": fits}
                )
    return windows, starts


def checks(windows):
    for sequence in EARLY_PAIRS:
        clip, number = sequence
        film, tracking = pass_timing(sequence)
        marks = pairs(sequence)
        view, sun = lighting(clip, "fixed", "both")
        positions = sites(view, sun, marks)
        stamps = (marks[:, 0] - film["release"][1]) * RATE + tracking["release"][1] / 10
        yield {
            "clip": clip,
            "pass": number,
            "tag": tracking["tag"],
            "receiver": tracking["receiver"],
            "from": {
                w["frame"]: w["scoreFrom"]
                for w in windows
                if (w["clip"], w["pass"]) == sequence and w["status"] == "eligible"
            },
            "pairs": [
                {"video": int(row[0]), "t": t, "x": p[0], "y": p[1], "height": p[2]}
                for row, t, p in zip(marks, stamps, positions, strict=True)
            ],
        }


if __name__ == "__main__":
    windows, starts = openings()
    report("airborne-windows", windows)
    for name, rows in [("openings", starts), ("checks", list(checks(windows)))]:
        (ROOT / "examples" / f"airborne-{name}.json").write_text(
            json.dumps(rows, indent=2, allow_nan=False) + "\n",
            encoding="utf8",
            newline="\n",
        )
