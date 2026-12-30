# Reading a pass in traffic

**Historical run at [78d3379](https://github.com/corrin/ultimate-frisbee-simulator/tree/78d33793).**
The [disc and shadow test](shadow-pass.md) supersedes these responses.
In the [posed contact check](body-clearance.md), D8 and O14 intersect
before the first decision at this opening. Discard the full-team outcomes below.
Opening pose and single-pixel sensitivity invalidate decisions based
on these paths. To reproduce this report, use that revision for code,
flight fits and commands.

**Observed play, conditional response.**
O10 can acquire the disc after a left shoulder check. Moving towards it
reduces O10's final position error but increases the spacing error with D9.
Neither path recovers the recorded reception. No tactical ranking follows.

## What decides the play

Can a player running away from the disc spot it, change course and still
arrive near the recorded catch? Start all 14 once. Compare keeping the
initial course, tracking a visible disc and asking to look over a shoulder
after losing sight. Repeat the left check with only D9 looking right, then
the forward view with only O10 checking left. Reject a claim of improvement
if the spacing worsens, a possible touch is ignored, an unseen change
affects a decision before delivery, or the result depends on physics rate
or flight fit. No visual identification of a disc establishes control.

[UFATrack](https://github.com/open-starlab/UFATrack#disc-position-definition)
interpolates the disc between possession tags. Use the positions and
velocity estimates of all 14 players at Q2 clip 5, frame 25. Give each
runner a [motor-generated approach](slices.md). Start with empty private
memories. The motor continues the initial course and pace until a decision
requests a turn. Gaze initially follows the upstream running animation.
The runners receive no timing instructions, identities or destinations.

Start the disc in flight. Reuse the two [early camera fits](camera-flight.md)
with the fixed lens, swing and frame 264. These are synthetic hypotheses.
The initial release fits estimate heading, power, elevation and bank from
seven disc samples through camera frame 294. The spin request comes from
the upstream seeded handler. The opening is 132 steps after the assumed
release at track 14, 99 ms after the last fitted pixel. Discard the
release request, clock and player tags. Keep position, velocity,
orientation and angular velocity. The [grip fault](handoff.md) and
possible earlier D5 touch block interpretation as a legal throw.
Changing the reception site and late scores in the camera report does
not change the openings. Tracking preprocessing and sparse inferred
movements before this slice remain possible sources of bias.

## Inputs to one decision

[Three.js](https://threejs.org/docs/pages/SkinnedMesh.html) supplies the
perspective projection and animated poses. Use a 1280 × 720 view centred
between the eyes with 90° vertical field of view. Include the viewer's
own body. Sample every 50 ms and deliver two samples later. These are
assumptions. The [disc sight test](../play/disc-eyes.js) needs a clear
pixel at the centre and at 95% of each radius along a visible diameter.
Check that each pixel ray hits the plate before a player surface. Compute
the apparent angle between the two rim rays, rounded to milliradians.
The off-axis test measures the error from estimating range near a sideline.

Use [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh)
StaticGeometryGenerator and refit the index on posed surfaces. Compare
against direct Three.js ray hits through both wrists at three phases of
a raised-arm reach. Require agreement within 0.01 mm. A hand can hide
the disc without touching it. Sweep its enclosing radius from the previous
disc centre to the current one against the current player poses. Stop on
possible contact or ground. This conservative shape can flag a near miss.
The moving body is sampled, so brief contacts can also escape detection.
The motor resolves player collisions and logs contact and support warnings.

The [player](../play/read-player.js) receives just a disc cue or its
absence, an empty list of audible calls and private memory. No input
describes another player. Visible cues contain two integer pixel
coordinates and the apparent angle. Ask to follow the disc on a sighting,
pursue after consecutive views with increasing width at least 32 mrad
on the later view, and reach at 100 mrad under the same condition.
These are example decisions, without measured human thresholds. To
execute a request, use the camera at exposure to estimate the disc's
location. No correction for later flight or the target player's route
enters the motion. The head, eyes, arms and running motor execute the
request with their own limits. The eye view in Play uses the captured
pose, and includes a ring on identified discs for inspection only.

## Comparison with the recording

[All 24 runs](read-pass.csv) finish at frame 37. The 322 decisions per
run comprise 23 deliveries to each of 14 players. Measure Euclidean
horizontal position errors in metres on the 12 later 10 Hz samples,
and mean absolute error in D9–O10 separation on that clock.
Mean opening velocity error is 0.016 m/s. No control attempt, ground
hit, potential mesh touch, logged contact or support shift occurs.

| Forehand, 120 Hz | Team mean | Team p95 | O10 final | D9 final | Mean gap error | Final gap |
|---|---:|---:|---:|---:|---:|---:|
| Hold course | 1.074 | 3.480 | 3.532 | 5.062 | 0.629 | 2.201 |
| Watch ahead | 0.933 | 2.918 | 3.532 | 5.062 | 0.629 | 2.201 |
| Check left | 0.910 | 2.655 | 2.489 | 5.062 | 0.856 | 3.785 |

The recorded final gap is 0.708 m. Checking left gives O10 a first cue
at 0.40 s, 13 sightings and four pursuit requests. O10 makes the same
run with all other players looking ahead. D9 sees the pass nine times
but never requests pursuit. At 240 Hz O10 has 14 sightings and three
requests. The corresponding team mean is 0.976 m and gap error 0.804 m.
The backhand fit produces no pursuit and flies beyond the sideline.
Single-pixel decisions and initial gaze remain consequential.

The forehand ends 7.35 m horizontally from the simulated O10 after the
left check. Even substituting the recorded site leaves 5.77 m. The
predicted disc is just 0.34 m high. A player error alone cannot explain
the missed overhead reception. Retain this failure for any proposed
change to flight, player movement or vision.

## Reproduce

Use the [local simulator dependencies](../play/README.md#run-or-rebuild),
Node 24.19.0, Three.js 0.186.1, three-mesh-bvh 0.10.1 and disc fork
5a18530. Use handler seed 0x10c05eed and rig seeds 341–354.

```sh
node --test play/disc-eyes.test.js play/read-pass.test.js
node play/check-read.js
npm run build
```
