# Does O7 release the disc that O7 holds?

**No validated completion.** In [Play](../Play.html), select the original orders, O2 run and the grip angle. Compare the command angle with the same D1 timing. Only the original play has a recorded outcome. The O2 tag is at 14.8 s.

## Smallest failure

Run `node --test play/handoff.test.js play/athlete.test.js`. Use [the lane](../examples/lane.json) with Q2 clip 10 at 13 s, O7 throwing at 14.2 s and catch seed 394065380. Both launches use [disc 5a18530](https://github.com/corrin/disc/tree/5a1853074076aaf2768f99a95d404efb41d3d00c) and the same 14 players. The upstream grip centre is at (52.789, 26.586) m and 1.361 m high. The two paths start at exactly that point.

| Launch | Plate change at release | First event | Raw O2 by tag, 256 draws |
|---|---:|---|---:|
| Command angle | 64.41° | O2 reach at 14.692 s | 239 |
| Grip angle | 0° | Ground at 14.858 s | 0 |

The [adapter](../play/handoff.js) uses the public DiscRuntime hold orientation to initialise the body frame. DiscPhysics integrates the throw freely from there. Both launches use 12.75 m/s and −50 rad/s about body +Z. The animated disc centre moves at 0.012 m/s over the last 1/120 s. Its velocity differs from the exit vector by 12.739 m/s. This finite difference describes an animation. It cannot identify a wrist impulse, spin or even a real release velocity.

Across the [opening and 18 D1 alternatives](handoff.csv), each with 256 paired seeds and both roster orders, the command angle gives 13 first reaches by O2 and six by D1. The held angle gives 13 ground hits and six D1 reaches. Raw O2 counts fall from 3,113 to zero in 4,864 draws. Neither launch qualifies for possession evaluation. Ground contact in this experiment does not establish that the real thrower would miss. The viewer defaults to the continuous plate to expose the failure.

## Other passes and camera check

Across the two [five-pass sequences](possession-windows.md) the [interrupted steps](interrupted-steps.csv) block 32 of 144 requests in each comparison. Among the 112 remaining trials the [commands](possession-flights.csv) rotate the plate by 52.5° to 63.4°. Twenty-two reach the intended player, all outside 0.1 s of the tag. Keeping [the held angle](possession-handoff.csv) with identical launch vectors and spin gives three intended reaches. They are early by 0.525, 0.467 and 0.425 s. Halving the step changes sampled positions by at most 3.1 mm through each check. These are repeated conditions on ten passes. Only mock pivot changes let the sequence continue after misses.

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
attached plate. All 52 release points agree within a micrometre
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

Replaying the seven possession comparisons, hand and sight tests,
the two five-pass sequences and both camera sweeps changed no recorded
outcomes. Across the 96 free-angle camera fits the largest change in
late RMS was 0.021 px. This comparison uses the same orders, draw
seeds and clocks.

## Reproduction and decision

Use the [engine checkouts](../play/README.md), `npm run possession -- handoff`, `node play/check-possession-windows.js` and `python camera_flight.py`. Reproduce the dependent tables with `npm run possession -- MODE` for each of legacy, grip, pace, lane, approach, lead and cutter, then `npm run recovery`, `npm run visible-flight` and `npm run sight`. Rebuild with `npm run build`. The catch sampler is a diagnostic. The possession review excludes each released trial, including body-centre launches. Raw catches are unsuitable for training, validation or tactical rankings.

The remaining measurement is the moving hand and disc through separation, including rotation, followed by an independent flight window. A visible disc centre alone cannot determine that state. The [100 Hz recording](optitrack.md) measures a short flight but does not identify the thrower's hand motion or separation time.
