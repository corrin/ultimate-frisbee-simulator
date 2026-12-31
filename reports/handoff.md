# Does O7 release the disc that O7 holds?

**The hand crosses the disc before either release.** [Check the grip](grip.md). The O7 drill withholds the throw. The comparisons below use explicitly hypothetical launches. In [Play](../Play.html), select the original orders, O2 run and the grip angle. Compare the command angle with the same D1 timing. Only the original play has a recorded outcome. The O2 tag is at 14.8 s.

## Smallest failure

Run `node --test play/grip.test.js play/handoff.test.js play/athlete.test.js`. Use [the lane](../examples/lane.json) with Q2 clip 10 at 13 s, O7 throwing at 14.2 s and catch seed 394065380. Both probes use [disc 1a1ab8d](carry.md) and the same 14 players. The upstream grip centre is at (52.789, 26.586) m and 1.361 m high. The two paths start at exactly that point.

| Launch | Plate change at release | First event | Raw O2 by tag, 256 draws |
|---|---:|---|---:|
| Command angle | 64.41° | O2 reach at 14.692 s | 239 |
| Grip angle | 0° | Ground at 14.858 s | 0 |

The [adapter](../play/handoff.js) uses the public DiscRuntime hold orientation to initialise the body frame. DiscPhysics integrates the throw freely from there. Both launches use 12.75 m/s and −50 rad/s about body +Z. The animated disc centre moves at 0.012 m/s over the last 1/120 s. Its velocity differs from the exit vector by 12.739 m/s. This finite difference describes an animation. It cannot identify a wrist impulse, spin or even a real release velocity.

Across the [opening and 18 D1 alternatives](handoff.csv), each with 256 paired seeds and both roster orders, the command angle gives 19 first reaches by O2. The held angle gives 18 ground hits and one O2 reach. Raw O2 counts fall from 4,541 to 248 in 4,864 draws. All 38 tests carry a grip failure and flag player contact at 0.65 s. Neither launch qualifies for possession evaluation. Ground contact in this experiment does not establish that the real thrower would miss. The viewer defaults to the continuous plate to expose the failure.

## Other passes and camera check

Across the two [five-pass sequences](possession-windows.md) the [interrupted steps](interrupted-steps.csv) block 32 requests per comparison and [discontinuous carries](carry.md) block another 80. The [grip check](grip.md) stops the 32 opening requests. Neither the [command](possession-flights.csv) nor the [held angle](possession-handoff.csv) produces a supported flight.

The [camera runs](camera-handoff.csv) use the [same 96 combinations](camera-flight.md) with bank removed because the hand supplies the plate. Twelve whole-arc tests have no airborne starting guess. In four more cases a [rim contact](rim.md) leaves no usable slope for the fit. Of the 80 remaining runs, 32 remain airborne through the final pixel. D5 requires [release review](release-mark.md) in 16. Only one reaches O10 first, at 0.892 s after the throw, well ahead of the tag at 2.3 s. Exclude fits that continue through the ground or skip obstructions in the first 100 ms.

## During the swing

The [arm comparison](swings.md) checks the wrist and elbow against two motion captures and published measurements of release. The wrist joint can stop while the hand rotates. Neither joint speed alone nor an assumed disc speed establishes a physical launch.

**Keep the disc attached to one side of the hand.** In the upstream
[grip calculation](https://github.com/gsiener/disc/blob/f514a47a996b1b49c5244d908ab157a2890c1673/src/entities/anim/Upper.ts)
the thumb axis can reverse as the hand moves across the body. The disc
centre shifts by twice the 14 mm offset. [Seat the disc](../play/grip.js)
in that grip once per possession and let Three.js carry it with the
throwing hand. This changes neither the skeleton nor the motor.

The [smallest case](../play/throw-motion.test.js) isolates O7 at the
sequence 10 opening. Ask the motor to face the inferred target, charge
for GameSystem's 100 ms and hold through the rig's 75 ms release key.
The mock order starts the swing at 1.2 s. These timings are assumptions.
The [52 trials](throw-motion.csv) cover both hands and both throws at
120, 240 and 480 Hz, then the ten central pass hypotheses on clips 2
and 5 at 120 and 240 Hz. For the latter, place each stationary thrower
at the estimated release frame and use the rounded target at the
recipient's tag. Only the mock order enters the isolated trial.

| Right-handed O7, largest rotation between samples | 120 Hz | 240 Hz | 480 Hz |
|---|---:|---:|---:|
| Backhand, reported anchor | 162.7° | 171.5° | 175.6° |
| Backhand, attached plate | 52.5° | 26.6° | 13.6° |
| Forehand, reported anchor | 172.0° | 176.0° | 178.0° |
| Forehand, attached plate | 42.7° | 22.1° | 11.2° |

At 120 Hz the 20 requests from the two five-pass sequences show
160.9–177.1° peaks on the reported anchor and 38.7–54.4° on the
attached plate. All 52 attempts fail the grip check. Their trial points agree within a micrometre
between methods. A final-frame comparison alone misses the fault.
The launch velocities still differ from the final one-step grip
velocities by 5.3–18.3 m/s in the 20 trials. In the O7 backhand case
the hand speed drops from 2.63 to 0.79 m/s as sampling increases
from 120 to 480 Hz. The animated key cannot establish the launch.
Keep the possession and tactical conclusions blocked.

Run `node play/check-throw-motion.js` with the disc checkout used for
[Play](../play/README.md) and `node --test play/throw-motion.test.js`.
The rig uses seed 340 plus the thrower number. The inputs, handedness,
time step and failures are recorded in the CSV. The [swing test](../play/throw-motion.js)
is separate from the passing lane's uncharged release and the camera
experiment's 250 ms charge.

The [mark probes](hands.csv) keep the grip failure attached to every
hypothetical flight. A requested start outside arm span fails before
a launch. [O10's return](return-throw.md) tests the hand's measured
motion against a command at the same angle.

## Reproduction and decision

Use the [engine checkouts](../play/README.md), `npm run possession -- handoff`, `node play/check-possession-windows.js` and `python camera_flight.py`. Reproduce the dependent tables with `npm run possession -- MODE` for each of legacy, grip, pace, lane, approach, lead and cutter, then `npm run recovery`, `npm run visible-flight` and `npm run sight`. Rebuild with `npm run build`. The catch sampler is a diagnostic. The possession review excludes each released trial, including body-centre launches. Raw catches are unsuitable for training, validation or tactical rankings.

The remaining measurement is the moving hand and disc through separation, including rotation, followed by an independent flight window. A visible disc centre alone cannot determine that state. The [100 Hz recording](optitrack.md) measures a short flight but does not identify the thrower's hand motion or separation time.
