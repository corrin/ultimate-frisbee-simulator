from flight import ROOT, compare, crossing
import pytest


def test_flat_release_and_ground():
    time, height = crossing(10, 1, 62, 3, vacuum=True)
    assert time == pytest.approx(.3)
    assert height == pytest.approx(1 - 9.81 * .3**2 / 2)
    assert crossing(10, 1, 62, 6, vacuum=True) is None
    assert crossing(10, 1, 62, 3)[1] > height


def test_release_measurement_uncertainty(tmp_path):
    fixture = ROOT / "examples/throw.csv"
    assert list(compare(fixture))[0][-1]
    miss = tmp_path / "miss.csv"
    miss.write_text(fixture.read_text().replace("0.55855", "0.57"))
    assert not list(compare(miss))[0][-1]
    miss.write_text(fixture.read_text().replace("synthetic-vacuum", "holder"))
    with pytest.raises(ValueError):
        list(compare(miss))
