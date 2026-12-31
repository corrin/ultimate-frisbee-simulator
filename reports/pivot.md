# Can O6 step around D5 and keep a pivot?

**No supported completion.** O6 moves across the mark in the recording.
The static command cannot reproduce that motion. Two paced requests
reduce the position and velocity errors, but the moving animation
loses the pivot. A closer path with a moving pivot cannot validate the
throw. No evidence here establishes that the recorded player travelled.

The [hand intersects the disc](grip.md) in all 384 [pivot trials](pivot.csv).
The first blocking reason covers 144 animated pivot failures, 144 travels
and 96 carry transitions. A stable foot alone cannot establish a release.

In [Choose a slice](../Play.html#motion) select **Compare O6’s pivot**.
Follow O6 to see the disc in gold and the movement engine's pivot in
violet. Compare a reversal at 0.7 s with 0.8 s, then try facing downfield
without stepping. **Save slice CSV** includes the held position, hand
speed, vertical component of the plate normal and both support checks.
The position and velocity readouts above the table average all 14 players.

## What decides the pass

Use clip 5 of Q2. At frame zero the tracking has O6 at (66.32, 30.97) m
moving at (0.11, −0.54) m/s. The transverse coordinate reaches 30.09 m
at frame 8. At frame 14 the reported position and velocity are
(66.64, 31.37) m and (0, 2.80) m/s. [Tracking uncertainties](slices.md)
apply. These are body positions, with no measured foot, grip or throw.
Compare the [mock decisions](../examples/o6-pivot.json) using the same
1.5 s stride preparation, 14 motor states, step rate and receiver aim.
Require support in both the engine and the animation before using the
hand position to start a flight. Check the first touch or ground before
any scoring against the reception.

[UFA 2025, rules 10.2 and 13.2.5](https://watchufa.com/sites/default/files/UFA%20Rule%20Book%202025%20v13.0.pdf#page=24)
require a stationary established pivot on this reversal. The moving
release exception requires no speed increase or direction change and
release before the third step. This fixture starts with a holder and
tests an established pivot. It does not model a moving catch, a dive,
a stoppage or enforcement after a travel. A disputed throw stops the
comparison. A real turnover after a travel can still stand.

Use the fork's native pivot request. In [Locomotion](https://github.com/corrin/disc/blob/5a1853074076aaf2768f99a95d404efb41d3d00c/src/sim/Locomotion.ts#L610)
the body can move within 0.75 m of the established spot. A sufficiently
fast outward step drags it. The replay checks the reported spot on every
120 Hz tick from lock to release, without the game's 0.35 m allowance.
No measurement precision is assumed for a real foot. [Animator](https://github.com/corrin/disc/blob/5a1853074076aaf2768f99a95d404efb41d3d00c/src/entities/Animator.ts#L450)
and [Feet](https://github.com/corrin/disc/blob/5a1853074076aaf2768f99a95d404efb41d3d00c/src/entities/anim/Feet.ts#L475)
have a separate pivot lock that disengages during a stride. Test the
left foot of the right-handed thrower. Loss after the first lock, or
no lock by the attempted throw, puts the animation under review.
A locked animation alone cannot establish ground force or balance.

## Matched results

The table uses half-second sprint orders for the other players, the
warm animator, a 0.25 s charge and a forehand swing through the 75 ms
release pose at 1.4 s. RMS errors are for O6 alone over frames 0–14,
including the opening. The first two requests leave the body stationary
after stopping. The one-step request starts at 1.0 s. The two-step
cases aim at (66.5, 30) and (66.5, 32) m at 1 and 2 m/s. The short
step aims at 30.5 m first. The full-pace case omits the speed requests.
The motor controls the velocity throughout.

| Request | Position RMS (m) | Velocity RMS (m/s) | Pivot drift at cue (cm) | First carry switch (s) | Disc jump (cm) |
|---|---:|---:|---:|---:|---:|
| Initial facing, swing | 0.597 | 1.580 | 0 | 0.017 | 29.1 |
| Face downfield, swing | 0.597 | 1.580 | 0 | 0.017 | 25.8 |
| One step | 0.593 | 1.011 | 0 | 0.017 | 25.8 |
| Reverse at 0.7 s | 0.249 | 0.549 | 0 | 0.725 | 20.1 |
| Reverse at 0.8 s | 0.206 | 0.467 | 0.49 | 0.758 | 20.2 |
| Reverse at 0.9 s | 0.191 | 0.462 | 0.49 | 0.758 | 20.2 |
| Short step | 0.400 | 0.675 | 0 | 0.542 | 21.7 |
| Full pace | 0.182 | 0.968 | 23.46 | 0.492 | 20.5 |

The [384 trials](pivot.csv) cross eight requests with three release
frames, two movement scripts, forehand and backhand, swing and carry,
and two animation starts. Warming runs the handler animation throughout
the motor preparation. The cold control starts it with the possession.
In 144 trials the motor moves the pivot. In 144 others the animation
loses it. The other 96 fail the [carry check](carry.md). All 384 show
a change of carry, with a jump of 9.3–29.1 cm in one step. No requested
throw starts a flight. Discard the 52 reach and 44 ground results derived
from the [unsupported releases](release-mark.md). With the full-pace
request the pivot already moves at 0.350 s, before the disc jumps.

During the 0.7 s reversal the animation sets the airborne right foot
back on a plant 0.606 m away at 0.800 s. The ankle itself moves 0.608 m
in one step. The [single-player test](../play/pivot-step.test.js)
reproduces the change without a throw or opponent. The early, turn,
late and full-pace requests all show the [interrupted step](release-mark.md).
The movement engine and the animation have different foot positions.
All 192 of those cases fail the pivot checks independently of this fault.

The held disc's upward normal component ranges from −0.893 to −0.483
across the 96 forehand swings and from +0.372 to +0.963 on the backhands.
The forehand shows the top face pointing down. Grip-centre speeds in
the last step span 2.03–5.65 m/s on forehands and 2.64–7.25 on
backhands. The animated hand cannot establish a supported launch.
The [airborne fit](pass-predictions.md) cannot repair the grip or
sanction a catch. These are repeated tests of one pass.

## Regression and reproduction

The [one-player regression](../play/pivot.test.js) starts O6 at rest,
facing downfield. Request idle for one tick then a pivot toward
(66.5, 32) m. Both feet lose support at tick 52 while the motor still
reports contact. The locked spot moves 0.45 cm at tick 53.
A repeated holder tag cannot clear it. The shorter request to
(66.5, 31.3) passes the upstream comparison. A pivot has no gait cap.
The [adapter](../play/disc.js) sends this pose directly to the controller
and rejects nonfinite pivots. Exclude any flight with a nonfinite pose,
a dragged pivot or results from the [late swing sample](camera-flight.md).

Use Node 24.19.0, Three.js 0.186.1, the [local disc fork](../play/README.md)
at local revision `1a1ab8d`, rig seed 346 and handler seed 0x10c05eed. The comparison
uses no trained player policy. The script supplies due mock requests
and the scorer reads the tracking separately.

```sh
node play/check-pivot.js
node --test play/pivot.test.js play/slice.test.js
python camera_flight.py
python -m pytest -q test_camera_flight.py
npm test
npm run build
```
