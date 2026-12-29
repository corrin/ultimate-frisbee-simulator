# Forecasting four Ultimate passes from the disc and its shadow

**The same flight can look like a different throw when the starting
speed is restricted.** On O10's first return pass, the forehand's
3D error falls from 1.67 m to 0.14 m when the initial speed is inferred
from the early flight. All three throw families come within a centimetre
of one another on this comparison. The images cannot identify the grip.

Open [Measured throw](../Play.html#flight) and choose clip 5, pass 2.
Select Forehand and the game for the initial fit. Switch **Speed at first
sighting** between the camera estimate and the game's release limits.
The shaded period supplies the initial state. Only the later camera pairs
score the forecast. Use the export for every exposure, including gaps.

## What is being compared

Can an unmodified model predict the rest of the pass from a moving
start? Give each model the same state, then test whether the result
holds when each model supplies its own estimate. Reject a forecast
that lands before the last paired measurement. Withhold throw type,
possession and rankings when the result changes with the start,
unmeasured spin, angle or camera assumptions.

| Q2 clip and pass | Thrower to receiver | Early pairs | Later pairs | Last scored frame |
|---|---|---:|---:|---:|
| 5, pass 1 | O6 to O10 | 23 from 268–294 | 30 | 324 |
| 5, pass 2 | O10 to O6 | 7 from 413–420 | 5 | 428 |
| 5, pass 4 | O10 to O6 | 8 from 575–586 | 11 | 597 |
| 2, pass 4 | O12 to O9 | 17 from 403–419 | 13 | 435 |

Use the [two clocks](pass-clock.md) and zero-based 30000/1001 Hz
exposures. The [first pass](shadow-pass.md) has 53 pairs. Among the
[other nine passes](../examples/short-passes.csv) only three supply
both windows for this test. The [paired sites](return-arc.csv) come
from one camera, a field projection and a sunlight estimate. For clip 2,
fit [12 head and shadow pairs](../examples/clip2-sun.json) at frames
165 and 390. The [four foot checks](clip2-shadows.csv) at 446 miss by
1.3–14.3 pixels under the primary calibration. A small reprojection
residual cannot establish depth accuracy. The scores compare estimates
from the same camera, with correlated errors. These are development
passes. Later exposures are withheld from the fit, but the choices of
model and starting windows have seen these recordings.

Use SciPy least squares, the [game's release conventions](../play/arc-state.js)
and its 120 Hz integration to estimate starting position, direction,
speed, bank and nose angle. Fit pixel residuals of the plate and shadow
together. Use both drive seeds, 0.25 and 0.55, or the corresponding
speeds in m/s for the direct estimate. Hold the spin command at 0.9760
for the primary comparison, then try 0.5 and 0. The requested [spin
ranges](release-limits.md) differ by throw family. The observed disc is
already airborne. Its speed can be below the minimum of a throw preset.
The direct estimate changes only this input to an airborne comparison.
It gives no athlete a new throwing ability.

Start TDisc's UltraStar, the game at both 120 and 240 Hz and a gravity
control from the same position, velocity, plate orientation and body
rates in still air. Use the [measured-flight adapters](optitrack.md).
For an independent fit, repeat the early estimation with TDisc. Exclude
original FrisPy predictions and fits after the [rotation test](flight-heading.md).
The diagnostic CSVs preserve the rejected rows. Filter out either
`engine` or `fitEngine` equal to `FrisPy` before comparison.
The position-only gravity control retains its own label.

## How sensitive is the long pass?

The fixed camera, both calibration frames and forehand give the
following 3D RMS errors in metres on frames 295–324. Smaller is closer.
The game supplies the pose and spin at every start in this table.

| State | Game 120 Hz | TDisc |
|---|---:|---:|
| Game fit at 268 | 0.423 | 2.792 |
| Carry the game state to 294 | 0.423 | 0.232 |
| At 294, use last 9 pairs for position and velocity | 0.370 | 0.108 |
| At 294, use last 15 pairs | 0.325 | 0.260 |
| At 294, use all 23 pairs with a cubic | 0.373 | 0.372 |

The [660 forecasts](clip5-predictions.csv) cover 132 starts across
spin, calibration, fit and timing choices. Use NumPy polynomials on
the actual exposure times. The last 9 and 15 use quadratics. The
[additional slice tests](pass-slices.csv) use quadratics throughout,
including the full window. A seven-pair restart gives TDisc 0.104 m
on the forehand. The [independent fits](clip5-refits.csv) give TDisc
0.959 m on the forehand and 0.633 m on the backhand from 268.
The game's corresponding values are 0.423 and 0.814 m. None of these
differences establish which disc state the thrower produced.

On the nine-pair forehand restart, TDisc misses the plate by 2.17 px
RMS and shadow by 16.66 px RMS. On [four more exposures](../examples/clip5-reception.csv)
at 325, 326, 330 and 331 the 3D RMS rises to 0.268 m. Exposure 333
may already include hand contact. The predicted centre is 0.139 m
from the camera estimate, yet horizontally 2.28 m from O10's tracked
position at the possession tag. Do not use 333 or 334 to score free
flight. The [earlier release](release-mark.md) also fails at D5.

## Does a short return need a push pass?

Start at the first visible pair. Fit each model to the early observations
and score that model on the later pairs. Each entry is the RMS in metres
for **forehand / backhand / push** at the primary spin command and
camera setting.

| Pass | Game, preset speed range | Game, fitted m/s | TDisc, fitted m/s |
|---|---|---|---|
| 5, pass 2 | 1.666 / 1.985 / 0.136 | 0.137 / 0.140 / 0.136 | 0.149 / 0.148 / 0.150 |
| 5, pass 4 | 0.574 / 0.554 / 0.134 | 0.141 / 0.184 / 0.134 | 0.227 / 0.208 / 0.233 |
| 2, pass 4 | 0.258 / 0.172 / 0.292 | 0.258 / 0.172 / 0.292 | 0.163 / 0.212 / 0.149 |

Of 114 [game and TDisc fits](return-forecasts.csv), 55 reach a bound,
including all 48 forehand and backhand fits on the two O10 returns.
Those presets bottom out at 11 and 12 m/s. [Estimating speed directly](return-speeds.csv)
gives 7.06 and 10.59 m/s on the primary game forehands. All 114 fits
converge away from the bounds. Varying the calibration, lens and spin
creates more fits of the same throws, with no extra independent recordings.
The later 3D RMS excludes exposures with a visible plate alone. Those
can still contribute to the plate error in pixels. A blank score flags
an early landing or missing forecast for the corresponding window.

Do not select a universal derivative window from these passes. On
[restarts using fitted m/s](pass-slices-free.csv), retaining the game's
forehand motion gives 0.137 m on the first return. A quadratic over
all seven pairs increases that error to 0.219 m. Using all eight on
the second return reduces 0.141 m to 0.101 m. For O12's pass with the
backhand hypothesis, the 17-pair restart gives 0.052 m against
0.172 m with the game's motion. The estimated orientation and rotation
still come from the game in each case. None of these tests observes
the receiver taking control.

## Reproduce

Use [the two UFA videos](pass-clock.md), the [disc fork](../play/README.md)
and the [flight environment](optitrack.md). The reference run used
Python 3.12.14, NumPy 2.5.5, SciPy 1.18.1, OpenCV 5.1.0, Node 24.19.0,
disc 5a18530, TDisc ec3d950 and FrisPy 4715eb9. Omit the video paths
to use the stored marks without verifying the source files.

```sh
python pass_clock.py path/to/right4.mp4 path/to/right2.mp4
python shadow_pass.py path/to/right4.mp4
python arc_fit.py
python pass_forecast.py path/to/right4.mp4
python pass_refit.py
python return_flight.py
python return_flight.py --air-speed
python pass_slices.py
python pass_slices.py --air-speed
python game_flights.py
python flight_heading.py
python -m pytest -q test_pass_forecast.py test_release_limits.py
node --test play/game-flight.test.js play/flight-lab.test.js
npm run build
```

The [offline test](../play/game-flight.test.js) checks 160 first-pair
and 328 later-start forecasts against the saved results. The two game
clocks run locally. The TDisc and gravity rows replay saved predictions.
Changing a later sighting may change the score. It cannot change the
flight or become a player's input.
