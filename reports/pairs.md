# Paired reception check

On the 22 unflagged development receptions, pick the closest defender at the
recorded transfer and freeze that identity for scoring. This retrospective
choice says nothing about assignments. Compare simultaneous direct orders
against one optional inferred bend per runner using the same two rounded
destinations. Start from rest 1.8 s before transfer. Use stop at target
for the cutter and arrival braking for defense.

Compare absolute terminal separation error and p95 absolute separation
error over 19 samples. For each runner measure first entry within the
lane's 0.82 m horizontal radius of the recorded transfer point at 10 Hz.
Blank means outside throughout. Entry at zero can be left censored.
Report missed and extra entries separately. No flight or catch is implied.
Keep every case, with a separate paired comparison excluding any contact,
shifted plant or tracking warning in either run.

## Paired turns in traffic

**Keep the original orders.** The [opening result](possession.md#receiver-approach-and-turn) does not generalise. Run `node play/check-paired-turns.js` with disc 5a18530, Node 24.19.0 and the default motor seed 0x10c05eed. [All 264 rows](paired-turns.csv) cross four requests (neither turns, cutter only, defender only, both) with three lineups. Replay the pair alone and then the full roster with the other runners going directly or taking their inferred turns. The pivot stays anchored. All start from rest. The defender nearest at recorded transfer is a retrospective comparison choice.

Only 13 of 22 receptions supply both bends. The table compares direct orders with both turns on those same 13. Path columns average player p95 error. Transfer measures mean absolute error in the distance between players at the final sample. Closest compares their minimum distances over the whole window at 10 Hz. Distances are metres. Contact flags cover the entire lineup at 120 Hz.

| Other players | Pair orders | Cutter | Defender | Transfer | Closest | Entries | Contact flags |
|---|---|---:|---:|---:|---:|---:|---:|
| Absent | Direct | 2.162 | 2.297 | 0.440 | 0.573 | 9 | 0 |
| Absent | Both turn | 1.916 | 2.046 | 0.548 | 0.486 | 9 | 1 |
| Direct | Direct | 2.162 | 2.289 | 0.443 | 0.576 | 9 | 10 |
| Direct | Both turn | 1.894 | 2.012 | 0.553 | 0.489 | 9 | 10 |
| Inferred turns | Direct | 2.162 | 2.289 | 0.443 | 0.576 | 9 | 9 |
| Inferred turns | Both turn | 1.939 | 1.990 | 0.560 | 0.490 | 8 | 10 |

Ten isolated pairs clear all four contact, support and full-lineup tracking screens. Both orders retain seven entries. Mean absolute entry timing error falls from 0.300 to 0.171 s while transfer error rises from 0.496 to 0.677 m. The defender turn alone gives 0.674 m. With the full team only two of the 13 receptions clear the screens across all configurations. Neither produces an entry, so there is no clean full-team timing comparison.

**Clip 1 frame 113.** D12's turn alone triggers contact with O6 at +0.467 s. Both turns trigger it at tick 71 (+0.592 s) with or without traffic. O6 enters at +1.5 s alone with D12 or with the other runners going directly. The entry disappears when the others take their bends. All three outcomes remain disputed.

**The two clear misses.** The [single-runner tests](../play/paired-turns.test.js) reproduce O6's paired path exactly without D1 on clip 3 frame 287 and without D9 on clip 5 frame 71. O6 comes within 2.413 and 2.883 m of the reception point on direct runs, and 3.246 and 3.080 m with turns. The recording enters the 0.82 m radius at +1.7 s in both cases. Removing the defender cannot explain these misses. The initial motion and intended pace remain uncertain.

## O6 approach speed

**Retain the control.** O6 can reach both reception points without a stop request, but the successful direct sprints enter at +1.8 s against +1.7 s observed. At the start of scoring the player is already metres away from the recording. Entry alone cannot establish a realistic approach or a catch.

[Reproduce the comparison](../play/check-o6.js) with `node play/check-o6.js` and `node --test play/o6-approach.test.js` on disc 5a18530, Three.js 0.186.1 and Node 24.19.0. Use the default motor seed 0x10c05eed. [The CSV](o6-approach.csv) contains 1,308 runs and 11 excluded start windows. Lead is in 10 Hz frames. Clip 2 frame 25 lacks history for the three longest starts. Clip 3 frame 192 and clip 5 frame 90 lack a stable pivot during the lead-in.

Every runner starts at rest. The approach requests the mean displacement velocity over the lead-in using the existing incoming order. The motor carries the resulting motion across the scoring boundary. No position or velocity reset occurs. Speed and heading below use each path's own displacement over the final half second before scoring. Angles are degrees from positive field x toward positive y. At a stationary start heading is undefined.

| O6 at the scoring boundary | Recorded speed | Replay speed | Recorded heading | Replay heading | Position error |
|---|---:|---:|---:|---:|---:|
| Clip 3 frame 269, 0.5 s lead | 7.32 m/s | 1.98 m/s | 128.6° | 128.6° | 2.67 m |
| Clip 3 frame 269, 1.5 s lead | 7.32 m/s | 6.69 m/s | 128.6° | 137.2° | 3.67 m |
| Clip 5 frame 53, 0.5 s lead | 5.88 m/s | 1.98 m/s | 15.6° | 15.6° | 1.95 m |
| Clip 5 frame 53, 1.5 s lead | 5.88 m/s | 5.47 m/s | 15.6° | 10.6° | 2.00 m |

**Braking and traffic.** With 1.5 s of approach, a direct sprint and the stop request, O6 comes within 1.347 m and 0.979 m respectively. Arrival braking brings those distances down to 0.442 m and 0.310 m. Native intent also enters the 0.82 m radius. Adding the inferred bend loses clip 3 again. Neither the shorter half-second lead nor a stationary start gets O6 inside in either clip. The [solo and full-team regressions](../play/o6-approach.test.js) agree on the 1.5 s entries.

Both 1.5 s full-team starts are disputed immediately. Players 5 and 13 start 0.529 m apart on clip 3 and players 8 and 14 start 0.6395 m apart on clip 5, inside the engine's 0.64 m floor. These are tracked coordinates with unknown uncertainty. Starting one and two frames later retains both direct sprint entries. Clip 5 starts with players 9 and 10 overlapping in both checks. Clip 3 clears contact at 1.3 s lead but still has 3.910 m receiver p95 and 1.640 m transfer gap error under arrival braking.

**Same 19 receptions across all starts.** Other players keep their inferred bends, the pivot stays anchored and only the receiver changes the scored requests. Entry uses the first 10 Hz sample inside the radius. Path and gap errors include misses. Timing errors cover entries only, so the denominators differ.

| Receiver request | Entries | Mean p95 | Mean gap error | Mean timing error |
|---|---:|---:|---:|---:|
| Stationary, run with inferred bend and stop | 13 | 1.823 m | 0.700 m | 0.300 s |
| 1.5 s lead, direct sprint and stop | 15 | 1.910 m | 0.699 m | 0.407 s |
| 1.5 s lead, direct sprint and arrival braking | 18 | 2.328 m | 1.057 m | 0.406 s |
| 1.5 s lead, direct sprint and native intent | 18 | 2.504 m | 1.440 m | 0.406 s |

Each row flags contact in 14 runs. Only one reception clears contact, tracking and support checks across all four rows. Treat the comparison as a diagnostic. The lead-in changes the starting lineup and its inferred commands, so comparisons across starts cannot isolate braking.

## Continuous approaches

**Keep the 1.5 s comparison start.** Starting earlier reduces O6's position error slightly in both clips at the earliest eligible frame. Across the other receivers the effect varies, and mean error increases. The motor starts from rest at the selected recorded lineup and runs continuously. Only the initial positions and the inferred orders enter the replay.

For each reception, walk back from the scoring boundary until the holder changes or the recording begins. Compare the previous 15-frame approach with the longest available approach. First send the original 15-frame request from the earlier position, keeping its absolute target and requested speed. Then infer the approach again over the longer interval. Both are offline mock orders. Keep the 1.8 s of scored orders identical within each comparison.

[All 1,008 trials](continuous.csv) retain the twelve combinations of gait, bend and braking. Four additional rows identify receptions with no earlier stable start. Lead, limit and orderFrames use 10 Hz frames. Contact time is relative to scoring. An initial overlap means the first lineup already fails the collision screen. The later contact counts below cover runs whose first contact occurs after that initial check.

### O6 with a direct sprint and arrival braking

| Reception | Start frame | Request window | Position error at scoring start | Entry time | First contact |
|---|---:|---:|---:|---:|---|
| Clip 3 frame 287 | 254 | 1.5 s | 3.669 m | 1.8 s | Initial 5/13 |
| Clip 3 frame 287 | 247 | 1.5 s | 3.652 m | 1.8 s | 4/7 at −1.233 s |
| Clip 3 frame 287 | 247 | 2.2 s | 3.643 m | 1.8 s | None |
| Clip 5 frame 71 | 38 | 1.5 s | 2.004 m | 1.8 s | Initial 8/14 |
| Clip 5 frame 71 | 37 | 1.5 s | 1.934 m | 1.7 s | None |
| Clip 5 frame 71 | 37 | 1.6 s | 1.968 m | 1.8 s | None |

Both recordings enter at 1.7 s. Every intervening start was also tested alone and in traffic. Clip 3 starts at frames 248–251 clear contact with both requests, but O6 still enters late. Its last half-second speed reaches 6.786 m/s against 7.315 m/s recorded. Clip 5's one-frame gain disappears when the request is inferred over all 16 frames. Even the on-time run has 2.147 m path p95. These are horizontal entries only.

### Same 18 receptions with an earlier stable start

| Direct sprint and arrival braking | Mean boundary error | Mean path p95 | Mean transfer gap error | Entries | Initial overlaps | Later contacts |
|---|---:|---:|---:|---:|---:|---:|
| 1.5 s control | 0.998 m | 2.353 m | 1.093 m | 17 | 6 | 7 |
| Earliest start, original request | 2.133 m | 2.959 m | 0.969 m | 16 | 5 | 9 |
| Earliest start, longer request | 1.115 m | 2.323 m | 1.127 m | 16 | 5 | 8 |

The earlier starts lose the entry in clip 1 frame 74, a flagged tracking window. Tracking flags affect three controls and five earlier starts. Only two receptions clear all contact, tracking and support checks across the three configurations. The aggregate figures include disputed runs and cannot establish a tactical advantage.

Run `node play/check-continuous.js` and `node --test play/continuous.test.js` with the same versions and seed as the O6 approach check. The [regressions](../play/continuous.test.js) compare all 240 eligible control rows with the prior report and check the pivot boundary, contact timing and entry sensitivity.

## Run and sprint limits

**Keep the run request.** The cap accounts for part of O6's speed shortfall on clip 3. Changing the gait cannot recover the distance already lost during the approach. The [fork's gait limits](https://github.com/corrin/disc/blob/5a1853074076aaf2768f99a95d404efb41d3d00c/src/sim/move/Attributes.ts#L22-L32) give a fresh default runner 78% of 8.7 m/s in run and 100% in sprint. The [ground solver](https://github.com/corrin/disc/blob/5a1853074076aaf2768f99a95d404efb41d3d00c/src/sim/Locomotion.ts#L886-L914) limits the target speed before applying acceleration and grip constraints. These are model parameters. They do not measure either athlete's physical limits.

### O6 at the scoring boundary

Start from the earliest stable pivot and infer the requested speed from the full approach. Change only the receiver's gait before scoring. Use a direct sprint with arrival braking during scoring. The following speeds use displacement over the last half second. The separate boundarySpeed columns in the [paired results](lead-speed.csv) give instantaneous motor speed.

| Clip and lead | Recorded speed | Requested | Run | Sprint | Position error, run / sprint | Entry, run / sprint |
|---|---:|---:|---:|---:|---:|---:|
| 3, 2.2 s | 7.315 m/s | 6.943 m/s | 6.786 m/s | 6.943 m/s | 3.643 / 3.487 m | 1.8 / 1.8 s |
| 5, 1.6 s | 5.876 m/s | 5.429 m/s | 5.429 m/s | 5.429 m/s | 1.968 / 1.968 m | 1.8 / 1.8 s |

Both recordings enter at 1.7 s. On clip 3 the longer request averages over a different window from the measured speed. Sprint removes 0.157 m/s of the shortfall but still leaves 0.372 m/s. On a half-second start the request is 7.315 m/s. The isolated runner reaches only 3.733 m/s instantaneously with either gait. With the 2.2 s start and the original 15-frame request, sprint restores the recorded entry time but players 4 and 7 make contact before scoring. Exclude that result.

### One matched comparison per reception

Use the same longest stable approach and full-window request for each of 20 eligible receptions, then the same direct sprint and arrival braking. Clip 3 frame 192 and clip 5 frame 90 have less than half a second of stable possession. Only O6 on clip 3 and O10 on clip 5 frame 37 request more than the fresh run limit in this comparison.

| Lead gait | Mean starting error | Mean receiver p95 | Mean gap error | Entries |
|---|---:|---:|---:|---:|
| Run | 1.036 m | 2.298 m | 1.086 m | 18/20 |
| Sprint | 1.006 m | 2.259 m | 1.133 m | 18/20 |

Fifteen runs flag contact and five flag tracking, with overlap between the groups. Only four clear all screens. Both gaits retain three entries in that subset. O10's p95 improves from 5.199 to 4.556 m while the gap error rises from 3.290 to 4.056 m. Neither gait reaches the reception point. Using the shorter 15-frame request from that same start recovers a late entry under sprint but leaves a 4.429 m gap error.

Run `node play/check-lead-speed.js` and `node --test play/lead-speed.test.js` with the O6 comparison versions and seed. The [audit](../play/check-lead-speed.js) pairs 1,104 team and 288 solo trials across start windows and scored orders. The receiver's target and requested speed match within each pair. The unprefixed results use run during the approach. The sprint-prefixed results use sprint. The mode column describes the scored leg. Variations of one recording count as sensitivity tests. All 1,008 continuous controls reproduce the original entry, speed, position, path, gap, first contact time and support counts.

## What changed the gap

Run `npm run receivers` with the pinned disc revision in play/build.js.
[From rest](spacing.csv), the average absolute errors in metres are

| Requests | Transfer, 22 | Gap p95, 22 | Transfer, shared 20 | Gap p95, shared 20 |
|---|---:|---:|---:|---:|
| Direct | 0.639 | 1.352 | 0.662 | 1.390 |
| Both may turn | 0.720 | 1.316 | 0.761 | 1.358 |
| Cutter may turn | 0.648 | 1.360 | 0.665 | 1.326 |
| Defender may turn | 0.749 | 1.518 | 0.790 | 1.559 |

The direct vs both comparison alone retains 20 pairs after review.
Terminal error rises from 0.662 to 0.761 m and mean p95 falls from 1.390 to
1.358 m. Receiver entry error falls from 0.360 to 0.307 s on 15 shared
entries. Five never arrive. Only one of three recorded defender entries
is reproduced in that subset. The apparent improvement in curve shape
does not support a claim about separation or a defender's ability to block.

The two single-player turn checks are follow-ups. The defender cue alone
has the largest mean terminal error. Withholding a turn leaves the final
target unchanged. A bend below the cue threshold can leave two scripts
identical. The table averages each play equally. No held-out clips were used.

## Starting motion and sprint

[Lead-in](spacing-starts.csv) uses the existing half-second approach for
both players. [Sprint](spacing-sprint.csv) changes the cutter's scored
orders only. [Combined](spacing-sprint-starts.csv) does both.
Contact includes the lead-in, with negative times before scoring.
The review column covers direct and both, reviewFour covers all four
directions within that file. Neither review screen certifies legal play.

Seventeen pairs avoid warnings across all 16 combinations. With both turns,
mean absolute terminal error is 0.785 m from rest, 0.691 with lead-in,
0.772 sprinting and 0.710 combining them. Mean p95 is 1.336, 1.393,
1.359 and 1.433 m respectively. Every combination misses the same five
in that subset. Clip/frame keys are 1/74, 3/137, 3/287, 5/37 and 5/71.
The recording places each inside the radius at 1.7 s. Preserve these
failures when comparing the next motor or command. Avoid selecting a
different command per play based on the score.

## Braking

[246 trials](cutter-entry.csv) use both inferred turns. Each start crosses
run and sprint with three cutter instructions. Stop uses the upstream
formatter. Arrival requests the current gait cap with arrival taper.
Motor defaults pass the target and gait directly to Locomotion. All three
leave the defender on arrival braking. A 1.5 s start uses the same single
approach instruction inferred over the longer interval. The requested
approach speed is the average displacement rate over that interval.

Clip 5 frame 90 overlaps O10 possession, so both lead-ins are unavailable.
Clip 2 frame 25 lacks enough history for 1.5 s. This leaves 21 short and
20 long approaches. The 18 shared cases have both starts and no
tracking, contact or foot warnings in any of the twelve runs. Speed and
closest distance in this report use the 10 Hz scoring samples.

* With the half-second start, all three run instructions miss the same
  five receivers. Motor defaults also miss clip 1 frame 209.
* Sprint with arrival braking or motor defaults brings clip 3 O5 inside
  at 1.8 s versus 1.7 recorded. Both lose clip 1 frame 209 and clip 2
  frame 125.
* The longer approach also brings clip 5 O6 inside at 1.8 s with those
  sprint commands. Both retain support but still miss the two other entries.
* Across the 18 shared cases, the half-second run with a stop has
  mean receiver p95 2.02 m and terminal gap error 0.63 m. Sprint with
  arrival braking gives 2.34 m and 0.89 m. Keep the default.

To inspect the recovery in Play.html choose Clip 5 O6 at 7.1 s, With defender
and sprint cutter, Infer a turn, 1.5 s lead-in and Arrival braking.

## Team spacing

[44 runs](roster.csv) add the other twelve players to each stationary
pair. The recorded holder remains the same until transfer. Keep that
player anchored for this diagnostic because release time is unknown.
The other eleven receive their own rounded destination and, in the
turn condition, an optional inferred cue. All run through the same
pinned motor. No recorded positions after initialisation enter the motor.
The recorded paths supply offline orders and scoring references.

| Warning or difference | Direct | With turns |
|---|---:|---:|
| Pair contact | 1 | 2 |
| Team contact | 15 | 17 |
| Team shifted plant | 0 | 0 |
| Tracking flag anywhere in lineup | 2 | 2 |
| Any change in either simulated pair path | 2 | 3 |
| Clear of all warning screens | 6 | 4 |

Each column covers 22 receptions. Counts overlap. Contact includes
initial overlaps. The change column in the CSV is the maximum displacement
in metres of either member of the pair at matched 10 Hz samples. The
first contact and first shifted plant are captured at 120 Hz. Additional
players can alter the random sequence or collision processing. A changed
path alone cannot identify a physical cause.

In Receiver comparison, choose clip 1 O6 at 11.3 s, Team, Stop at target
and Infer a turn. The recorded gap is 0.64 m. O6 enters at 1.5 s with D12
alone. Adding D5 alone removes that entry. Removing D5 alone from the
full team restores it. The [regression](../play/spacing.test.js) checks
all 12 additions and all 12 removals. O6 and D12 make contact at 0.592 s.
No reliable block or catch can be inferred.

### Registration order

On disc f514a47a996b1b49c5244d908ab157a2890c1673 with default seed
0x10c05eed, registering O6, D12, D5 gives 1.51829 m final separation.
D5, O6, D12 gives 0.76079 m. Changing the order of the three commands
within each tick between these same two permutations does not change either result.
The full team gives 1.52 m with the pair registered first and 0.78 m
with ascending IDs. The paired and team replays register and process
players in ascending ID order independent of the scoring matchup.
This makes the comparison reproducible. The [pinned fork](contact.md#contact-repair) resolves the order sensitivity. Withhold rankings pending an independent contact model.
