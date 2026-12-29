# A disc and its shadow over the UFA field

**The early shadow helps locate the flight. The reception is unresolved.**
[Inspect D9's view](../Play.html#read) or compare the [64 fitted throws](clip5-fits.csv).
Using the disc and its shadow brings the forehand's late position RMS
from 4.39 m to 0.42 m against the reconstructed observations. It still
misses O10's recorded position by 3.28 m in the horizontal plane at the
possession tag. No release, catch, player error or tactic follows from
the inferred flight alone.

## What the recording can establish

Can a short part of O6's pass predict the rest of its visible flight
and put the disc at the contested reception? Check both signs of spin,
camera calibration, sampling rate and the choice of early observations.
A ground strike, missed site, unresolved sighting, sensitive result or
inconsistent signal from the shadow blocks a claim about possession.

[UFATrack](https://github.com/open-starlab/UFATrack#disc-position-definition)
interpolates the disc between possession events. Instead, locate it and
its shadow in the [original Q2 right camera, video 4](https://drive.google.com/file/d/10B1JIlg9EV_ThdbAhfw4s9tQOIQeK-_m/view)
at 1920 × 1080, 30000/1001 Hz. [Horino et al.](https://openaccess.thecvf.com/content/CVPR2026W/CVsports/papers/Horino_Non-Intrusive_Monocular_3D_Ball_Tracking_via_Infrared_Shadow_Geometry_for_CVPRW_2026_paper.pdf#page=1)
demonstrate a related approach in table tennis with an infrared
illuminator. Their calibration, detection and accuracy do not transfer
to daylight on a field.

1. Use the [camera fit](camera-flight.md) from four landmarks and ten
   feet at frame 264. OpenCV projects positions along the field, across
   it towards the camera, and down. The simulator takes length, height
   and width instead. The axis order matters for spin.
2. Mark [heads and the tips of their shadows](../examples/clip5-sun.json)
   in frames 240 and 264. Fit 13 free player head positions and one
   shared sunlight direction by projecting the heads and the ends of
   their ground shadows with OpenCV. SciPy least squares uses soft L1
   loss. The pooled pinhole estimate gives 0.404 m along the field and
   4.376 m across per metre of elevation. No foot marks enter this
   sunlight fit.
3. [Check six other heads](clip5-shadows.csv) at frames 195 and 330.
   With each of two lens fits and either or both calibration frames,
   inferred heights range from 1.54 to 1.76 m. Projecting a point
   directly under each head misses the marked foot location by up to
   11.28 px. The runners lean and the field may slope. These checks
   give no guarantee of centimetre accuracy.
4. In each exposure use OpenCV connected components on the bright
   disc and dark shadow, relative to the median of the preceding nine
   alternate frames. Interpolate the manual search windows only.
   Each needs a unique qualifying component. Of 60 frames from 265
   through 324, six lack a pair (265–267 and 282–284). Retain
   [the raw 54 pairs](../examples/clip5-shadow.csv). Exclude frame
   272 where the shadow merges with a player shadow. The disc becomes
   hard to separate from a white jersey after 324.
5. For each pair, fit one independent position by minimising the
   four pixel residuals. In [all six reconstructions](clip5-arc.csv)
   the disc is 2.73–2.85 m high at frame 318. The same lens, illumination
   and shadow assumptions affect every frame. This spread understates
   the uncertainty in absolute position.

## Predict with only the first 23 sightings

[Fit one airborne state](../arc_fit.py) at frame 268 from the pairs
through 294. Use [the package's throw convention](../play/arc-state.js)
for one 175 g disc in still air. Fit position, heading, power, velocity
elevation, bank and nose. Try starting powers 0.25 and 0.55. Keep the
lower fitting cost for each model. Use the right-handed forehand and
backhand branches as spin hypotheses. The handler seed 0x10c05eed
gives spin request 0.9760. Check 0 and 0.5 as well. No aerodynamic
coefficient or player attribute is fitted. No hand separation or
clearance of the mark has been observed.

Compare 30 unused frames, 295–324. The first four columns of errors
refer to these frames. The tag columns extrapolate beyond them to
track frame 37, assuming camera 264 coincides with track frame 14.
The site error is distance from the projected disc centre to the
recorded O10 in the field plane. The table uses the pinhole lens,
both sunlight frames and the seeded spin.

| Spin and fitted data | 3D RMS (m) | p95 (m) | Disc RMS (px) | Shadow RMS (px) | Height at tag (m) | Site error (m) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Forehand, disc only | 4.394 | 6.369 | 15.36 | 92.65 | 1.70 | 10.93 |
| Forehand, disc and shadow | 0.423 | 0.768 | 15.70 | 39.11 | 1.74 | 3.28 |
| Backhand, disc only | 3.430 | 3.550 | 11.97 | 79.44 | 1.60 | 5.68 |
| Backhand, disc and shadow | 0.814 | 1.526 | 19.53 | 84.71 | 0.73 | 1.24 |

All 64 fits converge away from the search bounds and stay airborne
through the tag. Across the 18 paired fits per sign, forehand late
RMS spans 0.393–0.616 m and backhand 0.775–0.993 m. Substituting
the preset nose on the backhand gives 0.397–0.416 m but leaves
1.99–2.67 m to the site. The field fits minimise distances to the
reconstructed points. They also miss the reception. The disc image
alone favours some of the largest 3D misses. No late score selects
a new release or resolves the sign.

The 120 Hz integration advances independently of scoring. Use
`cloneDiscState` to inspect a fractional tick at a camera time. For
the regression in [test_shadow_pass.py](../test_shadow_pass.py) a
scoring-dependent clock let additional samples change the final
position by up to 0.22 μm. Require identical final state with or
without those samples. At 240 Hz the maximum position change across
all fitted paths is less than 0.60 mm.

## D9's reaction

Start the 14 athletes on track frame 25, after the last fitting
frame. [Four starts](../examples/clip5-airborne.json) contain only
disc position, velocity, orientation and body angular velocity.
The viewer scores the 28 remaining estimates from frame 297 after
the play. The last available pair precedes the tag by about 0.30 s.
The [three-position opening](player-history.md) fits each runner's
positions at frames 23–25, without exported velocities. The initial
request comes from the slope at frame 25. Each motor prepares for
1.5 seconds at 120 Hz in isolation. Runners 8, 9, 11 and 14 require
3 seconds. Advance the same upstream animator throughout that approach
to take the first view at the end of a stride. All 14 achieve their
requests within 10⁻⁸ m/s. The mean difference from the retrospective
velocity column is 0.572 m/s. The gaze, shoulders and feet are synthetic.

**Rejected comparisons.** The [earlier runs](https://github.com/corrin/ultimate-frisbee-simulator/blob/2d81f903/reports/shadow-pass.md)
use velocities consistent with positions through frame 27. Do not
interpret them as predictions from frame 25. Take just D9 with rig
seed 349, the paired forehand, a left check and the position start.
At 0.55 s, the last three apparent disc widths at 120 Hz are 138,
141 and 148 mrad. At 240 Hz they are 138, 141 and 146. Testing
for resolved growth from either of the two prior sightings gives
first reaches at 0.55 and 0.65 s. The [48 short-memory controls](short-read.csv)
use the [two-interval policy](https://github.com/corrin/ultimate-frisbee-simulator/blob/2d81f903/play/read-player.js)
with these same position starts. Using any single resolved rise
since first sight gives 0.50 s at both rates but the paths separate
by up to 0.139 m, beyond the 0.1 m comparison limit.

At 1280 × 720 and 90° vertical field of view, the focal length is
360 px. Each end in each of two images can be off by half a pixel
on both axes. Allow 4 × 1000 × √0.5 / 360 mrad plus one for rounding.
Require two consecutive sightings at least 9 mrad wider than the
narrowest one in an uninterrupted look. A resolved decrease from peak
width or losing sight ends the cue. A resolved decrease while waiting
for confirmation restarts the comparison. Pursue at a width of 32
mrad or more and try reaching at 100. These are [decision hypotheses](../play/read-player.js)
developed on this case. The motor uses the earlier eye pose and pixel
to aim. Continuing an approach carries the current run forward.
No decision knows the fit, identities, team, score, actual range or
future motion. A request to reach cannot establish control.

### Paired results

All [48 runs](paired-read.csv) reach 1.20 s without a contact flag,
ground strike or possible touch. Each run has 322 decisions with
a two-sample delay. The audio channels are empty. At 120 Hz the
averages cover 12 non-opening tracking frames. Gap error is mean
absolute separation error between D9 and O10. The recorded final
gap is 0.708 m.

| Flight and response | D9 / O10 views | D9 / O10 pursuits | Mean player error (m) | Final gap (m) | Gap error (m) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Forehand with shadow, coast | 15 / 0 | 0 / 0 | 1.163 | 2.066 | 0.509 |
| Forehand with shadow, check left | 21 / 0 | 10 / 0 | 1.143 | 2.323 | 0.502 |
| Forehand from disc only, check left | 22 / 0 | 0 / 0 | 1.163 | 2.066 | 0.509 |
| Backhand with shadow, check left | 17 / 6 | 9 / 0 | 1.113 | 2.296 | 0.447 |
| Backhand from disc only, check left | 21 / 0 | 12 / 0 | 1.206 | 4.591 | 1.182 |

D9 first requests a reach at 0.55 s in both paired forehand runs
with a left check. The two isolated paths stay within 0.013 m.
With the team at 120 Hz D9 finishes 3.27 m from the recorded
position and O10 2.49 m away. The final gap is worse than coasting.
On the paired backhand the first pursuit differs by 0.05 s between
rates and the final gap by 0.603 m. On the disc-only backhand the
differences grow to 0.15 s and 0.662 m. The short-memory rule also
fails to reproduce a consistent paired backhand response, although
the disc-only backhand is less sensitive with that rule. The
[regression](../play/read-pass.test.js) covers the forehand. No
response qualifies for a tactical ranking or an inferred reception.

## Reproduce

Use Python 3.12.14, NumPy 2.5.5, SciPy 1.18.1, OpenCV 5.1.0.95,
Node 24.19.0, Three.js 0.186.1, three-mesh-bvh 0.10.1 and the
[disc checkout](../play/README.md#run-or-rebuild) at 5a18530.
The optional original video argument verifies the digest and raw
pairs. Without it the first command uses the included pixel marks.

```sh
python shadow_pass.py path/to/right-camera-4.mp4
python arc_fit.py
python -m pytest -q test_shadow_pass.py
node --test play/disc-eyes.test.js play/read-pass.test.js
node play/check-read.js
npm run build
```
