import subprocess
import sys

import pytest

from flight import ROOT, compare, crossing


@pytest.mark.parametrize(
    "first, second, required",
    [("flight", "tdisc_flight", "tdisc"), ("tdisc_flight", "flight", "FrisPy")],
)
def test_flight_comparisons_reject_the_other_disc_model(first, second, required):
    # Both libraries occupy the same Python package name.
    run = subprocess.run(
        [sys.executable, "-c", f"import {first}; import {second}"],
        check=False,
        cwd=ROOT,
        capture_output=True,
        text=True,
    )
    assert run.returncode != 0
    assert f"requires upstream/{required}" in run.stderr


def test_flat_release_and_ground():
    time, height = crossing(10, 1, 62, 3, vacuum=True)
    assert time == pytest.approx(0.3)
    assert height == pytest.approx(1 - 9.81 * 0.3**2 / 2)
    assert crossing(10, 1, 62, 6, vacuum=True) is None
    assert crossing(10, 1, 62, 3)[1] > height


def test_o7_level_backhand_reaches_receiver_plane():
    hit = crossing(15.75, 0.9699, -50, 7.054813959276322)
    assert hit == pytest.approx((0.475982, 0.795064), abs=1e-5)


def test_release_measurement_uncertainty(tmp_path):
    fixture = ROOT / "examples/throw.csv"
    (measured,) = compare(fixture)
    assert measured[-1]
    miss = tmp_path / "miss.csv"
    miss.write_text(fixture.read_text().replace("0.55855", "0.57"))
    (rejected,) = compare(miss)
    assert not rejected[-1]
    miss.write_text(fixture.read_text().replace("synthetic-vacuum", "holder"))
    with pytest.raises(ValueError):
        list(compare(miss))
