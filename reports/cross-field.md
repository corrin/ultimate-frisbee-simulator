# One throw, two cameras

**O2 to O9 across midfield, Q2 clip 1, pass 5.** We can recover a throw
that flies past the cameras on its own. The best full-flight match here
misses the two-camera estimate by up to **18.1 cm**. Asking the same
model to predict the finish from the first 0.98 s gives **1.51 m**.
The recordings leave the release time, grip, wind, spin, orientation
and actual catching motion unresolved.

[Open the comparison](../Play.html#stereo). For the video layer, build the
[private review](field-view.md#optional-private-copy-with-both-images) and
choose **One throw, two cameras**. Start with **Left camera only**, then
**Both views + depth**. Select **TDisc** under **Fit with**. Change just
**Replay in** to **Game**. That experiment transfers the identical launch
between models. **Save order** exports the throw request. The position
comes from the selected trial. Loaded orders run through the game.

## The test

Fit one throw with the [disc motor](../play/throw-order.js) from the
[disc fork](../upstream/disc) at `5a18530`. Compare the game's 120 Hz
integration, 240 Hz replay and [TDisc's UltraStar](https://github.com/TDisc/FrisPy/blob/ec3d950d17f581ee07372a84e8cd9d13077c9820/frispy/discs.py)
using the [existing adapter](../tdisc_flight.py). Test both full fits and
predictions with later sightings withheld. Wind is zero. The comparison
changes launch parameters only. It leaves the models' coefficients alone.

For each model and set of views, [fit](../cross_orders.py) six starting
orders, a forehand, backhand and push from each of two power estimates.
Use the same [SciPy optimisation](../fit_throw.py) and rank by maximum
miss on the selected observations. The single-camera starts assume
1.7 m for initialising the search. Both-camera starts use only the selected
paired sites. The optimiser can vary the position, direction, power, bank,
pitch, nose and spin subject to order limits. These are local solutions.
A parameter reaching a bound or a low miss does not prove that an
athlete could throw it. Several timings or throw types may explain the
same observations. No receiver location, later correction or forced
arrival enters either flight.

| Engine | Full fit uses | Left sightline | Right sightline | 3D peak |
|---|---|---:|---:|---:|
| Game | Left | 9.3 cm | 3.78 m | 14.77 m |
| Game | Right | 3.79 m | 9.7 cm | 14.74 m |
| Game | Both sightlines | 26.8 cm | 26.8 cm | 1.19 m |
| Game | Both + depth | 43.5 cm | 47.1 cm | 47.1 cm |
| TDisc | Left | 4.5 cm | 58.0 cm | 2.33 m |
| TDisc | Right | 17.0 cm | 3.5 cm | 71.1 cm |
| TDisc | Both sightlines | 5.2 cm | 5.2 cm | 26.3 cm |
| TDisc | Both + depth | 7.1 cm | 7.1 cm | 18.1 cm |

Sightline scores measure shortest distance in metres to each camera ray.
The 3D column compares the simulated centre with triangulated points.
It uses the same observations again. The largest errors can occur at
different times. In both single-camera game fits the inferred starting
point sits at the sideline, far from the thrower. That makes these
implausible releases despite the close matches on one side.

The full game fit selects a **13.71 m/s forehand**. The full TDisc fit
selects a **12.24 m/s backhand**. Playing the backhand in the game reaches
the ground at 1.792 s. TDisc with the game's forehand lands at 2.175 s.
Film continues to 2.336 s. A ground strike invalidates the remaining
window. A short [independent lab throw](optitrack.md) and the
[shadow experiments](sun-flight.md) give separate evidence about these
engines. One match cannot rank them for all throws.

## Hide the finish

The early fit uses 59 left images and 29 right images ending at
0.984 s. Both rays and paired depth enter the fit. The remaining 79
exposure times include 39 more 3D observations.

| Engine | Early order | Opening 3D | Later left | Later right | Later 3D |
|---|---|---:|---:|---:|---:|
| Game | Forehand | 18.3 cm | 2.32 m | 2.33 m | 2.66 m |
| TDisc | Push | 17.4 cm | 1.45 m | 1.64 m | 1.51 m |

The early game order fitted to rays alone comes within 3 cm of both
rays in its opening and reaches the turf at 2.133 s. Selection of this
play and the camera setup use the recording. Withholding the finish
tests the launch estimate on this throw, without testing an autonomous AI.

## How well do we know the position?

* The [two source videos](../examples/cross-field.json) are the left and
  right halves of the [UFATrack](https://github.com/open-starlab/UFATrack)
  game. Use seven field marks on the left and four on the right. The primary
  calibration excludes player positions. The [OpenCV comparison](../cross_field.py)
  uses undistorted rays, projection matrices and
  [triangulation](https://docs.opencv.org/4.x/d9/d0c/group__calib3d.html).
* The nearby [board change](cross-panels.csv) is at right 762 and left
  1521. One right exposure lasts two left intervals. Pair left frame
  `2 × right − 3` with the right frame. A later change at 1662 and
  3319 gives −5. These changes cannot establish exact shutter times.
  Release is a trial at right 654 and left 1305.
* Retain [136 left sightings](../examples/cross-left.csv) at 60000/1001 Hz
  and [70 right sightings](../examples/cross-right.csv) at 30000/1001 Hz.
  There are 138 distinct observation times and 68 pairs. The horizontal
  start-to-end distance between paired points is 18.90 m. The estimated
  apex is 2.19 m above the field. Extra sightings enter their own scores
  even though the film scrubber advances one right frame at a time.
* Median sum of distances from each triangulated site to the two camera
  lines is 0.78 cm. The worst sum is 3.79 cm. This tests consistency.
  Moving the left clock one exposure earlier changes the inferred 3D sites
  by a median 19.5 cm and at most 37.3 cm. Try **Check camera timing**
  and **Peak timing shift**. Alternate field, radial and foot calibrations
  change a site by as much as 24, 62 and 67 cm respectively. The
  [geometry trials](cross-geometry.csv) are sensitivity checks, with no
  probability assigned to the clock or lens errors.

## Ten shadows left out of every fit

[Estimate sunlight](../cross_shadow.py) using sixteen
[head and shadow observations](../examples/cross-shadows.json) from
two left frames. Back-project ten separate right-camera shadows to the turf.
Measure perpendicular distance from each disc estimate to the ray from
the shadow toward the sun. Truncate at the turf. This test reuses field
calibration, with a different source of depth. It cannot independently
certify either camera.

| Full-flight estimate | Median miss | Worst miss |
|---|---:|---:|
| Camera pair | 5.7 cm | 14.3 cm |
| Game, both + depth | 16.6 cm | 30.1 cm |
| TDisc, both + depth | 7.6 cm | 18.4 cm |
| TDisc, both rays | 5.6 cm | 15.5 cm |

The ten shadows are unevenly spaced, seven bunched near the start.
Using each sunlight panel separately moves the two-camera worst miss
to 18.2 or 22.6 cm. The [full table](cross-shade.csv) retains estimates
behind the shadow and the trials using only one camera.

[Game starts](cross-disc120-orders.json) · [Game transfers](cross-disc120-transfer.csv)
· [TDisc starts](cross-TDisc-orders.json) · [TDisc transfers](cross-TDisc-transfer.csv)

## Reproduce

Use the [source checkout](../SETUP.md). The two commands labelled private
and the last command require the original recording. Saved observations
and orders suffice to replay the scores using `--score-only` on
`cross_orders.py`. The launch search has six deterministic starts per
comparison. The browser checks the exact exposure clock and launch state
before presenting a [precomputed TDisc flight](../cross_playback.py).

```powershell
$env:OPENBLAS_NUM_THREADS = '1'
.venv/Scripts/python.exe cross_field.py --video data/reference/video  # private
.venv/Scripts/python.exe cross_shadow.py --video data/reference/video --read-only  # private
.venv/Scripts/python.exe cross_field.py
.venv/Scripts/python.exe cross_orders.py
.venv/Scripts/python.exe cross_playback.py
.venv/Scripts/python.exe cross_shadow.py
.venv/Scripts/python.exe field_view.py
.venv/Scripts/python.exe -m pytest -q test_cross_field.py
node --test play/cross-throw.test.js
npm.cmd run build
.venv/Scripts/python.exe field_view.py --local
```
