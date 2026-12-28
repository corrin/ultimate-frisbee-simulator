# Can a pace cue explain the replay errors?

**Release warning.** Body-centre possession results are invalid for strategy. See the [hand release comparison](flight.md#hand-release).

**Keep the champion.** A gait label helped recover paths, but made more players overlap on the longer replays. None of the 132 tracks passed under either input. M03 stays open.

[Champion paths](teams.svg) | [Challenger paths](pace-teams.svg) | [Track scores](pace-cuts.csv) | [Possession trials](pace-possession.csv)

The challenger keeps the same cue times, aims and motor. Offline, it feeds each cut's median 10 Hz ground speed to Locomotion.classify at default fresh sprint capacity (disc eddbffef, private runtime method). Only the resulting gait travels with the command. A recorded slowdown may reflect a turn or traffic, so the label is a hypothesis about intent. The clips have already informed development. This comparison measures reconstruction, with no independent evidence of better physics.

| Replay | Mean player p95 error (m) | Mean nearest opponent gap error (m) | Players flagged for contact |
|---|---:|---:|---:|
| Q2 10, 14 players | 3.841 to 3.691 | 0.919 to 0.990 | 4 to 6 |
| Q2 16-20, 70 tracks | 4.544 to 3.912 | 1.382 to 1.224 | 18 to 27 |

The 5.5 s checks omit possession. On 10 isolated Ultimate square cuts the path error fell from 4.259 to 3.440 m while mean angle error rose from 39.44 to 44.43 degrees. On nine football square cuts both improved (3.572 to 2.334 m and 20.92 to 19.50 degrees).

In the 1.8 s pass with pivot and disc, O2 matched the tag in 248/256 seeds under both inputs. The simulated gap went from 2.769 to 2.452 m against 2.746 m recorded. Across the opening and 18 alternative D1 cues, contact flags fell from 2816 to 512 of 4864 trials. Each set of 256 seeds shares movement. Alternative cues have no recorded outcome. Neither contact counts nor matching the opening tag on a different decision establish tactical success.

Run from the root with the [comparison data](teams.md) installed.

~~~powershell
python -c "from evaluate_cuts import evaluation;from infer_cuts import development;import json;print(json.dumps([*development(),*evaluation()]))" | node play/reconstruct.js pace
node play/check-possession.js pace
node --test play/pace-orders.test.js
~~~
