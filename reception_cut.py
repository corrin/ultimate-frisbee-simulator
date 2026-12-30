"""Script the approach to the UFA high pass, leaving two jump exposures aside."""

import json
import os

if __name__ == "__main__":
    os.environ["OPENBLAS_NUM_THREADS"] = "1"

import numpy as np
from numpy.linalg import norm
from scipy.interpolate import make_interp_spline
from scipy.linalg import lstsq
from scipy.optimize import least_squares

from fit_cuts import cut_trials
from reception_body import AIR, TEST, VARIANTS, VIDEO, airborne_cut, pair_sites
from reception_flight import PLAY, RATE, RIGHT_VIEWS, ROOT, lighting
from sky_camera import SIGHTS
from sky_orders import command
from sun_flight import pitch_positions, save

RELEASE = PLAY["release"]
DELAY = 2241
PAN = 3418
# Jump cues around O9's observed foot lift, plus the early attempt.
CUES = (None, 114, 120, 126, 129, 132, 135, 138, 140)


def run_in(source):
    marks = np.array(SIGHTS["head"])
    view = pitch_positions(RELEASE, RELEASE, RELEASE, marks, RIGHT_VIEWS[source],
                           False, *lighting(source))
    return view.points, view.midpoint


def jump_line(source, model):
    all_hips = pair_sites(source, PAN, DELAY, "Center of Hips")
    centre = np.median(all_hips[[m == model for m, _ in VARIANTS]], axis=0)
    (site, speed), line = airborne_cut(centre)
    return centre, site, speed, line


def approach(run, base, cue, n, crown, speed, course):
    # The pre-release crown is a proxy for the runner's approach.
    # After leaving the grass the pelvis follows the two-camera estimate.
    t = (n - RELEASE) * RATE
    before = t < 0
    start, tempo = lstsq(np.c_[np.ones(sum(before)), t[before]], crown[before, :2])[0]
    active = (t >= 0) & (n <= 432)
    free = AIR & ~TEST
    when = (VIDEO[free] - RELEASE) * RATE
    window = t[active]
    target = crown[active, :2]
    seeds = np.tile(tempo, (len(base["cuts"]), 1))
    span = min(26, (cue // 6 + 1) if cue else 26)
    # Commands during the gather and in flight cannot steer the jump.
    desired = seeds[:span:2]

    def request(q):
        calls = seeds.copy()
        calls[:span] = np.repeat(q.reshape(-1, 2), 2, axis=0)[:span]
        calls[span:] = calls[span - 1]
        return dict(base, start=[*start, *tempo], cuts=calls.tolist())

    def errors(q):
        order = request(q)
        vector = q.reshape(-1, 2)
        terms = [0.006 * (vector - desired).ravel(), .01 * np.diff(vector, axis=0).ravel()]
        for hz in (120, 240):
            xy = run(command(dict(order, cuts=order["cuts"] + [order["cuts"][-1]] * 5),
                             cue / 120 if cue else None, hz, dense=True))
            sample = make_interp_spline(np.arange(len(xy)) / hz, xy, k=1)
            terms.extend([(sample(window) - target).ravel(), (sample(when) - course[free]).ravel(),
                          0.2 * ((sample(when[-1]) - sample(when[0])) /
                                 (when[-1] - when[0]) - speed)])
        return np.concatenate(terms)

    fit = least_squares(errors, desired.ravel(), method="lm", max_nfev=80)
    return request(fit.x), str(fit.message)


def compare(run, choice, hz, n, crown, speed, hips):
    order = choice["order"]
    cue = choice["jumpAt"]
    whole = dict(order, cuts=order["cuts"] + [order["cuts"][-1]] * 5 + [[0., 0.]] * order["hz"])
    trial = run(command(whole, cue, hz, verify=True))
    info = {k: v for k, v in choice.items() if k not in ("order", "solver")}
    row = dict(info, hz=hz, status=trial.get("interrupted") or "clear")
    if row["status"] != "clear":
        return row

    path = np.asarray(trial["path"])
    sample = make_interp_spline(np.arange(len(path)) / hz, path, k=1)
    early = (n >= RELEASE) & (n <= 432)
    approach_gap = norm(sample((n[early] - RELEASE) * RATE) - crown[early, :2], axis=1)
    gaps = norm(sample((VIDEO - RELEASE) * RATE) - hips[:, :2], axis=1)
    row.update(approach=max(approach_gap), at438=gaps[VIDEO == 438].item(),
               at441=gaps[VIDEO == 441].item(), jumpMax=max(gaps[AIR]))
    if cue is None:
        return row
    samples = np.array(trial["leaps"])
    in_air = np.flatnonzero(samples[:, 0])
    if len(in_air) == 0 or np.any(np.diff(in_air) != 1) or in_air[-1] == len(path) - 1:
        return dict(row, status="incomplete")
    first, last = in_air[0], in_air[-1] + 1
    motion = samples[in_air, 2:]
    row.update(lift=max(samples[:, 1]), takeoff=first/hz, landing=last/hz,
               airtime=(last-first)/hz, before=norm(samples[round(cue*hz), 2:]),
               vx=motion[0, 0], vy=motion[0, 1], speed=norm(motion[0]),
               velocityGap=norm(motion[0] - speed), airChange=max(norm(motion - motion[0], axis=1)))
    return row


def trials():
    original, = json.loads((ROOT / "examples/opening.json").read_text())
    base, = [r for r in original["orders"] if r["id"] == 9]
    records, attempts = [], []
    with cut_trials() as run:
        for source, model in (("lines", "body7"), ("lines", "rtmw"), ("feet", "body7")):
            n, crown = run_in(source)
            hips, _, speed, course = jump_line(source, model)
            for cue in CUES:
                order, solver = approach(run, base, cue, n, crown, speed, course)
                choice = dict(source=source, model=model, order=order,
                              jumpAt=cue / 120 if cue else None, solver=solver)
                attempts.append(choice)
                for hz in (120, 240):
                    records.append(compare(run, choice, hz, n, crown, speed, hips))
                print(source, model, cue, records[-1].get("velocityGap"), flush=True)

    save("reception-jump", records)
    (ROOT / "reports/reception-routes.json").write_text(
        json.dumps(attempts, allow_nan=False, indent=2) + "\n", encoding="utf8", newline="\n"
    )


if __name__ == "__main__":
    trials()
