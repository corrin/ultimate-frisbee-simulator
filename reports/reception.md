# Can O9 get both hands to O12’s throw?

[See O9 attempt a high rim catch](../Play.html#pincers) · [Compare the earlier reach](../Play.html#angles) · [Try the grips](catches.md)

**Both index fingers overlap the rim at the first sampled touch.** This
happens at 1.425 s at 120 Hz and 1.42083 s at 240 Hz on both camera fits.
The earlier reach crosses the hands about 42 ms into the run. The high
rim approach keeps them separate, but still fails the track, footing and
grip tests. [Check the wrists](wrist-window.md) for the difference between
the filmed motion and the simulated reach.

Use **See O9 at the catch** to see the legs, then **Inspect hand contact**.
Step back one tick. **Game camera** and **Broadcast** show the same simulation
from the two calibrated directions. On a [private copy](field-view.md), they also
show the [source game](https://www.youtube.com/watch?v=Sp59VpBLi4w&t=52s)
when the recordings are present. The broadcast cuts in during O9’s approach.
The viewer returns to the sideline for earlier frames.

This is UFA Q2, clip 2, pass 4. One observer chooses the routes and release from
the replay. At execution the coach gives each runner only the current motor
request. There are no autonomous decisions, future contact results, flight
corrections or forced catches. Four limitations decide the interpretation.

* **Release.** The flight already starts free at sideline exposure 397.
  At that instant the gap to O12’s surface is [13.0 cm on field lines](sweep-pincer-2-4-240-rim-pairs.csv)
  or [7.6 cm with the additional foot locations](sweep-pincer-feet-2-4-240-rim-pairs.csv).
  The two throws start 50.6 and 56.5 cm horizontally from O12’s simulated
  position. The rig has yet to deliver either flight from a planted throw.
* **Ground support.** The [earlier trial](turf-receiver.csv) moves O9’s ankle
  30.1 cm in 4.17 ms. In the [high rim trial](pincer-turf.csv) at 240 Hz,
  O9’s largest ankle step is 6.45 cm. All 14 players still have shoe
  geometry below the turf at some point, reaching 4.73 cm below it for D7.
* **Depth.** A close fit to two cameras can still miss by over 30 cm in 3D.
  No camera configuration here establishes a 10 cm measurement on grass.
* **Control.** At 240 Hz the first overlapping pose puts the disc centre 19.7 cm
  from the proposed grip. The simulation stops. The visible catch in the
  recording cannot be assigned to a simulated player.

## What changes when we see the same throw twice?

Use the [sideline disc and shadow observations](sun-flight.md), then ten
[additional broadcast sightings](reception-rim.csv). Exposure numbers count
decoded frames starting at zero. The two frame periods are 1001/30000 and
1001/60000 seconds. Aligning by file presentation timestamps would include
different initial offsets. One camera also pans.

[OpenCV](https://docs.opencv.org/4.x/d9/d0c/group__calib3d.html) 5.1 registers
the pan with SIFT matches, ratio 0.72, and USAC_MAGSAC homographies to exposure
3117. This assumes an approximately stationary optical centre. Use the
midfield markings visible later at 3418, the far pylons and two stationary
items near the close sideline. Their field sites depend on the other camera.
The two lenses therefore share calibration errors. The [other checks](reception-field.csv)
include objects omitted from calibration. The bottle, shoe and official’s
foot give heights of +1.8, −6.6 and −5.7 cm for the field-line trial. The
largest miss across the near touchline samples is 10.3 cm. The lens including
feet from another clip misses that check by 39.4 cm. Keep both trials.
[Pan matrices](reception-pan.csv) · [Camera and clock choices](../examples/reception-views.json)

For the clock, compare absolute horizontal spread of ankles and knees for D1,
O13 and D14 over sideline exposures 437–461. O9 and the disc do not enter.
For a sideline exposure *n* use broadcast exposure *2n + delay*. The two
pooled [RTMPose models](reception-clocks.csv) select 2240, 2241 and 2242
for the individual players. The [per-model checks](reception-strides.csv)
for Body7, RTMW and ViTPose++ select 2241 for each player. Report 2241 as
the working clock and keep both neighbours. There is no independent shutter
synchronisation signal.

## One launch, then free flight

Use the [same order limits](throw-orders.md) and six starting orders per
camera choice. Optimise the release only. On the sideline, use the complete
paired flight through exposure 435. Include the four broadcast exposures
through 3111. Withhold the last three sideline and six broadcast sightings.
The two-camera fit minimises errors at the sightlines and the available
disc and shadow estimates. The five triangulated disc sites have **no direct
weight** in that fit. They are another calculation from the same data.

| Launch and model | Sideline maximum on fit | Later sideline | Later broadcast | Worst paired 3D gap |
|---|---:|---:|---:|---:|
| All sideline observations, game | 8.0 cm | — | 14.9 cm | 43.9 cm |
| Same launch in TDisc | 1.05 m | — | 1.04 m | 1.05 m |
| All sideline observations, TDisc refit | 10.3 cm | — | 19.1 cm | 26.8 cm |
| Both views through 435, game | 8.9 cm | 9.4 cm | 8.5 cm | 35.6 cm |
| Both views through 435, brighter rim, game refit | 9.3 cm | 7.3 cm | 8.9 cm | 14.0 cm |

These are 120 Hz game results with the field-line calibration. The first
three rows reserve all ten broadcast sightings. TDisc uses its UltraStar
model. [Single view trials](reception-check.csv) · [Game orders](reception-disc120-orders.json)
· [TDisc orders](reception-TDisc-orders.json) · [Both views](reception-paired.json)
· [120 Hz](reception-paired-120.csv) · [240 Hz](reception-paired-240.csv)

The fourth row supplies the main team trial. Its right backhand leaves
1.31 m high at 13.49 m/s. The axial rate is −62 rad/s at the spin limit.
The estimate is conditional on the release site, flight model and zero wind.
The two directions intersect at only about 11°. At 240 Hz the worst paired
gap is 35.6 cm. Raising the brightness cutoff from 142 to 165 while leaving
that launch unchanged gives 14.9 cm, with a 10.3 cm held broadcast miss.
Refitting gives the fifth row. Moving the clock by one broadcast exposure
in either direction changes the fourth row’s 3D result to 63.9 or 26.2 cm.
The centre of the brightest part of the rim need not coincide with the
centre of the disc. The data do not decide which of those depths is true.

## Where is the receiver?

Use [the two sets of crops](../examples/reception-views.json) at three offsets.
The [Body7 and football estimates](reception-poses.csv), [RTMW](reception-rtmw.csv)
and [ViTPose++](reception-vitpose.csv) are independent of the simulator.
They share images and boxes. Camera sightline errors are distances to rays,
so the wrist could still be displaced along the ray. All manual locations
are approximate.

| Model, centred crop | Largest left wrist miss | Largest right wrist miss | Hip line at 438 | Hip line at 441 |
|---|---:|---:|---:|---:|
| Football | 87.6 cm | 14.0 cm | 14.0 cm | 3.0 cm |
| Body7 | 21.5 cm | 9.6 cm | 3.0 cm | 2.1 cm |
| RTMW | 43.1 cm | 8.7 cm | 3.6 cm | 8.5 cm |
| ViTPose++ | 9.7 cm | 5.8 cm | 19.8 cm | 5.7 cm |

[Wrist checks](reception-wrists.csv) compare seven near-catch marks in the high
camera and six in the sideline view. The hip columns use field lines, 3418 and
delay 2241. Fit a straight horizontal line through 11 airborne hip estimates
from 436 to 448, excluding 438 and 441. Test that line against the two omitted
estimates. A hip midpoint moves relative to the body’s centre of mass.
Neither the fitted line nor the photo landmarks measure the latter.

The [Body7 line](reception-cut.csv) misses by at most 5.3 and 9.0 cm across
54 combinations of clocks, crops and lenses. In the centred example the
[recorded roster positions](sprints.md) differ from the hip estimates by
1.72 and 1.68 m. Keep the roster separate. Use the median of three Body7
crops for the approach. The implied horizontal speed is 4.64 m/s.
ViTPose++ locates the wrists more consistently but puts an ankle below
ground during the jump. See the [triangulated landmarks](reception-landmarks.csv).

The runner receives [direction and pace requests](reception-routes.json),
then a jump request at 1.10 s. The [unopposed jump](reception-jump.csv)
lasts 0.800 s at both rates. The film brackets 0.434–0.601 s. At 240 Hz
the horizontal takeoff speed is 4.14 m/s, with 0.498 m/s vector error.
At 120 Hz it is 4.12 m/s with 0.523 m/s error. The airborne position miss
reaches 19.6 and 18.6 cm respectively. This test continues without the disc
to reveal the landing. It cannot establish the result of the pass.

At the last separate sighting (438 and 3117), the 240 Hz [team trial](reception-arrival.csv)
misses O9’s estimated horizontal hip position by 7.2 cm. The [wrist distances](reception-hands.csv)
for the two-handed rim trial are 24.6 and 10.0 cm to the high-camera
rays, 21.9 and 12.0 cm to the sideline rays. The left wrist misses the
high-camera sightline by 76.2 cm at 3110. The hip fit alone cannot
validate the reach. [Clock, reconstruction and motion checks](wrist-window.md)
separate these uncertainties.

## How close is contact?

The ordinary clearance check stops D3 and O5 at the opening. The moving
surface comparison uses a separate replay of all 105 pairs each tick.
It tests the trajectory even when runner circles overlap. The positions
come from one external coach. O11 gets a facing cue at 1.05 s. O6 and D4
start with 208 and 214 preparation steps. The check preserves one disc
flight per camera fit. These choices measure physics under scripted
directions. They establish no tactical advantage or playable clearance.

| Camera fit | Rate | Last clear time | Gap to rim | First overlap | Shift to grip | Change of normal |
|---|---:|---:|---:|---:|---:|---:|
| Lines | 120 Hz | 1.41667 s | 1.64 cm | 1.42500 s | 18.7 cm | 66.9° |
| Lines | 240 Hz | 1.41667 s | 1.64 cm | 1.42083 s | 19.7 cm | 67.0° |
| With feet | 120 Hz | 1.41667 s | 1.51 cm | 1.42500 s | 18.8 cm | 67.1° |
| With feet | 240 Hz | 1.41667 s | 1.51 cm | 1.42083 s | 19.7 cm | 67.2° |

The [line fit](pincer-rim-intersection.csv) and [second fit](pincer-feet-rim-intersection.csv)
both end with overlapping index fingers on the disc. At 120 Hz both
hands first warn in the same 0.13 ms subdivision. At 240 Hz the
[line checks](sweep-pincer-2-4-240-rim-closure.csv) agree on segment
61 of 64, numbering from zero. In the [second fit](sweep-pincer-feet-2-4-240-rim-closure.csv),
Tight Inclusion warns for the left hand one subdivision earlier than
the endpoint and Additive checks. Withhold the order of contact. The
earlier [control](broadcast-rim-intersection.csv) only overlaps the right
hand at 1.40833 s and has already failed hand separation.

At 240 Hz the field-line pass arrives at 7.51 m/s with −57.0 rad/s axial
spin. Switching to a held pose would zero both rates and move the disc.
The comparison stops before any possession change. A secure catch
requires evidence of impact, control and continued movement.

The [shared score](sweep-pincer-2-4-240-rim-play.csv) retains the original
O9 position and disc reference. The other [13 players](sweep-pincer-2-4-240-rim-players.csv)
stay within 9.9 cm of the chosen tracks through the last clear sample.
O9 is already outside 10 cm on entry. The maximum miss reaches 1.73 m
and the worst mean velocity error over 0.1 s reaches 3.77 m/s. On the
shared interval with depth evidence the peaks are 1.55 m for O9 and
31.2 cm for the disc. The signed lead differs by 71.1 cm. The [other
calibration](sweep-pincer-feet-2-4-240-rim-play.csv) reduces the full
runner peak to 1.35 m and the shared disc miss to 8.2 cm. The last
paired shadow is at 1.268 s. Neither fit covers the entire possession.

## Reproduce the comparison

The local review uses Node 24.19, Three 0.186.1, Python 3.12, NumPy 2.5.5,
SciPy 1.18.1 and the combined disc checkout `1a1ab8d`. The [integration branch](gather.md) at `1bc984f` contains the same engine code and the Windows import test.
The IPC environment uses IPC Toolkit 1.6.2.
[Additive CCD](https://github.com/ipc-sim/ipc-toolkit/blob/v1.6.2/src/ipc/ccd/additive_ccd.cpp)
and [Tight Inclusion](https://continuous-collision-detection.github.io/tight_inclusion/)
are conservative collision queries on the submitted motion. Neither measures
an athlete’s actual grip.

To repeat image extraction, keep the two original recordings in
`data/reference/video`. The [UFA highlight](https://www.youtube.com/watch?v=Sp59VpBLi4w&t=52s)
is the 60000/1001 cut named in the [camera notes](../examples/reception-views.json).
The other file is `uf3.mp4`. The input readers check the file hashes.
Recordings, model weights and private replay images stay outside the repository.
Use FFmpeg and the main Python environment for `reception_camera.py`. That
command writes the registered observations and a lossless local clip.
The committed tables allow the remaining comparisons without the video.

The pose runs use separate environments. Run `reception_views.py` from the
project root with the same Body7 and football observers as `release_views.py`
and `upstream/soccer-broadcast-pose/src` on the Python path. Run
`reception_keypoints.py rtmw <weights-directory>` with rtmlib 0.0.16 and
the [RTMW-x export](https://download.openmmlab.com/mmpose/v1/projects/rtmw/onnx_sdk/rtmw-dw-x-l_simcc-cocktail14_270e-384x288_20231122.zip).
For `reception_keypoints.py vitpose <weights-directory>` the tested snapshot
is [ViTPose++ Huge](https://huggingface.co/usyd-community/vitpose-plus-huge/tree/9f36d7aec1800d23e97f10c2e74393aee92aa53f)
with COCO expert 0, Transformers 5.3.0 and Torch 2.11.0+cu128.
[Exact model hashes](../reception_keypoints.py) guard against a weight swap.
The authors’ [ViTPose++](https://arxiv.org/pdf/2212.04246) and
[RTMW](https://arxiv.org/pdf/2407.08634) benchmarks cover pose estimation.
The wrist and jump measurements above come from this play.

Use the saved pose and sighting tables, or refresh all of them first. The
order fits use the existing [flight setup](throw-orders.md). From PowerShell
in the repository root, run these in order.

```powershell
$main = ".venv/Scripts/python.exe"
$ipc = ".venvs/ipc/Scripts/python.exe"
& $main reception_clock.py
& $main reception_flight.py
& $main reception_body.py
& $main reception_orders.py disc120
& $main reception_orders.py TDisc
& $main reception_check.py
& $main reception_pair.py
& $main reception_cut.py
node play/reception-play.js
& $ipc rim_interval.py
foreach ($group in "broadcast","broadcast-feet") {
  foreach ($hz in 120,240) {
    & $ipc sweep_pass.py --group $group --hz $hz
    & $ipc sweep_pass.py --group $group --hz $hz --variant rim
  }
  node play/review-reception.js $group rim
}
node play/review-reception.js broadcast surface
node play/check-turf.js
foreach ($group in "pincer","pincer-feet") {
  foreach ($hz in 120,240) {
    & $ipc sweep_pass.py --group $group --hz $hz --variant surface
    & $ipc sweep_pass.py --group $group --hz $hz --variant rim
  }
  node play/check-turf.js $group
}
& $main reception_review.py
& $main wrist_window.py
& $ipc -m unittest test_sweeps
& $main -m pytest -q test_reception.py test_field_view.py test_wrist_window.py
node --test play/reception.test.js play/sweeps.test.js
npm.cmd run build
```

Use `& $main field_view.py --local` with the source footage for the private
side-by-side review. The standard build includes only the simulated imagery
and numerical observations. The two camera modes are available for O12 to O9.
