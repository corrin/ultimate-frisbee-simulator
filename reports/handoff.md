# Does O7 release the disc that O7 holds?

**No validated completion.** In [Play](../Play.html), select the original orders, O2 run and the grip angle. Compare the command angle with the same D1 timing. Only the original play has a recorded outcome. The O2 tag is at 14.8 s.

## Smallest failure

Run `node --test play/handoff.test.js play/athlete.test.js`. Use [the lane](../examples/lane.json) with Q2 clip 10 at 13 s, O7 throwing at 14.2 s and catch seed 394065380. Both launches use [disc 5a18530](https://github.com/corrin/disc/tree/5a1853074076aaf2768f99a95d404efb41d3d00c) and the same 14 players. The upstream grip centre is at (52.789, 26.586) m and 1.361 m high. The two paths start at exactly that point.

| Launch | Plate change at release | First event | Raw O2 by tag, 256 draws |
|---|---:|---|---:|
| Command angle | 64.41° | O2 reach at 14.692 s | 239 |
| Grip angle | 0° | Ground at 14.883 s | 0 |

The [adapter](../play/handoff.js) uses the public DiscRuntime hold orientation to initialise the body frame. DiscPhysics integrates the throw freely from there. Both launches use 12.75 m/s and −50 rad/s about body +Z. The animated disc centre moves at 0.012 m/s over the last 1/120 s. Its velocity differs from the exit vector by 12.739 m/s. This finite difference describes an animation. It cannot identify a wrist impulse, spin or even a real release velocity.

Across the [opening and 18 D1 alternatives](handoff.csv), each with 256 paired seeds and both roster orders, the command angle gives 13 first reaches by O2 and six by D1. The held angle gives 13 ground hits and six D1 reaches. Raw O2 counts fall from 3,113 to zero in 4,864 draws. Neither launch qualifies for possession evaluation. Ground contact in this experiment does not establish that the real thrower would miss. The viewer defaults to the continuous plate to expose the failure.

## Other passes and camera check

Across the two [five-pass sequences](possession-windows.md), the [commands](possession-flights.csv) rotate the plate by 51.9° to 75.8°. Eighteen reach the intended player and two do so within 0.1 s of the tag. Keeping [the held angle](possession-handoff.csv) with identical launch vectors and spin gives three intended reaches in 144 flights. They are early by 1.875, 0.258 and 0.233 s. Halving the step changes sampled positions by at most 3.1 mm through each check. These are repeated conditions on ten passes. Only mock pivot changes let the sequence continue after misses.

The [camera runs](camera-handoff.csv) use the [same 96 combinations](camera-flight.md) with bank removed from the fit because the hand supplies the plate. Twenty-eight remain airborne through the last measured pixel. All eight O10 reaches occur by 0.892 s after the throw, well ahead of the tag at 2.3 s. One whole-arc fit (swing, backhand, frame 265, fixed lens) has 6.96 px late RMS and D9 in reach after 0.325 s. That fit sees the late measurements. A single projection cannot certify depth or possession.

## Reproduction and decision

Use the [engine checkouts](../play/README.md), `npm run possession -- handoff`, `node play/check-possession-windows.js` and `python camera_flight.py`. Reproduce the dependent tables with `npm run possession -- MODE` for each of legacy, grip, pace, lane, approach, lead and cutter, then `npm run recovery`, `npm run visible-flight` and `npm run sight`. Rebuild with `npm run build`. The catch sampler is a diagnostic. The possession review excludes each released trial, including body-centre launches. Raw catches are unsuitable for training, validation or tactical rankings.

The remaining measurement is the moving hand and disc through separation, including rotation, followed by an independent flight window. A visible disc centre alone cannot determine that state. The [100 Hz recording](optitrack.md) measures a short flight but does not identify the thrower's hand motion or separation time.
