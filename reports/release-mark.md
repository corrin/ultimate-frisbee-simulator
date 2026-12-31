# Does O6 clear D5?

**The throw stops before a block can be tested.** In
[Choose a slice](../Play.html#motion), select **Inspect O6’s pass**.
O6's held disc moves 13.5 cm in one step at 0.017 s. The requested
forehand at 1.4 s has no supported flight. The same start with a prepared
throwing arm moves the plate 29.1 cm. D5 has an independent support
fault at 0.783 s. The comparison cannot establish a defensive touch.

The [palm check](grip.md) also fails at O6’s grip. A smoother carry would still leave the hand inside the flight plate.

## Smallest failure

Use Q2 clip 5 from frame 0, a 1.5 s moving preparation and sprint orders.
The first two motor steps are enough to see the [carry fault](carry.md).
The [regression](../play/release-mark.test.js) keeps all 14 players and
asks O6 for a forehand towards (87, 39) m. The viewer and the mark
comparison refuse the same release. Keep the requested target, clock
and attempted grip for diagnosis. The disc has no flight or contact event.

An earlier conditional flight entered D5's passive reach 41.7 ms after
launch. Discard that outcome and the subsequent mesh intersections.
The obstruction check still matters in a supported trial.
[Game.tryCatch](https://github.com/corrin/disc/blob/5a1853074076aaf2768f99a95d404efb41d3d00c/src/sim/Game.ts#L1784)
waits 100 ms. Treating this interval as free of contact allowed a disc
to cross the defender. Check the standing envelope from launch, including
players unable to attempt a catch. In the first 100 ms an obstruction
requires review and prevents a catch draw. It cannot award a block.
The [D8 drill](possession.md#m17-to-m19--release-and-mark) also checks
both moving wrists against the disc's bounding sphere between ticks.

For a supported release the [geometry check](../play/release-mark.js)
compares the current skinned D5 surface with a 64-sided cylinder at
the fork's radius and thickness. A separate sweep uses the defender's
pose at the end of each step. Neither check can certify clear passage
between samples or simulate a deflection. The rig's dimensions have
not been measured on the actual defender.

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

Both the pair and the team give 152 discontinuous carries, 12 missing
pivots and four animated pivot failures in 168 starts each. D5 also
interrupts a step in 96 of each group. All attempts are blocked. The
[flight table](release-mark.csv) contains the column names only.

At frames 7 and 11 the two-player starts reproduce the exported velocities
to within 10⁻⁹ m/s. With the sprint request and prepared handler the
disc still jumps more than 15 cm. In the full roster D8 and O14 meet
from frame 7. D9 misses the frame-11 velocity by 0.965 m/s.
The paired comparison cannot certify the team result.

## Separate a sprint limit from uncertainty in the incoming stride

The [tracking audit](player-history.md) makes the export starts above
retrospective. Repeat frames 1 through the last possible start with
three approaches. Allow a second preparation from rest over 3 seconds
if a runner misses the velocity requested after 1.5 seconds. Keep the
same mock throw, pivot and movement scripts, which use later positions.
Only the last interval and three-position approaches exclude later rows
from initialisation. Frame 0 has no earlier positions.

The [936 starts](mark-approach.csv) include 312 trials per method.
The columns give the first reason in the release check's priority order.
The last column counts a separate foot check and can overlap the others.

| Approach | Carry switch | Missing pivot | Animated pivot | D5 step |
|---|---:|---:|---:|---:|
| Export with longer run-in | 280 | 24 | 8 | 168 |
| Last interval | 272 | 24 | 16 | 240 |
| Three positions | 272 | 32 | 8 | 216 |

Eight of the last-interval runs also have a carry switch behind a pivot
failure. The log retains both. No attempt reaches the [flight check](release-approach.csv).
Even when all 14 reproduce the frame-11 export, the throw remains blocked.
The recording alone cannot say which part of O6's hand was on the rim.

## Why the camera matters

The [camera and shadow](return-arc.csv) put the airborne disc near
(68.39, 33.21) m and 0.83 m high at exposure 268, with D5's recorded
centre at (67.97, 31.53) m one exposure earlier. These are different
times. To decide a block we need a supported release and the defender's
body position on the same clock.

Run `node play/check-release-mark.js` with and without `--starts`,
`node play/check-possession-windows.js` and
`node --test play/pivot-step.test.js play/release-mark.test.js play/hands.test.js`.
Use the [local disc fork](../play/README.md) at `1a1ab8d`, Node 24.19.0,
Three.js 0.186.1 and three-mesh-bvh 0.10.1. The handler seed is
0x10c05eed. Rig seeds are 340 plus player number. The regression also
places D8 1.8 m downfield of O7 with the held plane and checks that
seed 394065380 consumes no draw at any catch polling rate.
