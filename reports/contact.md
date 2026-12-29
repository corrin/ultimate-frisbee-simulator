# Contact champion and challenger

**Keep disc as the comparison baseline. No candidate passes.** A
challenger must handle the O6/D12/D5 collision consistently, reproduce
spacing and entry without more misses, and support contact and foot
review before replacing the champion. These development checks cannot
establish legal possession, a block, or the quality of a strategy.

The support counts below describe the comparison on eddbffef. See the [repeated checks](possession.md#support-through-a-cut) for the current motor and CSV files.

## Recorded clearance

**Exact ground replay is blocked for two trios.** The [six conflicting
samples](reference-contact.csv) compare recorded positions at 10 Hz
with the champion's two hard-contact radii using the same ground
overlap check as the replay. Each trio has 19 samples. The check
does not resolve between-sample motion or infer fouls.

| Q2 clip | Transfer frame | Recorded pair | Conflicting frames | Smallest gap | Model minimum |
|---|---:|---|---|---:|---:|
| 1 | 113 | O6 and D5 | 102 | 0.348 m | 0.640 m |
| 2 | 86 | O11 and D7 | 68 to 72 | 0.398 m | 0.640 m |

At clip 1 frame 102 the discrepancy is 0.292 m. The 0.640 m
transfer gap is a different pair, O6 and D12, eleven frames later.
The simulated contact between O6 and D12 starts before the recorded
O6 and D5 overlap. This incompatibility alone cannot explain the miss.
Clip 2 starts inside the model's clearance. Neither recording tells us
whether tracking, the chosen ground footprints or another factor
accounts for the discrepancy. Keep the original coordinates and radii.
Withhold exact-path and contact-dependent conclusions on these plays.

In [Play](../Play.html), select Q2 clip 1, O6 at 11.3 s and compare
engines. The warning shows the largest clearance deficit for the selected
actors. The tracking flag in the trio CSVs includes both clearance
conflicts and the existing motion flags on clip 1 frames 74 and 314.
All 22 plays remain visible for diagnostics. On the other 18, the
paced heading trial reduces mean pair p95 from 1.394 to 1.273 m but
increases misses from four to six. Its rejection still holds.

## Reproduce

Run `npm run contact-order` and then `npm run pace` to generate the [1,056 runs](contact-order.csv)
and [22 paired scores per challenger](contact-score.csv). Choose the same two nearest
defenders at recorded transfer for each engine. This choice is offline.
Use the existing rounded destinations and one optional timed bend per
player. Commands arrive in ID order. Each group runs from rest with all
six body registration orders. Only active targets reach the motors.

For each play compare the worst registration's 95th percentile absolute
gap error against the defender nearest at recorded transfer over the 19 shared samples. Each play has one
vote. A challenger win means lower error, with ties within 1e-9 m for
floating-point noise. Instability means any sampled path differs from
the first registration by more than that tolerance or first entry changes.
A miss means at least one run never enters the recorded transfer zone.
Retain all warnings. Unknown support prevents a pass.

## Help defense

The replay shows two gap errors. Pair follows the same defender for all
19 samples. Nearest takes the smaller distance to the two defenders at
each sample, independently in recording and simulation. The offline
selection of those defenders still uses the transfer frame. A third
defender outside the trio could be closer. Neither measure enters a
player decision.

Six of the 22 champion scores change. Across 154 paired comparisons,
13 win, loss or tie labels change. The CSV retains both verdicts. The
replay tally uses the original pair comparison.

| Engine | Nearest mean p95 (m) | Nearest wins / losses / ties |
|---|---:|---:|
| Repaired disc | 1.373 | |
| Cutting Lab | 1.393 | 12 / 10 / 0 |
| Hard only | 1.397 | 2 / 4 / 16 |
| Stop all | 1.270 | 10 / 2 / 10 |
| Combined defense | 1.297 | 10 / 7 / 5 |
| Combined all | 1.256 | 13 / 5 / 4 |
| Combined heading | 1.256 | 12 / 6 / 4 |
| Heading defense | 1.292 | 11 / 6 / 5 |

For O6, D12 and D5 the champion scores 0.476 m against D12 and
0.368 m against the closer defender. The entry miss remains. The
[approach test](../play/contact-order.test.js) crosses three starts
with run or sprint and three upstream braking choices. All 12 attempts
from rest at the scoring boundary or with 0.5 s of lead miss. With
1.5 s of lead, five enter at 1.7 s. Sprint with stop enters at the
recorded 1.6 s but leaves D12 at 1.802 m and D5 at 1.771 m against
0.640 m recorded for D12. All 18 require contact review and none
flag a support shift. Reject selection by timing alone. The recording
does not identify the players' intended targets or the cause of the miss.

## Contact repair

[Upstream PR 67](https://github.com/gsiener/disc/pull/67) supplies the
[engine revision](https://github.com/corrin/disc/commit/eddbffef66be01c21e28a91253151da7a19115e6)
for the current CSVs and replay. The same starting bodies, seed, orders
and scoring rules ran on both revisions. The [original results](https://github.com/corrin/ultimate-frisbee-simulator/tree/17cf3bd/reports)
preserve the comparison.

| Engine | Mean gap p95 (m) | Wins / losses / ties against repaired disc | Misses / 22 | Unstable / 22 |
|---|---:|---:|---:|---:|
| Original disc | 1.335 | | 6 | 2 |
| Repaired disc | 1.316 | | 6 | 0 |
| Cutting Lab | 1.358 | 12 / 10 / 0 | 9 | 1 |
| Hard only | 1.345 | 2 / 4 / 16 | 6 | 0 |
| Stop all | 1.227 | 10 / 4 / 8 | 6 | 0 |
| Combined defense | 1.263 | 9 / 9 / 4 | 6 | 0 |
| Combined all | 1.213 | 13 / 6 / 3 | 8 | 0 |
| Combined heading | 1.209 | 14 / 5 / 3 | 8 | 0 |
| Heading defense | 1.251 | 12 / 6 / 4 | 6 | 0 |

The [two-player case](../play/o6-contact.test.js) gives O6 the same
nonzero correction at tick 26 in both orders. With D5 present, all six
registrations give 0.761 m at transfer against 0.640 m recorded. O6
still misses entry at 1.6 s. Hard-only contact enters at 1.8 s in all
six runs but ends 1.587 m away. Contact review still applies.

All three [cover sweeps](cover-order.csv) fall from seven unstable
switches to zero out of 18. At 13.3 s the champion gives D1 first reach
at 14.600 s either way. Eleven switches per model still require contact
review. The champion also flags shifted plants on six switches.
The original O2 path still misses by 0.951 m at p95. Receiver, roster
and contest CSVs outside the permutation checks reproduced unchanged.

Stable ID order makes the sequential solver repeatable for the same IDs.
It does not establish independence from renumbering or physical accuracy.
Keep tactical rankings blocked. Recheck both fixtures, the full sweep
and the upstream synthetic tests before retiring the temporary pin.

---

## Historical baseline

The remaining sections describe f514a47. Use the table above for current
scores and the linked original results for historical CSVs.

| Development result | disc champion | Cutting Lab challenger |
|---|---:|---:|
| Mean gap error metric | 1.335 m | 1.358 m |
| Lower error on play | 10 | 12 |
| Missed entries | 6 | 9 |
| Registration sensitive | 2 | 1 |
| Contact review | 2 | 3 |
| Supported-foot shift | 3 | Unknown |

There were no ties. Removing the two trios with speed or edge flags leaves
1.365 vs 1.399 m and five vs eight misses. Neither setting wins the
O6 test. Clip 1 frame 113 has a recorded gap of 0.64 m. The champion
ends at 0.76 to 1.57 m, the challenger at 1.50 to 1.76 m. Both miss in
all six registrations. Clip 1 frame 209 also changes by up to 2.9 mm
from the champion's first registration.

## Integration limits

The champion runs disc f514a47a996b1b49c5244d908ab157a2890c1673
at 120 Hz with seed 0x10c05eed, cutter stop and defender arrival.
The challenger runs ultimate-sim f7a2c193130e01f2bc6bd22e7f5e0e8cf28fcc8e,
using its 7-on-7 game defaults, playerAttrs, runToward with stop,
push and Game.separate at 20 Hz. Its deterministic point bodies share
a 0.7 m clearance and a grip budget. The two-player drill solver treats
other players as static, so it cannot test a moving D5. Both motors
receive the same high-level run requests. Braking, timestep, contact
and locomotion differ, so the comparison cannot isolate a single cause.
The local contest is translated to midfield with axes exchanged to fit
the narrower pitch. Bounds checks reject excursions. Lab contact is
screened before separation and after the tick. Disc uses its contact
events and overlap screen. Neither package supplies a verified human
collision benchmark here. The check does not run a decision policy.

## Hard contact only

The second challenger sets the upstream Locomotion.separate switch to
false. This runs the native hard contact solver without its personal
space pass. Movement, braking, commands, clocks and seed match the disc
champion. Compare the same six registrations on each of the same 22
approaches. No physical parameters change.

**Reject this challenger.** It wins three spacing comparisons, loses
three and ties 16. All three wins require review. On the 14 plays clear
of warnings it loses one and ties 13. The mean worst-order p95 is
1.345 m against 1.335 m for the champion. Seven plays miss at least one
entry against six. Mean worst absolute entry error across 15 shared
entries is 0.300 s against 0.307 s. This timing comparison excludes
misses in either model. The sample clock is 0.1 s.

For clip 1 frame 113, three registrations reach at 1.8 s, the other
three never enter. The gap changes from 0.788 to 1.587 m. Contact begins
at 0.6 s in all six. This failure survives removal of the personal
space pass. It blocks any claim that a different defensive decision
caused the changed outcome.

## Combined arrival

Cutting Lab slows on approach for defenders as well as cutters. Three
experiments keep the champion's locomotion and contact. All use the same
22 trios and six registration orders. Lower mean worst-order gap p95 wins
the spacing metric. Every row still fails order stability at O6.

| Request | Gap p95 m | W / L / T vs champion | Misses | Plays with shifted support |
|---|---:|---:|---:|---:|
| Champion | 1.335 | Reference | 6 | 3 |
| stopAll | 1.259 | 10 / 4 / 8 | 6 | 1 |
| labDefense | 1.296 | 9 / 9 / 4 | 6 | 0 |
| labSpeed | 1.242 | 13 / 6 / 3 | 8 | 0 |

stopAll uses the disc stop formatter for all three runners. labDefense
and labSpeed use Cutting Lab for defenders or everyone respectively.
At each disc tick, runToward and push advance a disposable copy of
the runner's own position and velocity by one default Lab step, 0.05 s.
The predicted speed becomes an intent with Lab handling the braking.
The actual athlete stays in disc, with its own heading, acceleration,
stamina and collision response. The temporary position is discarded.
No fit, weight update or state injection is involved. This particular
coupling is an experiment here, with no upstream validation.

### Full roster comparison

Take the combination with no additional misses and no observed shifts
in the trios into the [team check](combined-roster.csv). Use the same
stationary starts, anchored holder and ascending IDs as the champion.
For each player compute the 95th percentile position error over the 19
samples, then average over all 14. The gap score is separate.

| 22 plays per condition | Champion team m | Combined team m | Champion gap m | Combined gap m | Gap W / L / T |
|---|---:|---:|---:|---:|---:|
| Direct | 1.731 | 1.637 | 1.353 | 1.314 | 8 / 6 / 8 |
| Turns | 1.560 | 1.460 | 1.316 | 1.263 | 9 / 9 / 4 |

Team error improves in 22 direct runs and 20 turning runs. The worst
player error rises in two direct and six turning runs. Both engines miss
five direct and six turning entries. Shift warnings fall from 18 to 13
direct and 21 to 20 turning. Contact warnings fall from 15 to 14 direct
and stay at 17 turning. All turning comparisons still need review.
Keep labDefense experimental. These are repeat measurements on the same
development clips, not independent evidence for transfer to other games.

## Heading transfer

The [U9 heading test](../M03.md#combined-heading-challenger) feeds
the predicted direction as well as speed to disc. Use the same request
for each runner or just the defense. The holder stays anchored.
All 22 trios and 44 full-team runs retain their targets and command times.

| Trio test | Mean gap p95 m | Wins / losses / ties | Misses | O6 entries by order |
|---|---:|---:|---:|---:|
| Champion | 1.335 | Reference | 6 | 0/6 |
| Heading for all | 1.235 | 14 / 5 / 3 | 8 | 1/6 |
| Heading for defense | 1.251 | 13 / 5 / 4 | 6 | 3/6 |

On 16 shared entries, the defense variant's mean worst absolute
timing error is 0.288 s against 0.294 s for the champion. The frame
interval is 0.1 s. No shifted plants appear in either trio challenger.

| 14 players | Mean player p95 m | Mean gap p95 m | Misses | Contacts | Shift warnings |
|---|---:|---:|---:|---:|---:|
| Direct champion | 1.731 | 1.353 | 5 | 15 | 18 |
| Direct heading | 1.570 | 1.284 | 7 | 14 | 0 |
| Direct defense heading | 1.638 | 1.315 | 5 | 14 | 13 |
| Turning champion | 1.560 | 1.316 | 6 | 17 | 21 |
| Turning heading | 1.400 | 1.208 | 8 | 16 | 0 |
| Turning defense heading | 1.464 | 1.251 | 6 | 17 | 17 |

All-player heading removes the observed same-foot hard-plant shifts but
misses more entries. Defense-only retains the miss count while improving
both mean errors. Neither passes order stability. Keep both experimental.
The unmodified upstream solver resolves contacts once after all bodies
step. Simultaneous movement is essential to this comparison.

## First divergence

[Two-player fixture](../examples/o6-contact.json) ? [Regression](../play/o6-contact.test.js)

O6 and D12 need just their first commands, from rest at frame 95.
Run the default disc motor with O6 stop, D12 arrival, seed 0x10c05eed
and the pinned revision above. Register O6 first or D12 first, keeping
command order unchanged. Both bodies have identical paths until tick 26
(0.2167 s). The position of O6 differs by 0.044 mm at that tick. D5
and the later directions are unnecessary to trigger this discrepancy.

The test invokes the upstream accumulateSeparation function twice on
the same two live bodies in opposite list orders, before any hard hit.
It reproduces the observed position corrections to within 1e-12 m.
In the near-head-on branch of pairAxis, exchanging the pair reverses
both the relative command vector and the ID comparison. These signs
cancel. The returned axis stays the same while the solver exchanges
which body receives the positive correction.

The two default branch heads checked during the investigation match
the pinned revisions. Neither pin has a newer default branch repair.
Disabling personal space still leaves the three-player hard-contact
failure. Sorting IDs makes replay repeatable but cannot validate a block.

## Passing lane

[Order check](cover-order.csv) on the original Q2 clip 10 lane. Run
`npm run contact-order` for the pinned champion and both defender-only
combinations. Each uses the same O2 stop instruction, pass and D1
cover orders. Reverse body registration only. Compare the largest player
path difference at 10 Hz through 1.8 s, first reach identity and time,
and whether contact needs review. A reversal tests two of the possible
orders. Agreement cannot establish full invariance.

| Inferred play | Team mean p95 m | D1 p95 m | O2 p95 m | Transfer gap error m |
|---|---:|---:|---:|---:|
| Champion | 2.181 | 1.671 | 0.951 | 0.023 |
| Combined defense speed | 2.197 | 1.750 | 0.951 | 0.080 |
| Combined defense heading | 2.197 | 1.750 | 0.951 | 0.080 |

All three reproduce first reach by O2 at 14.742 s under both orders.
The improvements on the other clips do not carry over to this lane.
The team error and O2 error still exceed the reconstruction screen.

All three have seven order-sensitive cover switches out of 18 and
11 requiring contact review. Shift warnings occur on six switches for
the champion, four for speed and none for heading. For the champion
at 13.3 s, D1 reaches at 14.600 s in the original order. O2 reaches at
14.667 s in reverse. The maximum player displacement between runs is
1.670 m. Neither result establishes possession.

The offline replay recomputes the check for the selected model and
commands. An exclamation mark replaces the reach classification for
order-sensitive switches. The export preserves both diagnostic results
and omits catch trials for the unstable selection. Earlier contest CSVs
remain single-order diagnostics and cannot support rankings.

## Pace into the cut

Keep the champion. Run `npm run pace` with the pinned engines used by
`npm run contact-order`. The [scores](pace.csv) compare 22 receptions
in all six registration orders. The eight challengers and champion
produce 1,188 three-player replays. Each gives the same paths and entry
across its six orders.

For a route with a bend, infer one speed request from the recorded
displacement to that bend divided by elapsed time. Reuse the incoming
order's zero arrival radius so the bend stays a through point.
This changes both pace and braking. At the turn the ordinary final
order takes over. Straight routes keep their ordinary orders. The
motor sees only active requests. This tests a retrospective mock
decision, with no evidence a player could choose it from perception.

| First leg and arrival | Pair p95 m | Nearest p95 m | Misses | Contact reviews | Support warnings |
|---|---:|---:|---:|---:|---:|
| Champion | 1.316 | 1.373 | 6 | 2 | 3 |
| Cutter pace | 1.347 | 1.416 | 8 | 4 | 3 |
| Defender pace | 1.388 | 1.424 | 6 | 2 | 4 |
| All paced | 1.258 | 1.299 | 8 | 2 | 4 |
| All paced, stop all | 1.267 | 1.266 | 8 | 2 | 0 |
| All paced, defense speed | 1.260 | 1.293 | 8 | 2 | 0 |
| All paced, defense heading | 1.230 | 1.261 | 8 | 2 | 0 |
| Defenders paced, defense heading | 1.393 | 1.418 | 6 | 2 | 0 |
| Defenders paced, stop all | 1.422 | 1.413 | 6 | 2 | 0 |

The first two columns average each play's 95th percentile absolute
gap error. The best mean improves the pair measure in 12 plays but
loses O12's entries at clip 3 frames 43 and 192. Neither carries a
tracking flag. On clip 1 frame 113, O6 still misses the 1.6 s entry
with D5 present. The same challenger leaves D12 at 1.729 m against
0.640 m recorded and 0.761 m for the champion. All nine cases need
contact review on that play. No catch or block can be inferred.

## D5 crossing

[Watch the two routes](D5-crossing.mp4) or open [Play](../Play.html#crossingCase)
and choose **Replay D5 crossing** under Receiver comparison. Toggle
**D5 stays wide until the turn**. Both panels start from rest. White
dashes and unnumbered dots show the recording. The numbered dots are
the simulation. The film shows all 19 samples at four samples per second.

**The original route misses the crossing.** D5 passes toward lower field
x. Count the first sample when D5 has a lower x than both O6 and D12.
Measure the signed distance past the trailing player on that axis at
transfer. This is an ordering test. It cannot establish body clearance.

| Route | First past both | Distance past at transfer | O6 entry | O6 to D12 gap |
|---|---:|---:|---:|---:|
| Tracking | 0.8 s | 5.51 m | 1.6 s | 0.640 m |
| Original | Never | -0.91 m | Miss | 0.761 m |
| Wide | 0.9 s | 5.09 m | 1.5 s | 0.672 m |
| Wide with 0.5 s approach | 0.8 s | 5.72 m | 1.5 s | 0.639 m |

D5's first aim changes from (55, 37) to (55, 40.5) metres, keeping
the initial width rounded to the nearest half metre. At 1.2 s both
instructions switch to (55.5, 35.5). The alternative is an inferred
decision. Nothing forces a crossing or an arrival. O6 and D12 still
trigger contact review. The replay hides the original engine table
while the alternative is selected.

Run `npm run crossing` after the [lane setup](../play/README.md).
The [two-play audit](crossing.csv) compares 16 settings from rest and
15 with 0.5 or 1.5 s of incoming orders. Cutting Lab alone ignores
incoming pace and is omitted for moving starts. Each setting runs
with all six body registration orders. The 828 rows are repeated
simulations of two plays. None of the O6 runs achieve 1.6 s entry
with both contact and support clear. In clip 2, O11 and D7 separate
then close. Their tracked gap peaks at 3.00 m after 1.1 s. The champion
from rest peaks at 3.53 m after 1.4 s and starts in overlap.

**Keep the alternative local to this play.** The [22-reception check](width.csv)
applies the same first-leg decision to the second defender when a bend
exists. The champion's D5 p95 path error drops from 7.42 to 3.13 m.
Across all 22, mean help-defender p95 error rises from 1.81 to 2.35 m
from rest and from 1.87 to 2.44 m with a half-second approach. Both
starts reduce missed entries from six to five. All six orders agree.
This is a development comparison. The original reference conflicts remain.

### Footage review

The [UFATrack release](https://github.com/open-starlab/UFATrack/tree/ca55b4d5b1dbffe091d375d6fc009419089de3bf)
links separate camera files. The following are manual observations from
zero-based decoded frames on the right camera. Clip associations are
based on the direction of the passes, player movement and order of
receptions. Treat these as qualitative evidence. The source clocks do
not establish a common frame offset.

- [Right camera 1](https://drive.google.com/file/d/1RqS5g9d8VdxKZhEMzKGQxlTxv6dcEvD4/view), about 30 fps. Inspect frames 204 to 213 for the first contested reception, 262 to 288 for the white-shirted player crossing left in front of the pair and 310 to 325 for the next reception. The crossing is visible before the catch. Occlusion prevents a reliable ground distance at the overlap.
- [Right camera 2](https://drive.google.com/file/d/1N6kGO6e_keU5xXKMHF6MioA3kMM7rshT/view), 30000/1001 fps. Inspect frames 60 to 90 for the prior reception, 312 to 400 for the near-side white receiver reversing direction and separating from the defender, then 430 to 450 for the catch. The video cannot resolve the five sub-radius tracking samples to individual foot placements.

The clips do not identify the exact commands, prove legality or justify
changing collision radii. No camera footage enters the motor or ships in
the replay.
