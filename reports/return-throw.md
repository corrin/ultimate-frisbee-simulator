# O10’s return pass to O6

**The flight fit outruns the hand.** At 240 Hz, two test flights
start at the same place and angle. After 0.5 s, their centres are
3.20 m apart. One uses an optimised throw command. The other inherits
motion from the animated grip and lands short. Neither qualifies
as a release. The [hand passes through the plate](grip.md).

## Read the camera first

Watch [right camera 4](https://drive.google.com/file/d/10B1JIlg9EV_ThdbAhfw4s9tQOIQeK-_m/view),
Q2 clip 5, second pass. Decode at 30000/1001 frames per second,
counting from zero. O10 turns near a defender, lowers the disc and
sends it back towards O6. The [camera bracket](pass-clock.md) spans
frames 408–411. The working reference is 410 at tracking frame 63.
The fitted push request uses a swing cue for seven 120 Hz ticks before
the reference and tests separation eight ticks before it. That places
the trial 0.4333 s into a replay starting at tracking frame 58.
The clock and the push request are hypotheses.

On the [standard lens](o10-swing.csv) the animated disc centre misses
the camera sightline at frame 406 by 59.0 cm, before either test flight.
At 410 the command misses the sightline by 7.9–8.0 cm and the inherited
flight by about 49 cm. These observations were outside the set of 15
targets in the flight fit. A single sightline does not give depth.
The exposure clock, optical calibration and centre choice all matter.

## Same start, two launch states

The [first aim trial](pivot-aim.json) uses a right-handed push. The
model keeps the disc attached through the windup and uses the final
position and plate normal for both tests. The two launches differ in
translation and rotation. No further sample enters either flight.

| Quantity | 120 Hz | 240 Hz |
|---|---:|---:|
| Speed over the last grip interval | 2.31 m/s | 2.96 m/s |
| Requested speed | 8.35 m/s | 8.35 m/s |
| Change of velocity vector | 6.88 m/s | 6.68 m/s |
| Grip spin around plate normal | 34.99 rad/s | 33.45 rad/s |
| Requested spin | 20.03 rad/s | 20.03 rad/s |
| Perpendicular angular speed removed by command | 77.10 rad/s | 76.18 rad/s |
| First turf contact with inherited motion | 0.575 s | 0.654 s |
| Fitted observations before that contact | 12 of 15 | 14 of 15 |
| Worst command miss, all 15 observations | 12.1 cm | 12.1 cm |

The speed difference alone understates the change. At 240 Hz the
grip velocity in game coordinates (field x, up, field y) is
(−1.19, 2.18, 1.60) m/s. The requested exit is (−6.88, 4.64, −0.90) m/s.
The grip reaches 20.82 m/s at tick 97, just 29 ms before tick 104.
These rapid changes describe the animation. They do not measure the
thrower's hand or identify the impulse on a real disc. At frame 427
the inherited 240 Hz state misses the paired estimate by 3.96 m.

The 15 targets from frames 412–428 comprise twelve paired position
estimates and three sightlines. They helped choose the throw. The
maximum is a fit residual, with no claim of 3D accuracy between
observations. The [airborne-only fit](throw-orders.md) can move the
initial position independently. It answers a different question.

## Can a better arm command do it?

The [discrete search](pivot-exit.csv) covers 9,120 combinations across
both clocks. Of those, 1,698 inherited flights remain airborne for
all 15 comparisons. The smallest maximum miss is 1.10 m. A
[separate refinement](pivot-hand.json) over the two clocks gives
1.076 m for the best tested candidate. The refinement uses the hand's
motion for the whole launch. It does not establish a global optimum
or rule out a different controller.

The [player approach](pivot-approach.json) with the smallest tracking
error moves the mounted disc by 22.3 cm at 120 Hz or 20.4 cm at
240 Hz when the carry changes. The [test order](../examples/pivot-approach.json)
limits the requested pivot pace. Through the early trial the corresponding
approach comparison gives 6.1 cm peak horizontal error. The largest
sampled velocity error is 0.499 m/s, but a rolling tenth reaches
0.505–0.508 m/s. Delaying the request to the central exposure gives
10.2–10.3 cm and a rolling 0.599–0.602 m/s. Treat the return cut as
conditional on an actual release.

In the [team replay](pivot-duel.csv), D8 and O14 meet at about 0.375 s
on the original orders. Altering their facing and stepping changes
the [surface check](pivot-contact.csv). Neither alternative clears both
clocks in the complete rehearsal. An isolated O10 fit cannot certify
the mark or the rest of the formation.

## Repeat

Use the [development environment](../SETUP.md), Node 24.19.0,
Three.js 0.186.1, Python 3.12.14, NumPy 2.5.5, SciPy 1.18.1 and
[disc](carry.md) at `1a1ab8d64c84db19d4bf86b8ff1811dc5e9e2529`.
Use the recorded [camera observations](../examples/windup-rays.json)
and [orders](../examples/registered.json). There is no trained throwing
policy in this test.

Run `python pivot_approach.py`, `node play/check-pivot-throws.js`,
`node play/check-hand-exit.js`, `node play/fit-pivot.js --screen`,
`python fit_pivot.py`, `python fit_pivot.py --hand`, then
`node play/check-swing.js`. Replay the stored fits directly with
`node --test play/grip.test.js play/pivot-throws.test.js`. The pair
comparison uses `node play/pivot-duel.js --search` followed by
`node play/marking-steps.js`, `python body_clearance.py --pivot`
in the IPC environment and `node play/pivot-duel.js`.
