import json
from copy import deepcopy
from itertools import batched

from square_entry import FILM, ROOT, compare


def test_square_camera_checks_each_speed_at_the_same_times_and_heights():
    rows = list(compare())
    assert len(rows) == 81
    start = json.loads((ROOT / "examples/square-start.json").read_text())
    for locked, source, adjacent in batched(rows, 3):
        assert (
            len(
                {
                    tuple(
                        row[k]
                        for k in (
                            "clockShift",
                            "height",
                            "halfWindow",
                            "measuredU",
                            "measuredV",
                        )
                    )
                    for row in (locked, source, adjacent)
                }
            )
            == 1
        )
        assert locked["vy"] < 0 < source["vy"]
        assert [source["vx"], source["vy"]] == start["velocity_m_s"]
        assert 25 < adjacent["error"] < source["error"] < locked["error"]
        assert source["fieldRMS"] < 2
        assert 6 < source["footRMS"] < 7


def test_square_foot_check_is_independent_of_camera_fit():
    film = deepcopy(FILM)
    film["checks"]["feet"]["4"][0] += 200
    reference = next(compare())
    changed = next(compare(film))
    assert changed.pop("footRMS") > reference.pop("footRMS")
    assert changed == reference
