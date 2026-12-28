# Q2 sequence 10 · contact and curved routes

Select **Arrival braking + passive defense** to reproduce this page. The [O2 stop request](lane.md#receiver-braking) has a separate comparison.

Open [Play.html](../Play.html) and select D1 covers lane at 13.5 s. The default run puts D1 and O2 in contact at 14.058 s. The later reach cannot settle who wins the lane.

## Body contact

The [upstream motor](../upstream/disc/src/sim/Locomotion.ts) applies personal space and hard contact every step. Its grounded bodies each have a radius of 0.32 m. The overhead markers use that radius. Neither arms nor legs have separate collision shapes. Crossing trails alone say nothing about contact because the players can pass a location at different times.

The [spacing audit](lane-spacing.csv) measures all 91 pairs every 1/120 s after the motor resolves movement, including the starting lineup. The closest original pair is D5 and O11 at 0.748 m. Across 18 switch times, nine runs show a small residual overlap of D1 and O2, at most 6.7 mm. These samples show contact risk without evidence of a body passing through another. A [two-player regression](../play/lane.test.js) sends a defender directly at the anchored thrower for two seconds with the default seed.

The conservative screen withholds the outcome if any pair overlaps through the first reach or ground event. Eight switches require review, from 13.0 to 13.5 s inclusive and at 13.8 and 13.9 s. For the 14.0 s switch, the overlap follows first reach. A reach alone cannot establish possession. The screen can miss contact fully resolved within one step and does not adjudicate picks or fouls. The animation continues for diagnosis.

## Contact review

In [Play.html](../Play.html), choose **D1 covers lane**. Move the switch time to 13.8 or 13.9 s. Contact review has its own clock. The arrows move between physics steps, and **First contact** returns to the first flagged step. The circles use the motor's body radii. Millimetres describe the simulated geometry only.

The [nine impact events](lane-contact.csv) come from the pinned motor's `player:contact` signal. Time columns use seconds from 13 s, speed uses m/s. An impact through first reach also triggers review even if the motor separates the bodies within one step. The motor only emits impacts of at least 0.8 m/s. Its sampled `called` and `foulOn` fields cannot award possession. The audit uses the [upstream rule functions](../upstream/disc/src/sim/Rules.ts) and the conditions in [Game.ts](../upstream/disc/src/sim/Game.ts) without running the game's autonomous teams or adjudication.

| D1 switch | Impacts | Result of the screen |
|---|---:|---|
| 13.0–13.5 s | 7 across 6 runs | No hypothetical D1 matchup meets the pick criteria. The 13.5 s run has two impacts. |
| 13.8 s | 2.13 m/s | D1 reaches first, 142 ms after contact with O2. |
| 13.9 s | 3.49 m/s | O2 reaches first, 25 ms after contact with D1. |

While O7 holds the disc, the pick check tests D1 against every other offensive assignment. O2 cannot obstruct D1 under this rule when D1 guards O2. For a different assignment, the obstruction must cost D1 at least 0.9 m/s and increase the matchup gap by at least 0.25 m during the same episode. D1's actual assignment is unknown. Neither player in these impacts is the thrower.

During flight the upstream pick check is inactive. For both late switches O2 is the nearest offensive player within the game's receiving screen at first reach. The strongest recent opposing impact falls within 0.2 s and exceeds 1 m/s. Under an assumed incompletion at first reach, the upstream function returns a receiving foul in both cases. Whether a catch failed, when it failed and whether anyone established possession remain unknown. All eight results stay under review.

## Routes and footwork

For each player, measure the largest signed perpendicular offset from their own start-to-end line over the same 19 samples. Exclude the stationary simulated thrower from the bend comparison. All four single-order sprinters stay on their commanded lines to numerical precision despite [alternating plant positions](lane-plants.csv). Ordinary gait follows the motor trajectory. Tracking at 10 Hz cannot establish ground forces or individual foot placement.

Eight of 12 single-order runners bend over 0.5 m in the recording. The [experiment](../examples/bend-orders.json) starts those eight toward the peak offset at the original target distance, rounding the aim to half metres. At the observed peak time they redirect to the original goal. The motor receives orders only. This is an in-sample reconstruction.

| [Route comparison](lane-bends.csv) | Original | Extra bends |
|---|---:|---:|
| Movement orders | 14 | 22 |
| Mean absolute signed bend error, 13 runners | 0.67 m | 0.43 m |
| Mean player p95 position error, all 14 | 2.22 m | 2.08 m |
| Defender gap error | 0.66 m | 0.79 m |
| O2 reach, recorded transfer at 14.800 s | 14.708 s | 14.692 s |

O4 bends 1.56 m in tracking versus 0.00 and 0.63 m. O9 bends just 0.10 m yet averages 3.57 m error along the recorded direction. Curvature alone will not recover the timing. Retain the original baseline. Tactical ranking remains blocked.

## Flagged Ultimate cuts

Each cell gives all 27 development cuts followed by the 25 unflagged cuts. Unresolved counts refer to matched entries lacking paired turn timing. The common column compares exit speed on the same matched cuts across all three models, 16 / 14 for run and 19 / 17 for maintain. Errors are mean absolute errors in m/s.

| Command and model | Matched | Exit error | Unresolved timing | Common exit error |
|---|---:|---:|---:|---:|
| Run, baseline | 23 / 21 | 1.31 / 1.38 | 11 / 9 | 1.24 / 1.33 |
| Run, reactive | 16 / 14 | 1.52 / 1.50 | 11 / 9 | 1.52 / 1.50 |
| Run, planned | 16 / 14 | 0.95 / 0.95 | 11 / 9 | 0.95 / 0.95 |
| Maintain, baseline | 24 / 22 | 0.84 / 0.83 | 11 / 9 | 0.75 / 0.73 |
| Maintain, reactive | 19 / 17 | 1.27 / 1.22 | 11 / 9 | 1.27 / 1.22 |
| Maintain, planned | 22 / 20 | 0.87 / 0.84 | 12 / 10 | 0.83 / 0.79 |
| Early, baseline only | 25 / 23 | 2.32 / 2.38 | 11 / 9 | — |

The ranking holds within each command. Planned turns lead for run, the baseline for maintain. At best three cases meet both speed and timing screens in either group. Original scores remain intact.

Run `node play/sensitivity.js` for [cut sensitivity](ufa-sensitivity.csv), [lateral offsets](lane-lateral.csv) and plants sampled at 60 Hz. Run `node play/check-bends.js`, `node play/o9-check.js` and `npm run build` for the lane, start comparisons and offline replay. Use the [pinned upstream checkout](../play/README.md).
