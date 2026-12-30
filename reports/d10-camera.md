# Did D10 reverse direction?

**The reversal in clip 4 is doubtful.** In [Choose a slice](../Play.html#motion),
choose **Inspect D10 at 6.1 s**. The blue diamond follows a white cap
and its shadow. Compare **Positions through start** with **D10 ·
cap and positions**, keeping the same free run. At frame 61 the source says
(3.69, −2.91) m/s. The [adjacent positions](stride-clock.md) imply
(4.00, −8.80), the largest discrepancy among 79,632 interior player
samples. Five cap positions through frame 61 give (2.90, +4.20).
Positive y is towards this camera.

The opening location matters as much as direction. Under the cap at
frame 61 is (61.92, 14.44) m. The track places D10 at (61.62, 12.40).
One second into a free run, the source start is 8.50 m from the
reconstructed head site. The camera start is 1.57 m away. At that
distance the evidence cannot distinguish a tag, body contact or a
defensive mistake. Withhold rankings and training targets that rely on
the reversal, close approach to O9 or precise initial pose.

## Compare later frames of the run

A free run prepares each player independently through 1.5 seconds of
native movement. The position starts allow a second attempt from rest
over 3 seconds for a missed velocity. The motor
updates its intent at 20 Hz and resolves encounters at 120 Hz.
No disc, tags, subsequent decisions or later targets enter the run.
The first six controls use [exported velocities](player-history.md)
for some or all runners. These vectors typically contain two later
positions. Only the final three entries avoid that input. In the
[cap and positions test](../play/d10.test.js) replacing all exported
velocities and withholding later camera pairs leaves every simulated
path unchanged.

The table averages over starts at frames 58–65 and 73. Each start has
five consecutive visible pairs including its own frame, plus at least
one later pair. Use up to 0.5 s or 1.0 s of later pairs. First average
within a start, then weight the nine starts equally. These are overlapping
windows on **one runner**. There are 29 early and 56 total comparisons,
including repeated observations. Frame 74 can start a replay but has
no later pair for scoring.

| Input | Gap through 0.5 s (m) | Displacement error through 0.5 s (m) | Gap through 1 s (m) | Displacement error through 1 s (m) |
|---|---:|---:|---:|---:|
| Track | 2.333 | 0.856 | 3.125 | 1.700 |
| Fit five vectors | 2.392 | 1.052 | 3.106 | 1.889 |
| Fit seven vectors | 2.487 | 1.143 | 3.411 | 2.184 |
| Camera velocity only | 1.938 | 0.325 | 2.192 | 0.656 |
| Camera location only | 0.857 | 0.857 | 1.698 | 1.698 |
| Camera location and velocity | 0.326 | 0.326 | 0.657 | 0.657 |
| Last interval | 2.402 | 1.172 | 3.326 | 2.318 |
| Three positions | 2.472 | 1.429 | 3.420 | 2.933 |
| Cap and positions | 0.326 | 0.326 | 0.657 | 0.657 |

Gap compares horizontal positions. Displacement error removes each
opening offset. Track fits change all runners. The cap and positions
choice replaces only D10 in the three-position start. Starting at
frame 63 with three positions misses D10’s request by 3.935 m/s and
flags O9 and D10 at 0.700 s. The cap start removes this flag. The fit is an
ordinary line against time over the last 0.4 s. The motor may fail to
reach its slope. At frame 65 both fits to exported velocities miss their
requests by over 6 m/s and flag O9 and D10 at 0.533 s and 0.500 s.
Keep these [flagged outcomes](d10-starts.csv) for diagnostics only.
No primary camera start flags contact or a support shift.

## Where the evidence comes from

- The [right camera](https://drive.google.com/file/d/10B1JIlg9EV_ThdbAhfw4s9tQOIQeK-_m/view)
  covers clips 4 and 5. Use [four static field marks](../examples/clip5-camera.json)
  visible at frame zero and estimate sunlight from eight earlier head
  and shadow pairs. No tracked athlete positions enter the primary lens
  or sunlight fit. The [field projection](shadow-pass.md) assumes a
  centred lens with square pixels, a planar field and a common sun.
- Compare other players' feet with projected tracks. The closest horizontal
  alignment among seven integer offsets puts video frame n at track frame
  4 + n/3. RMS is 7.36 px on 19 earlier marks and 4.41 px on 27 later marks
  absent from that check. The nearest rival gives 8.43 and 9.88 px.
  The vertical RMS of 8.25 and 6.42 px makes depth especially uncertain.
  Three camera frames take 0.1001 s. Replay uses UFATrack's 0.1 s.
- For each [crop](../examples/clip4-d10.json), select the largest
  connected patch above a grey value of 110 within 31 × 15 pixels.
  Keep its [centroid](../examples/clip4-cap.csv) and a manually
  identified shadow tip. Exclude track frames 66–68 where another
  runner obscures the shadow. No interpolation crosses that gap.
  [Each head site](../examples/clip4-sites.json) is a separate OpenCV
  projection fit. At the four visible plant checks with a pair, the
  mean vertical difference from the marked foot is 9.44 px for the
  track and 3.93 px for the ground below the cap. These are coarse signs
  of support, with two checks on each of two steps. A runner can lean
  and move their head relative to their feet.
- [Try the opening sunlight alone, two later calibrations, individual
  systematic pixel offsets](d10-sensitivity.csv) and ±1 track sample
  of clock error. Among 14 settings, including the primary, the early
  gap spans 0.32–0.33 m with the camera start and 2.02–2.69 m with
  the source. Later calibrations are retrospective checks only. A
  common bias can cancel in displacement. [Varying individual marks](d10-pixels.csv)
  over the 16 corners of a ±1 px cap and ±2 px tip box gives possible
  frame 61 slopes of +0.38 to +8.03 m/s across the field. At ±2 px on
  both the range includes −0.45 m/s. These sensitivity trials have
  no probability interpretation. The camera option stays local to this run.

## Pose alternatives

Could an existing body estimator locate the hips and support foot
directly? The [soccer broadcast study](https://github.com/WagnerVic/soccer-broadcast-pose#model-zoo)
reports 41.8% PCK@0.2 for the baseline and 67.3% for the adapted
checkpoint on its own data. On 21 identical Ultimate crops, each
29 × 49 px, the [body7 model](https://download.openmmlab.com/mmpose/v1/projects/rtmposev1/onnx_sdk/rtmpose-x_simcc-body7_pt-body7_700e-384x288-71d7b7e9_20230629.zip)
puts the hips above the head at camera frames 156 and 174.
[D-FULL](https://github.com/WagnerVic/soccer-broadcast-pose/releases/tag/v1.0)
does so at 180 and 192. Median distance from head keypoint to cap is
4.44 and 10.56 px respectively. A head keypoint need not coincide with
a cap. The [inversions](d10-poses.csv) on an upright runner disqualify
both for automatic initialisation here.

## Reproduce

Use the [stride environment](stride-clock.md#reproduce) with
opencv-python-headless 5.1.0.95. Omit the video argument to use the saved
cap marks. The video and model weights stay outside the repository.

```sh
python d10_camera.py data/reference/video/q4r.mp4
node play/check-d10.js
python -m pytest -q test_d10_camera.py
node --test play/d10.test.js
npm run build
```

The optional pose comparison uses the unmodified soccer pipeline
2d4febdffa5e5492f5b6194297918a2caa25811a under
`upstream/soccer-broadcast-pose`. Run `python d10_pose.py data/reference/video/q4r.mp4`
with its src directory on PYTHONPATH and the two checked weights under
[data/weights](../d10_pose.py). The local WSL run used Python 3.10.22,
NumPy 1.26.4, OpenCV 4.11.0.86, PyTorch 2.1.0+cu121, MMCV 2.1.0,
MMEngine 0.10.7, MMDetection 3.3.0, MMPose 1.3.2, rtmlib 0.0.16
and ONNX Runtime 1.23.2 on CPU for body7. Both calls use the authors'
tight crop and H3WB conversion.
