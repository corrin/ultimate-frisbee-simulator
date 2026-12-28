import numpy as np
import pytest

from infer_cuts import cuts, ultimate, velocity


def test_d5_orders_and_private_history():
    d5 = ultimate(10, 135, 5)[0]
    assert [row[0] for row in d5["orders"]] == [0, 14, 33]
    a = np.array(d5["points"])
    b = a.copy()
    b[13:] += 100
    for window in (2, 5):
        np.testing.assert_array_equal(velocity(a,12,window),velocity(b,12,window))
    with pytest.raises(ValueError):
        cuts(a[:-1])
