# Does O6 clear D5?

**D5 can be in the way. The detailed body intersection is unreliable.** In
[Choose a slice](../Play.html#motion), select **Inspect O6’s pass**.
The forehand stops for review at 1.442 s. The recording shows a disc
in flight well beyond that point. This failure blocks the opening pass,
the return, possession scores and any tactical comparison based on them.
The reach check uses body positions independently of the animation.
The mesh evidence below follows a disputed step at 0.783 s.

## Smallest failure

Use Q2 clip 5, frames 0–16, all 14 players, the 1.5 s moving preparation
and the sprint orders. O6 has a supported pivot and a right-handed
carry. At 1.4 s request a forehand towards (87, 39) m, the rounded
frame-37 target for this mock decision. Keep the plane of the disc in
the grip. The initial centre is (67.040, 30.530) m and 1.292 m high.
The requested spin and the 18.80 m/s exit speed are unmeasured.
The comparison stops at the first indication of a possible touch.

| Time after release | Disc centre to D5 horizontally | Evidence |
|---|---:|---|
| 0 ms | 1.162 m | Release from the grip |
| 41.7 ms | 0.486 m | Inside passive defender reach |
| 66.7 ms | 0.198 m | Disc and body meshes intersect |
| 75.0 ms | 0.167 m | Smallest sampled gap |
| 83.3 ms | 0.199 m | Last sampled intersection |
| 108.3 ms | 0.437 m | First tick eligible for an upstream catch |

[Game.tryCatch](https://github.com/corrin/disc/blob/5a1853074076aaf2768f99a95d404efb41d3d00c/src/sim/Game.ts#L1784)
waits 100 ms. Treating this interval as free of contact allowed a disc
to cross the defender. Check the standing envelope from launch, including
players unable to attempt a catch. In the first 100 ms an obstruction
requires review and prevents a catch draw. It cannot award a block.
The [D8 drill](possession.md#m17-to-m19--release-and-mark) also checks
both moving wrists against the disc's bounding sphere between ticks.

The [geometry check](../play/release-mark.js) continues past the stop
for diagnosis only. Use the current skinned D5 surface, the rendered
plate orientation and a 64-sided cylinder at the fork's radius and
thickness. Check sampled mesh intersections and the larger swept volume
separately. The sweep uses the defender's pose at the end of each step.
Neither test can certify clear passage between samples or simulate a
deflection. The rig is an animation with unknown body dimensions.

## Interrupted step

In the [foot scheduler](https://github.com/corrin/disc/blob/5a1853074076aaf2768f99a95d404efb41d3d00c/src/entities/anim/Feet.ts#L392)
the idle step has a start, a target and a current position. When speed
crosses 0.35 m/s the running cycle takes over. The motor's lead foot
takes its current position as a plant. The other foot can still be
mid-step, then acquire contact on a plant from before the step.
At tick 94 the left target on D5 moves 0.441 m in one tick. Discard the
32 mesh intersections in the 48 opening trials with a cold O6 animation.
An intersection in the diagnostic table cannot award a block.

The [one-player regression](../play/pivot-step.test.js) uses O6's
incoming stride and the first two [early orders](../examples/o6-pivot.json).
The right ankle moves 0.608, 0.594, 0.591 and 0.590 m in one step at
120, 240, 480 and 960 Hz. Each test uses the same 180 preparation
ticks at 120 Hz. The decreasing step size does not remove the jump.
The [world check](../play/pivot-step.js) records a foot in mid-step
that makes instant contact at exactly the stored plant on this
transition. It uses no guessed foot speed limit. Withhold a release or
player view that depends on that transition. Keep [smaller cases](interrupted-steps.csv)
under review. The upstream animation and joint velocities are unchanged.

## Restart the contest

Try every earlier tracking frame for each of releases 13, 14 and 15.
Compare two movement scripts and both a cold and a prepared handler
animation. Prepare D5's animation with the motor in every case.
Run each [start](mark-starts.csv) with all players and again with just
O6 and D5 following the same orders. For every unblocked request,
[test](release-mark.csv) both throws, both disc planes and both flight
clocks. The 200 ms diagnostic uses a 120 Hz player clock.

For the pair, 96 of 168 starts have an interrupted D5 step and 16
have no supported O6 pivot. In the remaining 56 starts both initial
velocity errors are below 10⁻⁹ m/s. The 448 trials repeat one play.

| Opening frame | Trials | Enter reach in first 100 ms | Mesh intersections |
|---:|---:|---:|---:|
| 7 | 96 | 0 | 0 |
| 8 | 96 | 64 | 16 |
| 9 | 96 | 68 | 56 |
| 11 | 96 | 64 | 56 |
| 12 | 64 | 32 | 32 |

In the full team the runs from frames 7–9 also flag contact between
players 8 and 14. The starts from 11 and 12 miss D9's velocity by
0.965 and 1.254 m/s. In the frame-11 sprint case at 1.4 s D5 is
0.102 m and 0.063 m/s off. O6 is 0.826 m and 2.80 m/s off. The paired
comparison cannot certify an unblocked pass. Each restart tests an
independent state and cannot restore the earlier possession.

Run `node --test play/pivot-step.test.js play/release-mark.test.js`,
`node play/check-release-mark.js` and `node play/check-possession-windows.js`.
Use Node 24.19.0, Three.js 0.186.1, the [local fork](../play/README.md)
at 5a18530, rig seeds 345 and 346, and the default motor seed 0x10c05eed.

## Separate a sprint limit from uncertainty in the incoming stride

The [tracking audit](player-history.md) makes the export starts above
retrospective. Repeat frames 1 through the last possible start with
three approaches. Allow a second preparation from rest over 3 seconds
if a runner misses the velocity requested after 1.5 seconds. Keep the
same mock throw, pivot and movement scripts, which use later positions.
Only the last interval and three-position approaches exclude later rows
from initialisation. Frame 0 has no earlier positions.

Across [936 starts](mark-approach.csv), exclude interrupted marker steps,
unsupported releases, player contact and support shifts from the
[geometry checks](release-approach.csv) below. These are full-team
trials with the same 8 combinations per start as above. The velocity
column is the largest difference between requested and achieved
vectors at the start in m/s. Keep these differences visible even
when there is no other warning.

| Request | Start | Trials | Reach in 100 ms | Mesh overlap | Max miss |
|---|---:|---:|---:|---:|---:|
| Export | 11 | 96 | 64 | 56 | <10⁻⁹ |
| Export | 12 | 64 | 32 | 32 | 0.178 |
| Last interval | 12 | 32 | 32 | 16 | 0.242 |
| Three positions | 11 | 96 | 64 | 56 | 0.428 |
| Three positions | 12 | 32 | 32 | 24 | 0.299 |

At frame 11 with a sprint request and prepared handler, all 14 can
reach their exported vectors but the held forehand at 1.4 s still
enters D5's envelope at tick 12 and mesh at 15. Three positions put
the first overlap at tick 14 and leave O6's body 0.745 m from the
record. The last interval produces an interrupted D5 step at 1.15 s.
None of these results can identify the actual point of release or
a block. Reproduce with `node play/check-release-mark.js --starts`.

## Why the camera matters

In the [half-second approach](possession-windows.md#opening-motion)
O6 starts anchored. With a moving preparation O6 enters the pivot
with a different facing direction. At 1.4 s the two D5 positions agree
within a millimetre. The two O6 grip positions differ by 1.67 m.
The [camera and shadow](return-arc.csv) put the airborne disc near
(68.39, 33.21) m and 0.83 m high at frame 268, with D5's recorded
centre at (67.97, 31.53) m one camera frame earlier. The animation's
interception does not establish a block on the field. A physically
supported release, thrower pose and marker motion still need verification.

Run `node play/check-release-mark.js`, `npm run hands` and
`node --test play/release-mark.test.js play/hands.test.js`. Use
[the local disc fork](../play/README.md) at 5a18530, Node 24.19.0,
Three.js 0.186.1 and three-mesh-bvh 0.10.1. The handler seed is
0x10c05eed. Rig seeds are 340 plus player number. The regression also
places D8 1.8 m downfield of O7 with the held plane and checks that
seed 394065380 consumes no draw at any catch polling rate.
