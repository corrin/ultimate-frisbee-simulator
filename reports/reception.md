# Can O9 get both hands to O12’s throw?

**Both simulated hands touch. Possession stays open.** [Inspect the play](../Play.html#hands).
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
  O12’s upper arm, the closest surface, is [13.9 cm from the rim](sweep-broadcast-2-4-240-rim-pairs.csv).
  The disc centre is 50.6 cm horizontally from O12’s simulated position.
  The rig is running. It has yet to deliver the disc from a planted throw.
* **Ground support.** At 1.225 s in the 240 Hz trial, O9’s right ankle travels
  30.1 cm in 4.17 ms and the left shoe reaches 13.8 cm below the turf.
  All 14 runners have some surface below the turf during this comparison.
  See [the steps](turf-receiver.csv) and [team support](turf.csv).
* **Depth.** A close fit to two cameras can still miss by over 30 cm in 3D.
  No camera configuration here establishes a 10 cm measurement on grass.
* **Control.** The first overlapping pose would put the disc centre 19.5 cm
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
are 2.5 and 5.0 cm to the high-camera rays, 3.1 and 3.1 cm to the sideline
rays. The left wrist was 19.8 cm from its high-camera ray at 3110. A
well-timed final pose alone hides the approach error.

## How close is contact?

The ordinary 64 cm runner check objects at the start. These are separate
moving-surface experiments. They neither relax that rule during play nor
authorise a path through another player. The [isolated approaches](reception-play.csv)
give 80 capsule warnings and 10 misses. None of those 80 warnings has a mesh
intersection at that endpoint. The full roster is replayed for the selected
order. Check all 105 pairings each tick and compare every mesh with the
saved contact review. O11’s right toe passes D7’s left shin by 2.2 cm at
0.300 s in the field-line 240 Hz trial. The turf failures prevent a clearance claim.

The first O9 capsule warning coincides with an IPC Additive CCD warning.
The endpoint tests and Tight Inclusion are clear. Repeat exactly those
linear vertex paths in 16 and 32 pieces. Only if all 48 subintervals are
clear in both algorithms and the independent endpoint checks agree does
this diagnostic inspect the following tick. This is a numerical sensitivity
test. It cannot certify arbitrary motion between sampled poses.

| Lens | Rate | Last separate pose | Rim gap | First overlapping pose | Grip shift | Normal change |
|---|---:|---:|---:|---:|---:|---:|
| Field lines | 120 Hz | 1.39167 s | 0.16 cm | 1.40000 s | 16.5 cm | 66.1° |
| Field lines | 240 Hz | 1.39167 s | 0.17 cm | 1.39583 s | 19.5 cm | 66.4° |
| With feet | 120 Hz | 1.39167 s | 0.13 cm | 1.40000 s | 15.8 cm | 62.9° |
| With feet | 240 Hz | 1.39167 s | 0.12 cm | 1.39583 s | 18.6 cm | 63.0° |

[Interval sensitivity](reception-rim-check.csv) · [Moving pairs](sweep-broadcast-2-4-240-rim-pairs.csv)
· [Field-line overlap](broadcast-rim-intersection.csv) · [Alternative overlap](broadcast-feet-rim-intersection.csv)

At the next tick, Three, IPC, Tight Inclusion and Additive CCD all warn.
Tag the intersecting player triangles by their most influential joints.
Both little fingers appear in all four runs. The labels describe skin
weights, with no force or grip information. In the main trial the disc
arrives at 7.59 m/s with −57.1 rad/s axial spin. Calling the hold operation
on a copy would zero both rates. Discard that copy. Keep the free disc
and stop scoring at the preceding pose.

The [shared score](sweep-broadcast-2-4-240-rim-play.csv) retains the original
O9 position and disc reference so the changed order cannot move its own
target. The runner peak is 1.73 m. On the shared interval with depth evidence
the peaks are 1.55 m for O9 and 31.2 cm for the disc. The signed lead differs
by 71.1 cm. The last paired shadow is at 1.268 s. The new camera estimates
are a separate test. **No complete possession passes.**

## Reproduce the comparison

The local review uses Node 24.19, Three 0.186.1, Python 3.12, NumPy 2.5.5,
SciPy 1.18.1 and the combined disc checkout `1a1ab8d`. The engine changes
for the gather are local. A remote clone needs that fork revision.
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
& $main reception_review.py
node play/check-turf.js
& $ipc -m unittest test_sweeps
& $main -m pytest -q test_reception.py test_field_view.py
node --test play/reception.test.js play/sweeps.test.js
npm.cmd run build
```

Use `& $main field_view.py --local` with the source footage for the private
side-by-side review. The standard build includes only the simulated imagery
and numerical observations. The two camera modes are available for O12 to O9.
