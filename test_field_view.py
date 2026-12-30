"""Check the UFA film view against the OpenCV field lens and the game clocks."""

import json
import subprocess

import numpy as np

from camera_flight import FILM, camera
from field_view import LENS, ROOT, field_view, film_windows


def test_four_passes_include_every_required_exposure():
    lens = field_view()
    assert list(film_windows(lens)) == [
        (5, 264, 333),
        (2, 397, 441),
        (5, 409, 434),
        (5, 573, 603),
    ]
    saved = json.loads(LENS.read_text())
    for key in ("f", "position", "orientation", "rms"):
        np.testing.assert_allclose(lens[key], saved[key], atol=1e-7)
    for key, view in lens["passes"].items():
        other = saved["passes"][key]
        assert view["track"] == other["track"]
        assert view["video"] == other["video"]
        assert view["trial"] == other["trial"]
        assert json.loads(json.dumps(view["shadow"])) == other["shadow"]
        np.testing.assert_allclose(view["light"], other["light"], atol=1e-6)
        assert json.loads(json.dumps(view["disc"])) == other["disc"]


def test_launch_points_in_the_game_camera_match_opencv():
    starts = json.loads((ROOT / "examples/airborne-openings.json").read_text())
    positions = [
        fit["disc"]["position"] for start in starts for fit in start["fits"].values()
    ]
    # The UFATrack axes used by the fixed camera have positive z down.
    view, _ = camera(FILM)
    expected = view([(x, y, -h) for x, h, y in positions])
    rendered = subprocess.run(
        [
            "node",
            "--input-type=module",
            "-e",
            """
            import { fieldLens, fieldPixels } from './play/field-view.js';
            import { readFileSync } from 'node:fs';
            const lens = fieldLens();
            const points = JSON.parse(readFileSync(0, 'utf8'));
            console.log(JSON.stringify(points.map(p => fieldPixels(lens,p))));
            """,
        ],
        input=json.dumps(positions),
        text=True,
        cwd=ROOT,
        check=True,
        capture_output=True,
    )
    assert expected.shape == (66, 2)
    np.testing.assert_allclose(
        json.loads(rendered.stdout), expected, rtol=0, atol=0.001
    )


def test_selected_player_speed_and_playback_rate_are_separate_controls():
    from pathlib import Path

    import pytest
    from playwright.sync_api import sync_playwright

    with sync_playwright() as pw:
        if not Path(pw.chromium.executable_path).exists():
            pytest.skip("Playwright Chromium unavailable")
        browser = pw.chromium.launch(headless=True, channel="chromium")
        try:
            page = browser.new_page()
            page.set_content((ROOT / "play/physics.html").read_text(encoding="utf8"))
            ids = page.locator("[id]").evaluate_all("els => els.map(e => e.id)")
            assert len(set(ids)) == len(ids)
            page.locator("#physicsPanel").evaluate("el => el.hidden = false")
            rate = page.locator("select#physPace")
            assert rate.get_attribute("aria-label") == "Playback speed"
            assert rate.input_value() == "0.25"
            assert rate.locator("option").all_text_contents() == [
                "0.1×", "0.25×", "0.5×", "1×"
            ]
            assert page.locator("p#physVelocityCount").count() == 1
            assert page.locator("#physStride").is_hidden()
        finally:
            browser.close()
