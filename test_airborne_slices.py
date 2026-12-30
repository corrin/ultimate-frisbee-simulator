import json

import numpy as np
import pytest

from airborne_slices import (
    EARLY_PAIRS,
    RATE,
    ROOT,
    cut,
    launch,
    lighting,
    pairs,
    pass_timing,
    shots,
)


def test_every_airborne_cut_respects_all_camera_anchors():
    openings = json.loads((ROOT / "examples/airborne-openings.json").read_text())
    reference = json.loads((ROOT / "examples/airborne-checks.json").read_text())
    keys = {(row["clip"], row["pass"], row["frame"]) for row in openings}
    assert len(keys) == len(openings) == 33
    for clip, number in EARLY_PAIRS:
        key = clip, number
        camera, track = pass_timing(key)
        marks = pairs(key)
        comparison = next(f for f in reference if (f["clip"], f["pass"]) == key)
        for frame in range(track["release"][1] + 1, track["tag"]):
            window, early, t = cut(key, frame, marks)
            if window["status"] != "eligible":
                assert (clip, number, frame) not in keys
                continue
            assert (clip, number, frame) in keys
            assert window["pairs"] + window["ambiguous"] + window["later"] == len(marks)
            assert len(early) == window["pairs"]
            assert early[-1, 0] == window["through"]
            assert comparison["from"][str(frame)] == window["scoreFrom"]
            for anchor in camera["release"]:
                elapsed = (frame - track["release"][1]) / 10
                assert (window["through"] - anchor) * RATE <= elapsed
                assert (window["scoreFrom"] - anchor) * RATE > elapsed
                assert (camera["arrival"][0] - anchor) * RATE > elapsed
            changed = marks.copy()
            changed[len(early) :, 1:] = np.nan
            same, observed, time = cut(key, frame, changed)
            assert window == same and time == t
            np.testing.assert_array_equal(early, observed)


def test_visible_disc_pairs_alone_reproduce_an_airborne_opener_for_each_pass():
    openings = json.loads((ROOT / "examples/airborne-openings.json").read_text())
    with shots(airspeed=True) as (settings, fly):
        for clip, number in EARLY_PAIRS:
            row = next(r for r in openings if (r["clip"], r["pass"]) == (clip, number))
            window, early, elapsed = cut(
                (clip, number), row["frame"], pairs((clip, number))
            )
            assert window["status"] == "eligible"
            camera, sun = lighting(clip, "fixed", "both")
            for style, source in row["fits"].items():
                check = launch(settings, fly, camera, sun, early, elapsed, style)
                assert check["status"] == source["status"] == "airborne"
                for k in ("position", "velocity", "orient", "omega"):
                    np.testing.assert_allclose(
                        check["disc"][k], source["disc"][k], atol=1e-8
                    )
            with pytest.raises(ValueError, match="prefix"):
                launch(settings, fly, camera, sun, early[:3], elapsed, "forehand")
            with pytest.raises(ValueError, match="prefix"):
                launch(settings, fly, camera, sun, early, 0, "forehand")
