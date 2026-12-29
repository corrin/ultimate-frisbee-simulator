# Does the same throw change when the field turns?

**Exclude the original FrisPy model from prediction and launch selection.**
In still air above level ground, rotating the whole play about the
vertical should rotate the path by the same angle. The 120 and 240 Hz
game runs and TDisc passed on all four starting states. FrisPy failed
on all four. Its no-air control passed for position alone.

## Smallest recorded failure

Use the [100 Hz capture](optitrack.md) through frame 165, marker plane
and seven-sample quadratic estimate. Rotate position, velocity and
orientation together by 45° about vertical Y. Body-axis angular velocity
stays the same. Compare the same 24 later exposures after undoing the
rotation. The largest position difference in FrisPy is 0.286 m. The
largest normal difference is 111°. The throw is deterministic.

The [regression](../test_release_limits.py) checks the initial angular
velocity against the derivative of the solver's own quaternions over
the first 100 ns. Its two starts agree with the requested rates to
0.00002 rad/s. The [adapter](../optitrack.py) also checks the solver's
reported lab rates. These checks isolate the discrepancy to evolution
after the start.

| Starting state | Largest FrisPy position change | Largest normal change |
|---|---:|---:|
| UTA, frame 165 | 0.286 m | 112.49° |
| O6 paired forehand, frame 268 | 0.00373 m | 0.25° |
| Skilled group pose with command rates | 0.0195 m | 0.50° |
| Same pose with study rates | 5.914 m | 147.85° |

Each column takes its maximum over 45°, 90° and 180°. The two
[group cases](release-limits.md) are sensitivity tests using reported
means. Across [all 60 comparisons](flight-heading.csv), maximum
position changes were below 1.1 × 10⁻¹³ m for either game step and
5.4 × 10⁻¹⁰ m for TDisc. Their maximum normal changes were below
0.000001°. Passing this check is necessary for a field simulation.
It cannot establish flight accuracy.

[FrisPy 4715eb9](https://github.com/tmcclintock/FrisPy/blob/4715eb9f7436f1580a63cbbbadccc38a3929583a/frispy/equations_of_motion.py)
uses Euler rates in its coordinate derivative and returns the calculated
torque vector directly in the rate derivative. It stores the two
inertias but does not use them in that calculation.
[TDisc ec3d950](https://github.com/TDisc/FrisPy/blob/ec3d950d17f581ee07372a84e8cd9d13077c9820/frispy/equations_of_motion.py)
uses quaternions and body rates. The experiment tests the complete
implementations and cannot assign each metre of error to a single term.

## What remains usable

[Measured throw](../Play.html#flight) offers the game, TDisc and a
gravity-only position check. The latter's angle changes by as much as
150.05° under the rotation, so the browser omits it. Retain the original
FrisPy rows in the diagnostic files to reproduce failures. Exclude
rows with engine or fitEngine equal to FrisPy from comparisons, labels
and training, including trajectories another solver propagated from a
FrisPy fit. Discard conclusions based on its errors in the measured
throw, f2302, the synthetic transfer and the camera fits.

Use the [flight environment](optitrack.md) and [local disc checkout](../play/README.md).
Run `python flight_heading.py`, `python -m pytest -q test_release_limits.py`,
`python flight_lab.py`, `python game_flights.py`,
`node --test play/flight-lab.test.js play/game-flight.test.js` and
`npm run build`. The rotation check reads the recorded capture and
the exported O6 launch. Run the export before checking a new fit.
