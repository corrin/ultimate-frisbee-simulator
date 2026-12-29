"""Pre-clip camera observations do not change the motor's target state."""

from copy import deepcopy

from camera_entry import ENTRY, comparison


def test_opening_motion_is_understated_across_height_and_lens_assumptions():
    rows = list(comparison())
    assert len(rows) == 54
    for row in rows:
        if row["phase"] == "running":
            assert abs(row["difference"]) < 40
        else:
            assert row["observed"] > 125
            if row["method"] == "source":
                assert row["predicted"] < 40
            assert row["difference"] < -20


def test_later_cap_measurements_do_not_change_the_pre_clip_check():
    changed = deepcopy(ENTRY)
    for p in changed["cap"]:
        if p[0] > ENTRY["firstFrame"]:
            p[1] += 100
    assert [r for r in comparison() if r["phase"] == "before"] == [
        r for r in comparison(changed) if r["phase"] == "before"
    ]
