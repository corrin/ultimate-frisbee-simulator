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

## What changed the gap

Run `npm run receivers` with the pinned disc revision in play/build.js.
[From rest](spacing.csv), the average absolute errors in metres are

| Requests | Transfer, 22 | Gap p95, 22 | Transfer, shared 16 | Gap p95, shared 16 |
|---|---:|---:|---:|---:|
| Direct | 0.639 | 1.352 | 0.726 | 1.393 |
| Both may turn | 0.720 | 1.316 | 0.807 | 1.373 |
| Cutter may turn | 0.648 | 1.360 | 0.721 | 1.340 |
| Defender may turn | 0.749 | 1.518 | 0.858 | 1.555 |

The direct vs both comparison alone retains 17 pairs after review.
Terminal error rises from 0.685 to 0.785 m and mean p95 from 1.330 to
1.336 m. Receiver entry error falls from 0.392 to 0.342 s on 12 shared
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

Twelve pairs avoid warnings across all 16 combinations. With both turns,
mean absolute terminal error is 1.004 m from rest, 0.918 with lead-in,
0.989 sprinting and 0.926 combining them. Mean p95 is 1.561, 1.590,
1.589 and 1.627 m respectively. Every combination misses the same five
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
20 long approaches. The seven shared cases have both starts and no
tracking, contact or foot warnings in any of the twelve runs. Speed and
closest distance in this report use the 10 Hz scoring samples.

* With the half-second start, all three run instructions miss the same
  five receivers. Motor defaults also miss clip 1 frame 209.
* Sprint with arrival braking or motor defaults brings clip 3 O5 inside
  at 1.8 s versus 1.7 recorded. Both lose clip 1 frame 209 and clip 2
  frame 125 with shifted plants. These are failed executions.
* The longer approach also brings clip 5 O6 inside at 1.8 s with those
  sprint commands, but both shift a supported foot. Exclude that recovery.
* Across the seven shared cases, the half-second run with a stop has
  mean receiver p95 2.46 m and terminal gap error 0.63 m. Sprint with
  arrival braking gives 2.71 m and 0.73 m. Keep the default.

To inspect a failure in Play.html choose Clip 5 O6 at 7.1 s, With defender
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
| Team shifted plant | 18 | 21 |
| Tracking flag anywhere in lineup | 2 | 2 |
| Any change in either simulated pair path | 2 | 3 |
| Clear of all warning screens | 1 | 0 |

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
This makes the comparison reproducible. It does not repair the upstream
sensitivity. Withhold rankings pending an independent contact model.
