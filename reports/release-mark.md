# Does O6 clear D5?

**The opening pass intersects D5 in the moving replay.** In
[Choose a slice](../Play.html#motion), select **Inspect O6’s pass**.
The forehand stops for review at 1.442 s. The recording shows a disc
in flight well beyond that point. This failure blocks the opening pass,
the return, possession scores and any tactical comparison based on them.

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

Across [48 comparisons](release-mark.csv) the 1.3 and 1.4 s launches
intersect the mesh in all 32 trials. The 16 launches at 1.5 s enter
reach but have no sampled mesh intersection. Each release crosses both
movement scripts, both throws, both plane hypotheses and 120 or 240 Hz
flight. Player poses always use 120 Hz. Discard conclusions from a
flight that continues through this review.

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
