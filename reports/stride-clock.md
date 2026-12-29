# Which velocity belongs at a slice boundary?

**All three methods use retrospective velocity estimates.** Five
samples give the closest half-second path here. Seven give the
closest initial motion. Both increase failed speed requests.
See [position starts](player-history.md) to exclude later rows.
[Choose a slice](../Play.html#motion),
select clip 5 and start at frame 25. Try both fits against the original
start. The simulator reports the velocity the motor actually reaches.

## What can be tested

A cutter is already turning at a possession change. Does an estimate
from the approach improve the direction at that instant and the
subsequent run? Require the opening position to stay put,
the same subsequent decisions and no new physical
dispute for a clean comparison. Distinguish a bad request from a motor
that cannot attain it. A fit to nearby positions cannot alone identify
the actual speed at an instant.

[UFATrack](https://github.com/open-starlab/UFATrack#raw-ufatrack-columns-overview)
exports both x and y components and separate speed and direction
annotations. On 16,184 of 79,912 non-opening player rows the supplied
speed and the length of the vector differ by at least 1 m/s. At
Q2 clip 13 frame 95, player 8, the speed column reads 187.30 m/s.
The components (5.30, −2.08) give 5.69 m/s. The motor never receives
the speed column. Even where the two agree, the recorded positions
and velocities can share a tracking error.

In [20 clips](track-clock.csv), the mean discrepancy against movement
between neighbouring positions is 1.084 m/s for speed and angle
interpreted in degrees. It is 0.322 m/s for the components. Acceleration
agrees with the backward difference of the components to within
0.135 m/s². In an exploratory comparison the mean discrepancy of
the components was 0.325 m/s against the preceding displacement
and 0.522 m/s against the following one. A [direct check](velocity-support.csv)
finds every component compatible with the mean of five incoming
intervals centred on the row, with truncated edges. The effective
midpoint in the interior is half a sample earlier than the row.

## A moving opening

Treat the five or seven most recent vectors, up to and including the
start, as interval averages at the midpoints. Fit a quadratic to each
component separately with [ML.js](https://github.com/mljs/regression-polynomial)
and evaluate it at the slice boundary, half a sample past the last
midpoint. The final vector can include positions 0.2 s beyond the start.
[The offline comparison](../track_clock.py) uses SciPy
[Savitzky–Golay coefficients](https://docs.scipy.org/doc/scipy/reference/generated/scipy.signal.savgol_coeffs.html)
at the same evaluation point. Use the source if the clip has too few
preceding observations. Missing values are errors. Original records
are unchanged.

[Prepare the stride](slices.md#preparing-each-runner) using this
request. The upstream motor controls velocity, foot contact and
acceleration. All three openings receive identical half-second
mock orders, including pivot requests at holder changes. The orders
use later positions offline. The initial velocity can share some of them.
The scorer checks motion across the 0.2 s centred on each start.
The next-sample column extrapolates the achieved opening vector over
0.1 s for comparison only. Half-second error comes from executing
the play, including the subsequent orders.

[All 5,508 overlapping windows](stride-clock.csv) have six preceding
frames and five subsequent frames. Each method has 77,112 player
starts. Means weight each player start equally. The comparison uses
all 20 clips and is exploratory. Clip groups used for earlier
regressions cannot serve as fresh holdouts.

| Start | Request vs positions (m/s) | Motor vs request (m/s) | Motor vs positions (m/s) | Next sample (m) | After 0.5 s (m) | Windows over 0.5 m/s | Contact flags |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Source | 0.321 | 0.020 | 0.337 | 0.053 | 0.198 | 790 | 1,847 |
| Five | 0.184 | 0.023 | 0.204 | 0.032 | 0.186 | 887 | 1,853 |
| Seven | 0.170 | 0.028 | 0.193 | 0.036 | 0.191 | 1,007 | 1,858 |

In 3,634 windows all three runs avoid contact and support flags.
Mean half-second position errors in these matched windows are
0.188, 0.176 and 0.181 m respectively. Both fits retain lower mean
error on every clip. All three starts put every runner at the
opening position within 10⁻¹² m. No support shifts were reported.

[Changes in contact flags](stride-contact.csv) go both ways.
Five samples add 16 and remove 10. Seven add 24 and remove 13.
At Q2 clip 6 frame 62, keep only players 8 and 12 and their orders.
At the fifth motor tick, the seven-sample start brings them to
0.6391 m, inside the 0.640 m combined collision radius. The other
two start controls stay clear. [The two-player test](../play/motion.test.js)
reproduces the full team's flag. Keep this window out of physical
and tactical conclusions. The radius belongs to the simulation.

Mean half-second error decreases in every clip with either fit. At
clip 5 frame 25 the five-sample request for O10 is (5.97, 3.61)
m/s. The achieved velocity differs by 0.029 m/s from the neighbouring
positions, versus 0.641 for the source request. D9's discrepancy
falls from 0.485 to 0.262 m/s. This is an opening check. The
[autonomous pass](shadow-pass.md) uses three positions and
remains unresolved.

The 0.5 m/s threshold flags any runner whose opening speed vector
misses the request by that amount. It is a display threshold. The
[largest misses](stride-limits.csv) include clip 9 at frame 192.
Player 7's source speed is 14.87 m/s, the five-sample request 15.98
and the seven-sample one 16.90. Even the centred position check
suggests 17.15 m/s. The motor supplies about 7.51 m/s. No estimate
from this disagreement establishes a human limit.

## Reproduce

Use the [simulator dependencies](../play/README.md#run-or-rebuild),
disc commit 5a18530, Node 24.19.0, ml-regression-polynomial 4.0.0,
Python 3.12.14, SciPy 1.18.1 and NumPy 2.5.5.

```sh
python track_clock.py
node play/check-approach.js
node play/slice.js 2_5 25 30 history - five slice
node --test play/motion.test.js
python -m pytest -q test_track_clock.py
npm run build
```

The initial rows in the CSV include requestVx, requestVy, approachSamples
and requestMiss when a fit is selected. A one-sample entry means the
recorded components supplied the start. Keep vx and vy as the original
record, simVx and simVy as the motor outcome, and positionVx and
positionVy as an offline check only.
