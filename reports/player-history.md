# Starting a moving seven from the positions already available

**Measured against exported positions.** In [Choose a slice](../Play.html#motion)
select the first frame and **Keep running freely**. Use **Positions through
start** for Q2. At frame 1 it uses the only earlier interval. At frame 0
there is no such estimate. Choose a retrospective export or retain
the preceding run when available. **Inspect D9’s sprint** compares the
motor with a fast request. The columns in a saved CSV distinguish the
request, its latest supporting position, the motor and the reference.

Two questions decide whether a start helps with a moving catch. Can the
motor prepare every runner without changing their positions or writing
their physical states? Does an estimate based only on positions through
that instant predict where the player goes? A smaller error against the
published velocity cannot answer the second question.

## Time support of the recorded velocity

Check all 20 Q2 clips in [UFATrack](https://github.com/open-starlab/UFATrack)
at 10 Hz and all 64 [UltimateTrack](https://github.com/shunsuke-iwashita/VTCS/tree/0ce5552a757ec12eab2a7dfdc58b2a47d5a6e121/data/input/UltimateTrack)
possessions at 15 Hz. [Iwashita, Ding and Fujii](https://arxiv.org/pdf/2508.17611#page=3)
describe one Nagoya University scrimmage with manual player tracking on a
94 × 37 m field. [Appendix D](https://arxiv.org/pdf/2508.17611#page=16)
describes smoothing and inferred disc positions. Neither dataset supplies
measured disc flight here. Use the native field dimensions and clocks.
The paper lists 18,075 frames. The public inputs have 18,074 player frames,
of which 18,045 also have a disc row. No frame is invented to close that gap.

At an interior sample i in either dataset, compare each published
component with `Hz × (position[i+2] − position[i−3]) / 5`. At the ends,
take up to five adjacent incoming intervals centred on row i, counting
the initial step as zero. Divide by the number included. Allow 0.005 m/s
for velocity rounding plus 0.01 m times the rate divided by that count
for the two rounded positions. [Component audit](velocity-support.csv)

| Dataset | Player vectors | Formula uses a later position | Components outside rounding |
|---|---:|---:|---:|
| UFATrack | 80,192 | 79,912 | 0 |
| UltimateTrack | 253,036 | 252,140 | 0 |

This identifies a compatible calculation, without proving the exact
upstream pipeline. In clip 5 changing O10's x at frame 27 by 1 m changes
the reconstructed vx at 25 by 2 m/s. That position is unavailable at 25.
The [export fits](stride-clock.md), continuous replay from a frame-zero
velocity and related tactical comparisons are retrospective. The start
used by [Read the pass](shadow-pass.md#d9s-reaction) takes positions
23–25 only. The simulator can enforce row access. It cannot rule out
smoothing within the original position measurements.

## Disputed measurements

- In 29 scrimmage inputs, frame 0 lacks a disc and uses image-scale
  coordinates. In 2_1_2, player 1 changes from (540.88, 324.70) to
  (18.14, 10.83) in one frame. The next published velocity is
  (−1960.14, −1177.10) m/s. Keep these rows in the time audit. Start
  position histories at frame 1 and reject affected vectors through 3.
- [Three tails](../examples/ultimate-track-review.json) show simultaneous
  jumps across several runners three frames before the end. At 3_1_14
  frame 162, player 3 moves 6.82 m in one interval. At 3_1_15 frame 192,
  player 14 moves 3.24 m. At 4_1_3 frame 312, player 4’s interval velocity
  changes by 11.04 m/s, alongside jumps for 3 and 5. The last case came
  from inspecting next-frame errors. Exclude all three tails and exported
  vectors overlapping them from motor scoring. This review makes the
  comparison exploratory.
- Keep the remaining disagreements in the scores. For example,
  1_2_5 player 14 moves (0.03, −0.43) m at frame 335 between intervals
  of (0.20, −0.08) and (0.19, −0.08). There is no independent measurement
  of this player's acceleration. On Q2 clip 4 the [cap and shadow](d10-camera.md)
  contradict the direction of the track. No contact, sprint limit or
  tactical conclusion follows from these cases.

## Select an estimate before applying motor limits

Compare 18 one-sided polynomial derivatives from
[SciPy](https://docs.scipy.org/doc/scipy/reference/generated/scipy.signal.savgol_coeffs.html)
and a [PCHIP](https://docs.scipy.org/doc/scipy/reference/generated/scipy.interpolate.PchipInterpolator.html)
endpoint against constant-velocity continuation to the next sample.
Retain additional scores at 0.2 s, against a centred displacement and
for requests above the default motor's 8.7 m/s. All methods get the
same rows with nine available positions and 0.2 s left to score.
The browser uses [ML.js](https://github.com/mljs/regression-polynomial)
for each selected slope at the last position. [All candidates](position-starts.csv)

| Recording | Starts | Last interval, next (m) | Three positions, next (m) | Last interval, 0.2 s (m) | Three positions, 0.2 s (m) |
|---|---:|---:|---:|---:|---:|
| Q2 1–5 | 18,354 | 0.0544 | 0.0483 | 0.1411 | 0.1278 |
| Q2 6–20 | 59,038 | 0.0608 | 0.0537 | 0.1585 | 0.1430 |
| Scrimmage | 242,648 | 0.0215 | 0.0238 | 0.0853 | 0.0876 |

The quadratic wins the next-sample comparison in the first five Q2 clips
and in the remaining group. Both groups have supplied earlier tests.
The last interval wins at 15 Hz. A four-position quadratic has lower
0.2 s error there. The three-position method asks for speeds above the
default in 906 Q2 starts versus 725 using the last interval. Keep both
and preserve every motor miss. These are aggregate errors on overlapping
intervals. They cannot establish instantaneous velocity, unseen contact,
intent or a universal choice of history length.

## Can the motor reach the request?

Use identical retrospective components for the [sprint comparison](sprint-starts.csv).
For each of 5,628 available half seconds, give all 14 runners the
[1.5 second approach](slices.md#preparing-each-runner) with the default
disc motor. Where vector error exceeds 0.01 m/s, compare two longer
approaches from rest, also in isolation. Choose all starting placements
before the run. Never carry over a trial's state or assign velocity.
The subsequent movement orders are the same half-second script.
Longer approaches change preparation distance, support and stamina.

| Preparation | Misses over 0.5 m/s | Windows affected | Mean vector miss (m/s) | Position at 0.5 s (m) | Velocity error at 0.5 s (m/s) | Contact flags |
|---|---:|---:|---:|---:|---:|---:|
| 1.5 s | 959 | 792 | 0.01959 | 0.19841 | 0.56176 | 1,877 |
| Up to 3 s | 290 | 267 | 0.00613 | 0.19798 | 0.56186 | 1,881 |
| Up to 4.5 s | 260 | 243 | 0.00554 | 0.19796 | 0.56189 | 1,881 |

Of [1,728 retries](sprint-runners.csv) among 78,792 starts, 1,685 are
fast and 43 request less than 0.023 m/s. At 3 seconds 356 hypothetical
approaches begin outside the field. At 4.5 seconds 625 do. Both add five
[contact warnings](sprint-contact.csv) and remove one. In clip 15 from
frame 112, D10 and O11 reach 0.637 m apart on tick 38. The two-player
test reproduces the flag. The short preparation misses it. Keep the
original duration for continuous export replay. Use the 3 second option
for position starts and show the actual time for each player. It recovers
most missed sprints with fewer off-field starts than 4.5 seconds.

At Q2 clip 5 frame 11, D9 requests (2.72, 8.03) m/s from the export.
The motor misses by 0.965 m/s in 1.5 seconds and under 10⁻⁹ m/s in 3.
Three positions give (2.55, 8.65), still 0.428 m/s out of reach.
[Rechecking the mark](release-mark.md#separate-a-sprint-limit-from-uncertainty-in-the-incoming-stride)
leaves O6's release blocked for review even when all 14 reach the
exported velocities.

## What each free run predicts

At each available slice, run [five continuations](continuations.csv)
for 0.4 s. Use 48 upstream physics steps and refresh each runner's
own coast intent every 50 ms. For a common comparison require at least
three positions, uncontaminated reference vectors and a neighbouring
position either side of the final reference sample. No disc, holder
constraint, later target or correction to the run enters execution.
These are counterfactual motion checks, including for a tagged thrower.
The track used for scoring can of course include a decision during
that time. A difference does not by itself establish a motor fault.

| Dataset | Start | Mean next sample (m) | Mean at 0.4 s (m) | End vs centred motion (m/s) | Misses over 0.5 m/s | Contact flags |
|---|---|---:|---:|---:|---:|---:|
| Q2 | Rest | 0.3292 | 1.2879 | 3.251 | — | 1,519 |
| Q2 | Last interval | 0.0659 | 0.4386 | 1.757 | 526 | 1,891 |
| Q2 | Three positions | 0.0594 | 0.4095 | 1.718 | 689 | 1,897 |
| Q2 | Export up to 3 s | 0.0595 | 0.3859 | 1.600 | 290 | 1,834 |
| Nagoya | Rest | 0.1673 | 0.9862 | 2.478 | — | 3,001 |
| Nagoya | Last interval | 0.0264 | 0.2448 | 0.957 | 0 | 3,699 |
| Nagoya | Three positions | 0.0284 | 0.2462 | 0.956 | 6 | 3,781 |
| Nagoya | Export up to 3 s | 0.0223 | 0.2184 | 0.915 | 0 | 3,589 |

Means weight each player in each overlapping window equally. Contacts
count windows. Q2 has 5,588 windows and Nagoya 17,428. No support shift
is logged. Export rows have partial access to the period being predicted.
Among starts using only positions through the boundary, three positions
win on 0.4 s error in all 20 Q2 clips. The last interval wins on 47 of
64 scrimmage clips. The worst three-position forecasts miss D10 in
Q2 clip 4 from frame 62 by 6.63 m and player 14 in 1_2_5 from frame 335
by 3.28 m.

When none of the five runs flags contact or support and the entire
window has no holder tag, Nagoya retains 33,950 player starts. The
last interval gives 0.235 m against 0.241 m using three positions.
Q2 retains just 126 player starts in nine windows. Missing holder
tags do not certify that the disc is in flight. No tactic, legal
possession or real contact can be inferred.

## Reproduce

Use Python 3.12.14 with NumPy 2.5.5 and SciPy 1.18.1. Use Node 24.19.0,
Papa Parse 5.7.2, ml-regression-polynomial 4.0.0, Three.js 0.186.1 and
the [disc fork](../play/README.md#run-or-rebuild) at 5a18530 with
default attributes and seed 0x10c05eed. The VTCS source here is
0ce5552a757ec12eab2a7dfdc58b2a47d5a6e121. Its two Python entry
points differ only by case. Request just the tracking data on Windows.

```sh
git clone --filter=blob:none --no-checkout https://github.com/shunsuke-iwashita/VTCS.git upstream/VTCS
git -C upstream/VTCS sparse-checkout set --no-cone '/README*' '/LICENSE*' '/data/input/UltimateTrack/'
git -C upstream/VTCS checkout --detach 0ce5552a757ec12eab2a7dfdc58b2a47d5a6e121
python player_history.py
python -m pytest -q test_player_history.py test_track_clock.py
node play/check-sprint-starts.js
node play/check-continuations.js
node play/check-d10.js
node play/check-release-mark.js --starts
node play/check-read.js
node play/slice.js 2_5 11 16 coast - positions slice
npm test
npm run build
```

The [position start tests](../play/position-start.test.js) make the
exported velocities, holder and next frame unreadable during preparation.
They compare every motor step at the two recording rates and cover both
contaminated edges. The [D10 test](../play/d10.test.js) also changes
future positions while holding the ambiguous camera evidence through
the opening constant.

## Nagoya in the player

[Choose a slice](../Play.html#motion) includes all 64 possessions from
the [VTCS inputs](https://github.com/shunsuke-iwashita/VTCS/tree/0ce5552a757ec12eab2a7dfdc58b2a47d5a6e121/data/input/UltimateTrack).
The [authors’ plot](https://github.com/shunsuke-iwashita/VTCS/blob/0ce5552a757ec12eab2a7dfdc58b2a47d5a6e121/VTCS_visualize.py)
uses positive y down the image and goal lines 18 m from each end on a
94 × 37 m field. The embedded data contain only the player and holder
records for the reviewed intervals. The viewer keeps the native
one-based frame numbers. The display clock starts at frame 1. CSV
`elapsed_s` starts at the first frame of the chosen slice. Frame 2
through 8 covers six intervals, 0.4 s, 48 physics steps and seven
samples per runner.

**Inspect Nagoya at 15 Hz** starts at frame 2 of 2_1_2. O1 moved from
(18.14, 10.83) m to (18.15, 10.82) m. The request is (0.15, −0.15) m/s
and the motor reaches it within 0.001 m/s. The export at frame 2 reads
(−1568.04, −941.71) m/s. That vector includes the pixel-scale opening.
The centred displacement of (0.30, −0.15) m/s uses frame 3, so it can
score movement only. None of the three identifies the player's exact
velocity at this time.

Use the controls to change the first frame. The position request needs
at least one earlier interval. The first frame can only use an available
retrospective export or the stationary control. At 3_1_14 frame 161,
there are two earlier intervals for the request but no trusted export
and no later position for a centred check. Keep these cases distinct.
Of 18,036 player frames, 93 lack all 14 reference vectors. In the table
and CSV their reference and reference error are empty. Request error
and observed position error remain available. View [the tests](../play/scrimmage.test.js)
with `node --test play/scrimmage.test.js play/position-start.test.js`.
The opening and last frame of every possession are checked. In 2_1_2
altering the later track and holder tags changes scoring but leaves the
simulated paths of all 14 players unchanged.

These free runs have no disc or subsequent instructions. A tag is a
recorded annotation only. The marker for a runner stays at the sampled
position. [D3](https://d3js.org/d3-force/collide) spaces the jersey
labels independently. Narrow screens show the selected label in the
team view. Select any player in the table for the corresponding trace.
