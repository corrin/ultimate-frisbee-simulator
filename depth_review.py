"""Does the direction of implausible UFA cuts match the game camera's depth axis?"""

import csv
import json
from functools import cache

import numpy as np
from numpy.linalg import norm
from scipy.interpolate import CubicSpline, make_interp_spline, make_smoothing_spline
from scipy.signal import butter, sosfiltfilt

from fit_cuts import pass_track
from facing_review import key, records
from pass_clock import CAMERAS
from pass_sightlines import FILM, bearings
from team_sightlines import hip_miss
from track_clock import ROOT, runners


def windows():
    with (ROOT / "examples/airborne-checks.json").open() as stream:
        for case in json.load(stream):
            clip, number = case["clip"], case["pass"]
            first, xy, _ = pass_track(clip, number)
            yield clip, number, first, first + len(xy) - 1


@cache
def viewpoint(lens="fixed"):
    field = dict(FILM, calibration={"feet": {}}) if lens == "field" else FILM
    return bearings([[0, 0]], lens == "radial", field)[0][:2]


def cut_components(xy, camera):
    # Compare the two 100 ms intervals meeting at each UFA position.
    step = np.diff(xy, n=2, axis=0) * 10
    axes = xy[1:-1] - camera
    axes = axes / norm(axes, axis=-1, keepdims=True)
    radial = np.sum(step * axes, axis=-1)
    across = np.sum(step * axes[:, :, ::-1] * [1, -1], axis=-1)
    return norm(step, axis=-1), radial, across


def depth_rows():
    throws = list(windows())
    for lens in ("fixed", "radial", "field"):
        camera = viewpoint(lens)
        for clip in (2, 5):
            path = runners(clip)[:, :, :2]
            dv, along, across = cut_components(path, camera)
            passes = np.zeros(len(dv), dtype=int)
            for c, number, first, last in throws:
                if c == clip:
                    passes[first:last - 1] = number
            for label, mask in [
                ("pass", np.broadcast_to(passes[:, None] > 0, dv.shape)),
                # Exclude even the two boundary intervals of the four throws.
                ("other right", (path[1:-1, :, 0] >= 60) &
                 ~np.isin(np.arange(1, len(path) - 1), [
                     i for c, _, first, last in throws if c == clip
                     for i in range(first - 1, last + 2)
                 ])[:, None]),
            ]:
                for limit in (0, 0.5, 1, 1.5, 2, 3):
                    select = mask & (dv > limit)
                    yield dict(
                        clip=clip, group=label, lens=lens, x=camera[0], y=camera[1],
                        limit=limit, total=mask.sum(), count=select.sum(),
                        depth=(abs(along[select]) > 0.9 * dv[select]).sum(),
                        across=(abs(across[select]) > 0.9 * dv[select]).sum(),
                        axisX=(abs(np.diff(path, n=2, axis=0)[:, :, 0][select] * 10)
                               > 0.9 * dv[select]).sum(),
                        axisY=(abs(np.diff(path, n=2, axis=0)[:, :, 1][select] * 10)
                               > 0.9 * dv[select]).sum(),
                    )


def estimates(clip, phase=None):
    """Compare retrospective UFA inputs. None of them set the live runner's state."""
    track = runners(clip)[:, :, :2]
    samples = np.arange(len(track))
    kept = samples if phase is None else samples[samples % 2 != phase]
    t = kept / 10
    rate = 10 if phase is None else 5
    xy = track[kept]
    goal = samples / 10
    yield "track", make_interp_spline(t, xy, k=1)(goal)
    # A football validation study uses fourth-order Butterworth at 1 Hz.
    # The UFA record is sampled at 10 Hz and available offline in both directions.
    low = butter(4, 1, fs=rate, output="sos")
    smooth = sosfiltfilt(low, xy, axis=0)
    yield "low pass", CubicSpline(t, smooth)(goal)
    yield "field spline", make_smoothing_spline(t, xy)(goal)
    # Keep each UFA bearing. Ask the spline only for horizontal distance
    # from the right camera. A withheld bearing comes from the adjacent
    # retained records and carries the same interpolation as the control.
    origin = viewpoint()
    distance = norm(xy - origin, axis=-1)
    depth = make_smoothing_spline(t, distance)(goal)
    look = make_interp_spline(t, xy, k=1)(goal) - origin
    yield "range spline", origin + depth[:, :, None] * look / norm(look, axis=-1, keepdims=True)


def jersey_trials(clip, paths):
    """Test each proposal against the same hip rays, including inconclusive views."""
    offset = next(view["offset"] for view in CAMERAS if view["clip"] == clip)
    for batch in ("facing", "facing-verify"):
        views = {key(r): r for r in records("review", batch)
                 if r["source"] == "film" and int(r["clip"]) == clip}
        for model in ("soccer", "body7"):
            observations = [r for r in records("poses", batch) if r["source"] == "film"
                            and r["model"] == model and key(r) in views]
            if len(observations) != len(views):
                raise ValueError("Missing film crop for this player")
            sites = np.array([[np.mean([float(r[s + "_hip" + axis]) for s in ("left", "right")])
                               for axis in ("U", "V")] for r in observations])
            _, video, ids = np.array([key(r) for r in observations]).T
            lineup, remainder = np.divmod(video - offset, 3)
            if np.any(remainder):
                raise ValueError("Photo between roster samples")
            for lens in ("fixed", "radial", "field"):
                for method, path in paths.items():
                    gaps = hip_miss(sites, path[lineup, ids - 1], lens)
                    for r, d in zip(observations, gaps, strict=True):
                        view = views[key(r)]
                        yield dict(
                            clip=clip, number=view["number"], video=r["video"], id=r["id"],
                            view=batch, supported=view["supported"], model=model, lens=lens,
                            method=method, miss=d,
                        )


def rescore(photos):
    for clip in (2, 5):
        xy = runners(clip)[:, :, :2]
        time = np.arange(len(xy))
        full = dict(estimates(clip))
        photos.extend(jersey_trials(clip, full))
        held = [dict(estimates(clip, phase)) for phase in (0, 1)]
        for c, number, first, last in windows():
            if c != clip:
                continue
            if not 0 < first < last < len(xy) - 1:
                raise ValueError("No bracketing lineups")
            sample = (first <= time) & (time <= last)
            frames = time[sample]
            source = xy[sample]
            for method, path in full.items():
                predicted = np.where((frames % 2 == 0)[:, None, None],
                                     held[0][method][sample], held[1][method][sample])
                miss = norm(predicted - source, axis=-1)
                proposed = path[sample]
                shift = norm(proposed - source, axis=-1)
                change, depth, across = cut_components(proposed, viewpoint())
                velocity = norm(np.diff(proposed - source, axis=0), axis=-1) * 10
                pairs = norm(proposed[:, :, None] - proposed[:, None], axis=-1)
                pairs[:, np.arange(14), np.arange(14)] = np.inf
                for i in range(14):
                    k = change[:, i].argmax()
                    j, m = np.unravel_index(np.argmin(pairs[:, i]), (len(frames), 14))
                    yield dict(
                        clip=clip, number=number, id=i + 1, method=method, count=len(frames),
                        withheldPeak=max(miss[:, i]), withheldSquares=miss[:, i] @ miss[:, i],
                        withheldAbove=(miss[:, i] > 0.1).sum(), shift=max(shift[:, i]),
                        at=frames[shift[:, i].argmax()], shiftedAbove=(shift[:, i] > 0.1).sum(),
                        velocityChange=max(velocity[:, i]), turn=frames[k + 1], jump=change[k, i],
                        inDepth=depth[k, i], across=across[k, i], large=(change[:, i] > 1.5).sum(),
                        gap=pairs[j, i, m], rival=m + 1, closestFrame=frames[j],
                    )


if __name__ == "__main__":
    photos = []
    rows = list(rescore(photos))
    for name, data in [("cut-depth", list(depth_rows())), ("track-alternatives", rows),
                       ("track-sightlines", photos)]:
        with (ROOT / f"reports/{name}.csv").open("w", newline="") as out:
            writer = csv.DictWriter(out, fieldnames=list(data[0]), lineterminator="\n")
            writer.writeheader()
            writer.writerows(data)
        print(name, len(data), flush=True)
