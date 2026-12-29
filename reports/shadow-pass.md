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
Each motor prepares for 1.5 s at 120 Hz in isolation. Run the same
upstream animator over that preparation to take the opening view
at the end of the stride. The gaze, shoulders and feet are synthetic.

**Rejected comparison.** Take just D9 with rig seed 349, the paired
forehand, a left check and the [frame 25 start](../data/2_5.csv).
An unprepared head and a test for any increase in width yielded
135 → 135 versus 135 → 137 mrad on the first two deliveries.
At 0.15 s only the 240 Hz player pursued. With all 14, mean D9–O10
gap error was 0.677 m versus 2.072 m. Even after preparing the head,
a 141 → 143 versus 141 → 140 difference triggered the same failure
in isolation. Discard the dependent comparisons.

At 1280 × 720 and 90° vertical field of view, focal length is 360 px.
Two ends in each of two images can each be off by half a pixel
on both axes. Allow 4 × 1000 × √0.5 / 360 mrad plus one for rounding
the two spans. [The player](../play/read-player.js) requires at least
9 mrad growth over one or two consecutive intervals with uninterrupted
sight. The width cutoffs are 32 mrad to pursue and 100 to try reaching.
These are decision hypotheses. The motor uses the earlier eye pose and
pixel to aim. A continue decision carries the present run forward
without steering back to an expired sighting. No decision knows
the camera fit, player names, team, score, true distance or later motion.
A reach request does not establish contact.

### Paired results

All [48 runs](paired-read.csv) reach 1.20 s without a contact flag,
ground strike or possible touch. Each run has 322 independent
decisions with a two-sample delay. The audio channels are empty.
At 120 Hz the averages cover 12 non-opening tracking frames. Gap
error is mean absolute separation error between D9 and O10. The
recorded final gap is 0.708 m.

| Flight and response | D9 / O10 views | D9 / O10 pursuits | Mean player error (m) | Final gap (m) | Gap error (m) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Forehand with shadow, coast | 12 / 0 | 0 / 0 | 1.074 | 2.201 | 0.629 |
| Forehand with shadow, check left | 21 / 0 | 5 / 0 | 1.060 | 2.139 | 0.601 |
| Forehand from disc only, check left | 21 / 0 | 0 / 0 | 1.074 | 2.201 | 0.629 |
| Backhand with shadow, check left | 23 / 5 | 0 / 0 | 1.074 | 2.201 | 0.629 |
| Backhand from disc only, check left | 21 / 0 | 5 / 0 | 1.084 | 3.191 | 0.781 |

D9 first tries to reach at 0.75 s in both paired forehand runs with
a left check. D9 finishes 4.00 m from the recorded position and O10
3.53 m away at 120 Hz. The player path errors exceed the differences
between those runs. Both spin signs with shadows retain their pursuit
counts at 240 Hz. The mean absolute gap error changes by at most
0.002 m. Single sightings remain sensitive to pose and sampling,
with up to 30 different counts across all players. For the disc-only
backhand, D9's first pursuit shifts by 0.10 s and the final gap by
as much as 0.421 m. Exclude those responses from any ranking. This
comparison does not resolve gaze, reach, running mechanics or who
could control the disc.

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
