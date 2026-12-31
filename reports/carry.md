# Can O12 carry into the throw to O9?

**None of 120 approaches gives a supported release.** A change between
running and standing can move the disc about 18 cm in a single step,
even when the player moves less than 0.01 cm. The motor can also pin
a pivot while both feet are in the air. [Watch the subsequent flight](../Play.html#hands)
as a separate test starting with an airborne disc.

## What the recording can establish

Use Q2 clip 2, pass 4. In the [sideline view](pass-clock.md) the incoming
disc overlaps O12's glove and is pulled in between exposures 362 and
367. Test possession from each possible opening. The throw to O9 has
an airborne reconstruction beginning at exposure 397. There is no
measured instant of first control or last contact. These are tests of
an assumed grip.

[The UFA rules for a catch in motion](https://watchufa.com/sites/default/files/UFA%20Rule%20Book%202025%20v13.0.pdf#page=20)
require prompt deceleration. The [exception to establishing a pivot](https://watchufa.com/sites/default/files/UFA%20Rule%20Book%202025%20v13.0.pdf#page=24)
depends on the direction, acceleration and third step after control.
The [shoe readings](../examples/handler-steps.json) place a possible
right step at 365–367 and a left step at 392–399 with two steps between.
Whether to count the first depends on control. The throw experiment
requires a pivot. It cannot decide a travel in the game.

Across three [field calibrations](carry-soles.csv) the fourth shoe site
is 4.42–4.57 m from the first. Shifting the two image readings by one
source sample per axis spans 3.97–5.04 m. These are possible shoe
positions on the turf. A shadow or apparent pause cannot establish
ground reaction force, precise contact time or anatomical side.

The [hip check](carry-hips.csv) uses two RTMPose models, three crops
each and two field registrations. At each of 31 exposures from 367
through 397 even the closest hip sightline misses the published path
laterally by more than 10 cm. Minimum misses over the interval are
14.6 cm with field lines and 10.5 cm with the foot calibration. This
test permits any height along the vertical line over the track.
The discrepancy can come from tracking, the camera model, the pose
estimate or the definition of the tracked point. The two models share
training methods. Their agreement cannot establish the true path.

## The approach, step by step

The [offline coach](../carry_orders.py) chooses the opening approach
and current directions. The runner warms up through the upstream motor.
No player receives the future path or a measured velocity override.
The [trial table](carry.csv) covers six starts at 120 and 240 Hz.
The nearest simulated tick to each exposure is within 1.17 ms. Compare
the 10 Hz observations, both grids of knots with linear interpolation
and every sliding 100 ms displacement divided by 0.1 s. Retain
post-failure distances for diagnosis only.

| Request | Repetitions | Outcome |
|---|---:|---|
| Run without the disc | 12 | Within 1.82 cm and 0.221 m/s of the track |
| Same run while holding, with or without a swing | 24 | Pivot moves in every trial |
| Face the throw during the run | 12 | Pivot moves in every trial |
| Refit the cuts while holding | 12 | Eight cut impulses, four pivot drags. All start over 15 cm out |
| Brake at the start or 0.1 s later | 24 | Disc jumps during the switch to standing |
| Brake after 0.2–0.5 s | 48 | Pivot moves in every trial |

With the same cuts and facing as the free runner and a backhand swing,
O12 enters with a downfield component of 5.55–5.73 m/s. The motor locks
at 0.338–0.358 s. Both animated feet lose support at 0.342–0.358 s,
the pivot drags at 0.367–0.383 s and position error first exceeds
10 cm at 0.454–0.483 s. By the proposed throw the body is 1.98–2.82 m
off the track. [The four-order case](../examples/unsupported-pivot.json)
reproduces the loss of support even without a throw.

The two earliest braking requests keep the motor pivot in place.
They leave the grip 2.70–4.21 m from the fitted launch. The disc is
moving at 1.46–2.97 m/s on the final mounted interval. The proposed
flight begins at about 13.5 m/s. A later plant cannot repair the
jump in the held disc. The exit velocity and spin fields stay empty.

## Does a shorter step help?

Use O12 at exposure 367, request braking at 0.1 s, omit the swing
and keep the facing cue. Reverse the test with [O10 accelerating](../examples/unsupported-step.json)
into the return to O6. Keep each 120 Hz run-in identical and compare
the ticks on either side of the change. This [isolated check](carry-step.csv)
uses higher rates only to investigate the discontinuity.

| Rate | O12 runner | O12 disc | O10 runner | O10 disc |
|---:|---:|---:|---:|---:|
| 120 Hz | 0.234 cm | 21.85 cm | 0.324 cm | 19.34 cm |
| 240 Hz | 0.138 cm | 19.04 cm | 0.148 cm | 19.48 cm |
| 960 Hz | 0.036 cm | 18.38 cm | 0.037 cm | 18.20 cm |
| 3,840 Hz | 0.009 cm | 18.22 cm | 0.009 cm | 18.11 cm |

At 3,840 Hz the pelvis moves 5.51–6.47 cm and the wrist 16.04–16.27 cm.
[Feet](https://github.com/corrin/disc/blob/1bc984f0605408263a7de0c1ba53aad2f327fa76/src/entities/anim/Feet.ts) disengages the pivot
at the running threshold of 0.35 m/s. [Gaits](https://github.com/corrin/disc/blob/1bc984f0605408263a7de0c1ba53aad2f327fa76/src/entities/anim/Gaits.ts)
changes the pelvis motion, and [Animator](https://github.com/corrin/disc/blob/1bc984f0605408263a7de0c1ba53aad2f327fa76/src/entities/Animator.ts)
switches between tucking and extending the carry. [The release check](../play/grip.js)
retains the first switch in either direction for that possession.
It also checks the motor between a step and the next pose update.
No velocity cap or interpolation conceals the transition.
A continuously supported throw still needs a measured hand and disc.

[O6’s pivot](pivot.md), [the mark](release-mark.md) and [the two longer sequences](possession-windows.md)
exercise the same fault. Counts of catches, blocks and scoring based
on those unsupported flights are ineligible for training or ranking.

## Reproduction

Use Node 24.19.0, Three.js 0.186.1, the local disc commit
`1a1ab8d64c84db19d4bf86b8ff1811dc5e9e2529`, default motor seed
0x10c05eed and rig seeds 340 plus player ID. The comparison uses Python
3.12, NumPy 2.5.5 and SciPy 1.18.1. The saved [orders](carry-orders.json),
[approach poses](carry-poses.csv) and [release poses](release-poses.csv)
allow replay without either recording.

For the optional pose extraction use the [separate pose environment](reception.md)
and the broadcast pose code at `2d4febdffa5e5492f5b6194297918a2caa25811a`.
[The loader](../d10_pose.py) verifies both checkpoint hashes. Run
`release_views.py data/reference/video --approach --cpu` with the package
source on the Python path. This reads the local sideline recording.

From the repository root, run the following commands with the main
environment active.

```sh
python carry_orders.py
node play/check-carry.js
python carry_camera.py
node --test play/carry.test.js play/pivot-step.test.js
python -m pytest -q test_carry.py
```
