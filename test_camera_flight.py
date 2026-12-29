"""The clip 5 camera view scores simulated disc positions outside player execution."""

import json
import subprocess
from copy import deepcopy

import numpy as np
import pytest

from camera_flight import FILM, ROOT, camera, checks, compare


def test_ground_controls_exclude_the_pass_and_disc():
    project, rms = camera(FILM)
    assert set(FILM["calibration"]["feet"]).isdisjoint({"6", "9", "10"})
    altered = deepcopy(FILM)
    altered["disc"] = []
    altered["checks"] = []
    assert camera(altered)[1] == rms
    assert rms < 5
    test = list(checks(FILM, project))
    assert len(test) == 18
    assert np.sqrt(np.mean([p["error"] ** 2 for p in test])) < 9
    ground, sky = project([[66, 31, 0], [66, 31, -2]])
    assert sky[1] < ground[1]


def test_camera_extrapolation_and_release_discontinuity():
    film = deepcopy(FILM)
    film["release"] = [264]
    with subprocess.Popen(
        ["node", "play/camera-pass.js"],
        cwd=ROOT,
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        text=True,
    ) as motor:
        settings = json.loads(motor.stdout.readline())
        try:
            baseline = next(compare(film, motor, settings, "carry"))[0]
            held = next(compare(film, motor, settings, "carry", keep_plane=True))[0]
            assert held["normalChange"] == 0
            assert held["speed"] == baseline["speed"]
            assert held["velocityChange"] == baseline["velocityChange"]
            assert held["bank"] is None
            assert baseline["siteAtTag"] == pytest.approx(8.86052, abs=1e-4)
            assert baseline["normalChange"] > 59 and baseline["opening"] > 40

            def estimate():
                return [
                    r
                    for r, _ in compare(
                        film, motor, settings, "swing", scopes=["early"]
                    )
                ]

            before = estimate()
            forehand = next(r for r in before if r["type"] == "forehand")
            assert forehand["reach"] == "Review release contact"
            assert forehand["ids"] == "5"
            assert forehand["time"] == pytest.approx(8 / 120)
            assert all(r["earlyRMS"] is not None for r in before)
            rejected = list(
                compare(film, motor, settings, "swing", scopes=["all"], keep_plane=True)
            )
            assert all(
                r["fitStatus"] == "No airborne start"
                and not r["converged"]
                and not pixels
                for r, pixels in rejected
            )
            for obs in film["disc"]:
                if obs[0] > film["fitThrough"]:
                    obs[1] += 500
            after = estimate()
            for a, b in zip(before, after, strict=True):
                assert a["lateRMS"] != b["lateRMS"]
                assert {k: v for k, v in a.items() if k != "lateRMS"} == {
                    k: v for k, v in b.items() if k != "lateRMS"
                }
                assert a["stepPixels"] < 1
        finally:
            motor.stdin.close()
    assert motor.returncode == 0
