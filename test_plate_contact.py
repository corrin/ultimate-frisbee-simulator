import json

import numpy as np

from optitrack import LAB, ROOT, frispy_air
from pass_forecast import state
from pass_refit import candidates
from plate_contact import clearance


def test_low_drone_releases_cannot_lift_the_rim_out_of_the_pitch():
    footage = json.loads((ROOT / "examples/low-drone-starts.json").read_text())
    times = np.array([0, 1 / 120])
    grounded = 0
    with candidates(airspeed=True) as (_, trial):
        for r in footage["attempts"]:
            starts_clear = r["pass"] == 6 and r["fit"] == "disc120"
            inputs = r["throw"], r["spin"], r["airspeedShot"]
            game = trial("disc120")(*inputs, times)
            other = trial("TDisc")(*inputs, times)
            raw = state(game["opening"])
            gravity, _, contact = frispy_air(raw, times, True)
            height = clearance(raw[0][1], LAB * raw[2])
            if starts_clear:
                assert height > 0
                assert "ground" not in game and np.isinf(other["ground"])
                assert contact is None and len(gravity) == 2
            else:
                grounded += 1
                assert height < 0
                assert game["ground"] == other["ground"] == contact == 0
                assert len(game["path"]) == len(other["path"]) == len(gravity) == 0
    assert grounded == 7 and len(footage["attempts"]) == 9
