# Reconstruct a recorded play from sparse decisions

**Project goal** Validate autonomous 7-on-7 Ultimate against held-out recordings. Require continuous legal movement and possession, measured flight accuracy, and decisions based only on each player's own sight, hearing and memory. Report unresolved measurements and failed plays before comparing tactics.

**Build order** 24 27 28 30 12 25 26 29 13 14 15 16 17 18 19 20 21 22 23 07 08 09 10 11

**Strategy verdict withheld.** [Replay the recovery](Play.html#recovery) and [compare possession](reports/possession.md). The [held-out test](reports/teams.md) failed on all 70 Ultimate tracks and all 21 football cuts. The [physical stress test](reports/ground.md) rejected every D5 trial. [M03](M03.md) remains open. Completed rows count delivered tests, including negative findings.

**Whole-play checks** | [Cut pace comparison](reports/cut-pace.md) retained the champion. [Contact review](reports/possession.md) excludes disputed catches. [Hand release](reports/flight.md#hand-release) removes the 0.914 m jump.

- [x] [Compare the hand release across all 19 decisions](reports/possession.md#hand-release-comparison). Keep the champion. Flag catch rulings that depend on retry timing.
- [x] [Recheck sight and recovery with the disc in hand](reports/possession.md#sight-and-recovery-from-the-grip). Seeing the held disc triggers an early cut. Reject the visual challenger on path and spacing.
- [x] [Test a cut on visible flight](reports/possession.md#cutting-on-visible-flight). The size cue waits through a fake and follows a delayed throw. Keep the scripted cut on separation.
- [x] [Test held-disc false reactions across 22 approaches](reports/possession.md#held-disc-controls). The combined cue still mistakes a held disc for a release on Q2 clip 5. Keep the scripted champion.
- [x] [Compare moving starts and team braking](reports/possession.md#moving-starts-and-stopping-at-targets). Support improves across 44 approaches. Moving starts worsen O2's path. [Upstream issue 69](https://github.com/gsiener/disc/issues/69) isolates D10.
- [x] [Test stop requests only at final destinations](reports/possession.md#braking-at-bends). Reject the challenger. It loses O2's entry on clip 1 at frame 209 and still misses O6.
- [x] [Recheck D10 and the full roster](reports/possession.md#support-through-a-cut). The upstream candidate eliminates all 39 support shifts in 44 approaches with all 33 entries retained. Hand release still gives 239/256. M03 remains open.
- [x] [Isolate the O3/D10 contact](reports/possession.md#o3-and-d10). Both the pair and the full team collide at tick 314. Exclude the disputed draws.
- [x] Compare the solo routes. Both requests close the gap over 0.5 m too far by frame 131, before D10 plants.
- [x] [Compare D10's approach speed and heading](reports/possession.md#defensive-approach-speed). A jog reduces speed error but still leaves contact on the reach tick. With team braking it improves defender paths across 38 other runs. Keep the champion on O2's path and spacing.
- [x] [Separate O2's route from traffic](reports/possession.md#receiver-approach-and-turn). Turning O2 and D1 together improves their opening paths and keeps 239 matches. Inferred receiver gaits worsen entry timing across the other approaches.
- [x] [Test the paired turn across 22 receptions](reports/pairs.md#paired-turns-in-traffic). Isolated entry timing improves but transfer spacing worsens. O6 misses two clear receptions even alone. Keep the original orders.
- [x] [Compare O6's approach and braking](reports/pairs.md#o6-approach-speed). Both direct sprints reach the target late without a stop request. Across 19 receptions, more entries come with worse paths and spacing. Keep the default.
- [x] [Extend the approach to the earliest stable pivot](reports/pairs.md#continuous-approaches). O6 reaches on time in clip 5 with the original request but starts scoring 1.93 m off. Earlier starts worsen mean boundary error across 18 receptions.
- [x] [Test the approach speed cap](reports/pairs.md#run-and-sprint-limits). Sprint lets O6 reach 6.943 m/s on clip 3 but leaves a 3.49 m starting error. The matched 20-reception comparison keeps 18 entries and worsens spacing. Retain run.
- [x] [Measure acceleration against 39 near-rest departures](reports/acceleration.md). O6 is moving before the pivot. O10 has no earlier frames. Both lose over 2 m in the first half-second. Keep the motor unchanged.
- [x] [Carry all 14 players through a change of thrower](reports/slices.md). Splitting the approach reduces mean velocity error but worsens position and spacing across 16 receptions. Neither continuous reconstruction passes.
- [x] [Check slice velocity against position history](reports/slices.md#checking-movement-against-positions). Half-second orders improve velocity and position on all five development clips. Keep the reception experiment separate.
- [x] [Test the clip 5 release against footage](reports/slices.md#clip-5-release). All eight release hypotheses restore the return entry, 0.1 s early. Exact timing remains uncertain.
- [x] [Replay five consecutive releases on two recordings](reports/possession-windows.md). All 14 players carry through every boundary. Neither sequence passes the flight and contact checks.
- [x] [Reproduce a measured wobbling flight](reports/flight.md#reproducing-f2302). TDisc is closest in the late window. The launch is fitted.
- [x] [Test moving openings and pass power](reports/possession-windows.md#opening-motion). O10 starts within 0.001 m/s. The first reception and return remain unresolved.
- [x] [Project a free throw onto the visible camera arc](reports/camera-flight.md). A position match at release hides a discontinuous plate angle. Reject the handoff for tactical evaluation.
- [x] [Test an independent 100 Hz disc recording](reports/optitrack.md). The live engine ends 16–29 cm high. No candidate wins on position and pose.
- [x] [Test the measured disc centre and spin phase](reports/marker-origin.md). A 15 mm offset changes the opening velocity by up to 0.51 m/s. Two rankings reverse and every model still misses the position limit.
- [x] [Check the disc markers in the eight gaps](reports/marker-gaps.md). None pass the labelled geometry limit. The isolated frame 197 confirms the height error under all three centre assumptions.
- [x] [Carry the grip angle into flight](reports/handoff.md). The apparent O2 completion becomes a ground hit. Withhold all dependent possession results until the exit state is supported.
- [x] [Compare moving starts at 1,336 boundaries](reports/slices.md). Inspect and export all 14 vectors in any recorded window. Keep prior contact and source-velocity uncertainty visible.
- [x] [Check the timing of each player's velocity across 5,508 windows](reports/stride-clock.md). Five exported samples reduce half-second errors on every clip. Treat all three starts as retrospective.
- [x] [Start from positions available at the slice boundary](reports/player-history.md). Test the requested and achieved velocities against both recordings, withhold later targets in free runs and flag unresolved sprints and contact changes.
- [x] [Replay all 64 Nagoya possessions at 15 Hz](reports/player-history.md#nagoya-in-the-player). Keep the native field and frame numbers. Check 14 moving starts per opening and omit the 93 frames of disputed reference velocities from scoring.
- [x] [Check D10's apparent reversal against the camera](reports/d10-camera.md). Free runs take no future targets. Changing both start position and velocity reduces the later cap gap on one disputed run. Withhold contact conclusions.
- [x] [Let all 14 players react to a flying disc](reports/read-pass.md) through their own delayed views. Discard the initial comparisons because the opening pose and one-pixel changes affect pursuit.
- [x] [Measure O6's airborne pass against its shadow](reports/shadow-pass.md). Over 30 unused frames the forehand's position RMS is 0.42 m versus 4.39 m from the disc alone. Its 3.28 m miss at the reception still blocks possession.
- [x] [Compare O10’s start and apparent reach across nine calibrations](reports/receiver-shadow.md). Three candidate shadows leave the catch unresolved. D8 and O14 intersect before the first decision in all 232 runs.
- [x] [Compare earlier starts and O10’s shoulder checks](reports/early-look.md). Only the frame 18 trials reach a decision before contact. The isolated right glance depends on the simulation rate.
- [x] [Request a jump without giving O10 the disc location](reports/receiver-jump.md). All 32 full-team plays stop before the request. Keep the isolated jump and landing checks separate.
- [x] [Start a flying disc at 33 instants across four passes](reports/airborne-slices.md). Of 462 player velocities, 461 match their request within 0.01 m/s. Only two instants reach the cutoff with every response, rate and fitted flight. [Watch the replay](reports/in-flight.mp4).
- [x] [Inspect the posed surfaces at a stop](reports/body-clearance.md). O6 can touch the rim without establishing possession. Off-disc contact invalidates the frame 25 tactical comparisons.
- [x] [Check for a block during release](reports/release-mark.md). At 1.442 s the first forehand enters D5's reach. Continuing it through the defender invalidates the pass.
- [x] [Align ten passes to the two camera clocks](reports/pass-clock.md). Keep ambiguous releases and disputed positions out of possession labels.
- [x] [Check the release presets against observed throws](reports/release-limits.md). Both skilled groups' mean forehand spin exceeds the command range.
- [x] [Rotate the same throw in still air](reports/flight-heading.md). Exclude original FrisPy aerodynamic predictions and fits. The other engines preserve the trajectory.
- [x] [Forecast the unseen part of four passes](reports/pass-predictions.md). Test the velocity at the start of each airborne slice. Apparent throw type depends on the speed range.
- [x] [Move O6 around D5 with a planted pivot](reports/pivot.md). Reversing at 0.7 s improves O6's path. The animation loses the planted foot and the throw fails review.
- [x] [Check the mark after an interrupted step](reports/release-mark.md). A 44 cm snap in D5's animation invalidates body contact on the opening run. The isolated pair changes verdict with the slice boundary.
- [x] [Compare O6 and O7 with recorded throws](reports/swings.md). O6's square backhand wrist drops from 15.18 m/s to 0.01 m/s at the cue. O7's elbow stops extending before release at both powers and all three sample rates. Keep throw execution open.
- [x] [Compare 14 U9 and eight D5 trials](Play.html#cut). [Motion matching](reports/m03/matching.md) misses U9's path before the change of aim. [HumEnv](reports/m03/motivo.md) stays upright but misses the turn. Keep M03 open.
- [x] [Predict the second half of four drone passes](reports/drone-passes.md). TDisc gives smaller plate errors on the three short transfer passes with its own launches. Its selected long pass hits the ground before the last exposure.
- [x] [Stop a pass when the rim reaches grass](reports/rim.md). Reject seven openings through the ground, incomplete camera fits and catches on the touchdown tick.
- [x] [Forecast all six drone passes from the plate with one shadow or none](reports/drone-plates.md). On pass 2 the two image-only heights differ by over 20 m. Withhold 3D conclusions from those estimates.
- [ ] Check multiple regulation discs with known marker offsets and measured releases. Separate release uncertainty from flight error. Recover the first pass at the recorded time and site without contact before scoring the return.

## Validation campaign

**First campaign · 30 single-session milestones.** Take the first open build item, then the first open numbered row. The [offline board](Milestones.html) counts completed rows and copies the next brief. [Research direction](DIRECTION.md) describes the longer goal of testing strategies on grass.

**Starting evidence** — [Recorded replay](README.md) ✓. The [D5 benchmark](M01.md) ends before the turn. In [six supported development runs](reports/m02/README.md) all four Ultimate attempts end early and both football trials turn the wrong way. Keep that configuration for regression only.

**Finish line** — [Reconstruct one recorded passage](RECONSTRUCTION.md) with 14 players and a contested pass from compact, inferred instructions. Score the motion and interactions before changing one defensive decision. The recording supplies evidence for inferring and grading decisions. The running engine gets only initial state and due instructions.

[D5 benchmark](M01.md) · [Recorded cut selection and evaluation split](CUTS.md) · [Project-wide tool audit and acceptance criteria](reports/Ultimate%20simulator%20framework%20selection.md)

[M03 research and failed trials](M03.md) · Both MoCapAct controllers fell. [AMP in Newton](reports/m03/amp.md) falls even on a straight control. [31 Motion VAE approaches](reports/m03/mvae.md) miss the path. The [camera check and native pace trials](M03.md#does-the-initial-velocity-explain-the-missed-turn) expose a disputed entry velocity and persistent overshoot.

**Simulator defects block conclusions.** Impossible motion, impossible throws and leaked knowledge invalidate affected results. Save the failing play, fix or replace the component and rerun dependent tests. Each decision policy receives only its own eyes, ears and memory. Use external packages for every general capability under [AGENTS.md](AGENTS.md).

## How progress counts

- Use each row as a checkpoint and continue through the build order. Extend the same drill, runner and report. Start with the smallest runnable case. No separate framework, research-only session or second demo. Stop at unresolved dependencies for the affected result.
- Only tick `[x]` when the named output runs, the check has been exercised and the last column links to a durable result. Record the command, inputs, units, finding, largest uncertainty and what the next row can use. A reproducible failure that rules out a model counts as a finding. A broken implementation stays open.
- Update this file and rebuild with `python milestones.py` in the same change. The board derives the count and next task from these rows. No partial credit. Keep the 30 IDs stable. Replace scope explicitly if necessary and explain the trade in the result. Park unrelated ideas outside the campaign.
- A tick tracks delivery. Label findings **synthetic**, **observed**, **held out** or **unresolved**. If evidence is missing, say exactly which conclusion is blocked. Never relabel an assumed coefficient as measured. If a required engine capability fails, repair it before building on it.
- Every row inherits the earlier regression checks. Keep actor inputs separate from evaluation. Freeze tolerances and splits before testing. Report errors and exclusions, including failures. Do not tune on held-out examples. A second match or independent drill is required for transfer claims.

**Choosing model detail.** The milestones specify [interactions to test](DIRECTION.md#model-the-human-interaction-that-decides-the-play). Choose the representation for each interaction when the experiment needs it. Record which assumptions affect the result.

## 01–06 · Reproduce defender 05’s cuts

| Done | ID | Deliverable | One-session task | Check before ticking | Result |
|---|---|---|---|---|---|
| [x] | 01 | Benchmark defender 05 | Use M01.md and a published athlete biomechanics controller to attempt D5’s three cut decisions. | Verify initial pose and contact, isolate the recording and score the turn and path. | [Fall at 1.38 s before the turn](M01.md) |
| [x] | 02 | Approach and braking | Follow M02.md to compare two MoCapAct controllers on D5, a square cut and a reversal. Preserve M01. | Check D5’s approach and slowing. Report both additional cases and apply the selection criteria in M02.md. | [Four falls and two wrong turns](reports/m02/README.md) |
| [ ] | 03 | Reproduce the square cut | Use published tools with evidence for changes of direction and a supported moving start. Keep both commands and timing in examples/square.json. Freeze tolerances before running. | Compare the full 5.5 s against the recording using the M02 grader. Check starting velocity, approach and exit speeds, signed turn angle, timing and path error. A fall, injected velocity, future track input or missed tolerance leaves this open. | [Failed trials](M03.md) |
| [x] | 04 | Shared traction | Test one recorded turn against the package’s coupled ground contact model. | Check the force against the configured friction model. Rotating the drill preserves distances. | [Coupled ground forces](reports/ground.md) |
| [x] | 05 | Plant commitment | Inspect the package’s planted-foot contact in one cut. Sweep the reversal cue across one interval. | Log the first attainable change of direction. A late cue cannot rewrite an earlier impulse. | [Cue and plant sweep](reports/ground.md) |
| [x] | 06 | Reversal stress test | Replay D5 across a small range of plant phases and find the earliest feasible reversal. Keep the trace with the largest error. | Halve the step with the same events. Reject excess impulse or a velocity jump. Compare the simulated reversal with the recorded one. | [D5 stress failures](reports/ground.md) |

## 07–12 · Reconstruct both teams

| Done | ID | Deliverable | One-session task | Check before ticking | Result |
|---|---|---|---|---|---|
| [x] | 07 | Extract candidate cuts | Turn one development track into sparse cut events using sustained heading changes. Keep clips 16–20 sealed. | Compare against the three manual D5 events under the same budget. Flag discontinuities and never join IDs across clips. | [Sparse cut comparison](reports/teams.md) |
| [x] | 08 | Speed uncertainty | Compare two past-only velocity windows on the same turns and export their disagreement in m/s. | Changing future samples leaves both estimates unchanged. Mark turns whose classification depends on the window. | [Window sensitivity](reports/teams.md) |
| [x] | 09 | Braking across cuts | Replay one development speed band with the selected package and compare braking against the recorded cuts. | Report sample count, residuals and sensitivity to the velocity window. Preserve the published controller settings. | [Braking comparison](reports/teams.md) |
| [x] | 10 | Reconstruct both teams | Apply the extractor to all 14 players over the same 5.5 s. Run independent copies of the movement controller and overlay both teams. | Publish per-player command counts, path errors and separation errors. Flag overlaps. No track reads during simulation. | [Both-team overlay](reports/teams.md) |
| [x] | 11 | Held-out reconstruction | Freeze extraction, command density, engine settings and tolerances. Batch score the 21 evaluation cuts in CUTS.md and one window per Ultimate clip in 16–20. | Report sports separately, including failures and exclusions. Score turns by match and angle, plus Ultimate player separation. Keep forecasts separate. | [Held-out reconstruction](reports/teams.md) |
| [x] | 12 | Cutter sightlines | Test which cues a cutter can see while looking back on the run. | Move a teammate across the sightline. Show a hidden disc with the thrower still partly visible, then restore the view. Document assumptions about gaze and occlusion. | [Cutter sightlines](reports/possession.md) |

## 13–18 · Put the disc on the same clock

| Done | ID | Deliverable | One-session task | Check before ticking | Result |
|---|---|---|---|---|---|
| [x] | 13 | Disc crossing clock | Add one gravity-only 3D release to the runner. Interpolate the time and height at a vertical plane. | Match an analytic arc and detect a landing before the plane. Keep this as a numerical fixture. | [Gravity clock](reports/flight.md) |
| [x] | 14 | Aerodynamic trajectory | Run one flat throw with a documented lift and drag model. Use TDisc as an independent reference. | Zero aerodynamic forces recover 13. Drag opposes air-relative velocity. Save coefficient sources and assumptions. | [Disc model comparison](reports/flight.md) |
| [x] | 15 | Aim a throw | Infer one intended target from a development holder change. Search a small speed and pitch grid for a release toward it, then integrate freely. | Save crossing errors and sensitivity at half step. An unreachable aim must miss. State which spin and attitude effects are omitted. | [Aim and transfer](reports/flight.md) |
| [x] | 16 | Flight evidence check | Add an importer for one timed independent throw with measured release and crossing. Compare prediction with measurement uncertainty. | Test the importer with a known arc. If no measured throw is available, ship the working comparison with a synthetic fixture and block flight validation. Never use interpolated holder changes. | [Flight evidence check](reports/flight.md) |
| [x] | 17 | Throw around a pivot | Attempt the release from 15 at two offsets from the same pivot. | Keep the pivot fixed. Reject an unreachable release and record how the feasible offset changes the crossing. State how reach was estimated. | [Release offsets](reports/possession.md) |
| [x] | 18 | Block a release | Test one timed attempt by the mark to block the disc and check the cutter’s view of the same release. | Compare a touch with a near miss at half step. Include a hidden release without contact. | [Timed mark](reports/possession.md) |

## 19–24 · Resolve a contested pass

| Done | ID | Deliverable | One-session task | Check before ticking | Result |
|---|---|---|---|---|---|
| [x] | 19 | Moving reach | Sweep a bounded hand reach volume along the defender path over one disc step. Return first possible contact time. | Detect a crossing between samples and reject one just above reach. Compare at half step. | [Moving hand](reports/possession.md) |
| [x] | 20 | Jump commitment | Test one package-driven jump and landing during a cut. | Full braking and full takeoff cannot occur together. No second jump or steering thrust before landing. Save the resulting contact window. | [Jump commitment](reports/possession.md#m20-to-m23--who-controls-the-disc) |
| [x] | 21 | Receiver control | Reuse the moving athlete for one receiver. Require a configurable control interval after first contact. | Distinguish a brief touch, sustained catch and miss. Report the assumption that changes the catch result. | [Control interval](reports/possession.md) |
| [x] | 22 | Contested outcome | Resolve the two contact timelines together for a single pass. Preserve ambiguous overlaps. | Exercise clean catch, block before contact, untouched miss and unresolved tie. Swapping actor order preserves the result. | [Contested passage](reports/possession.md) |
| [x] | 23 | Legal space | Select one target ruleset and cite one applicable contact provision. Add a swept body overlap check for this drill. | Flag a recovery through the receiver for review and keep it out of clean wins. A separated control remains playable. | [Legal space](reports/possession.md) |
| [x] | 24 | Replay a possession | Extend the 14-player overlay with one inferred throw, simulated contacts and recorded holder changes on the same clock. | Compare movement, separation, arrival order and possession against the clip. Keep misses visible. Label flight between holders unverified. | [Possession comparison](reports/possession.md) |

## 25–30 · Test a change to the recorded play

| Done | ID | Deliverable | One-session task | Check before ticking | Result |
|---|---|---|---|---|---|
| [x] | 25 | Cutter reaction | Deliver the cutter’s sight samples with a fixed delay. Let a visible release cue trigger one adjustment to a scheduled cut. Log capture, delivery and response. | Vary a fully hidden release with other cues fixed. The cutter must keep identical actions until a difference is delivered. Removing the screen enables the response. | [Delayed cut](reports/possession.md) |
| [x] | 26 | Reactive recovery | Give the defender a separate delayed view of the cutter using 12 and 25. Trigger recovery at the next available plant after seeing the turn. | Reverse actor order and vary an unseen cut. Neither may change actions before a visible difference arrives. Compare defender arrival with disc crossing. | [Reactive recovery](reports/possession.md) |
| [x] | 27 | Mock a commitment | Deliver one inferred throw or reset intent at a recorded decision estimate. Have the controller attempt it from the actual simulated stance. | Verify no anticipation, no forced release from impossible states and no assigned catch. Report timing and holder mismatch. | [Pivot and release checks](reports/possession.md) |
| [x] | 28 | Matched defences | Fork the reconstructed passage into tight coverage, a genuine opening and late recovery at three cue times. Hold the throw intent fixed. | Count every attempted release, failed release, miss, contact flag and unresolved outcome. Assigned throws cannot measure take-up. | [Matched defence counts](reports/possession.md) |
| [x] | 29 | Challenge the shortcuts | Vary one modelling assumption about a player screening the cutter during a close pass. Keep the same initial state and intents. | Compare first visible release, cutter response and outcome. Repeat at half step. If the result reverses, identify what measurement would resolve it. | [Screen and timestep comparison](reports/possession.md) |
| [x] | 30 | Test a recovered play | Publish the recorded versus simulated possession scorecard and the matched late-recovery forks. Link the decisive replay. | Identify the first mismatch and whether it could reverse the result. Withhold tactical claims if the reference play fails reconstruction or relevant inputs remain unvalidated. | [Recovered play verdict](reports/possession.md) |

## After 30

Stop and review the verdict before funding more scope. A robust failure can rule out this version of the tactic within the tested assumptions. A surviving candidate still needs independent movement and flight measurements, free-choice and assigned-target trials with unfamiliar players, and point value against adapting opposition. Evidence for fatigue under repeated effort is required before evaluating sustained play. Variable wind, learned tactics and full points require separate tests. Reopen the relevant assumption if it could reverse a finding.

## Experiment history

- [Run a 14-player passage offline](Play.html) from a starting lineup and [sparse decisions](examples/lane.json).
- [Compare player errors, defender separation and first reach](play/score.js) against the recording.
- [Change D1’s commitment time](play/view.js), test O2’s pace and export paired runs.
- [Exercise replacement components and preserve the failed reconstruction](play/lane.test.js).
- [Test upstream arrival braking](reports/lane.md) against the original 14 paths and transfer.
- [Compare a one-second running start](examples/lead-in.json). Keep it experimental because D1 and O2 regress.
- [Restrict passive defense](play/lane.test.js) and rerun all 18 switch times.
- [Screen fresh football cuts](examples/football-cuts.csv) and [compare braking on both matches](reports/football-cuts.csv). Nine improve and three regress.
- [Measure exit direction and pace on all 12 cuts](reports/football-cuts.csv). Ten simulated exits are too fast. Jog improves ten paths in a follow-up sensitivity test.
- [Check run-speed changes of direction](reports/football-cuts.csv). No pair matches both entry speed and signed turn within the M03 limits.
- [Compare cut workload and stamina](reports/cut-load.csv) with Floodlight. Stamina penalties never activate in the fresh drills.
- [Compare matched entry speeds and turns](reports/turns.md) on 27 Ultimate and 12 football cuts. Thirteen of 23 matched Ultimate exits are too fast.
- [Test repeated cuts](reports/repeats.csv) and [check shuttle recovery](reports/shuttle.csv). Six identical times fail to reproduce the published slowdown.
- [Sprint splits](reports/sprints.csv). Early segments are fast against the combined soccer sample. Final segment falls inside its screening range.
- [Matched stopping](reports/stops.csv). The default athlete stops in 1.64 m versus 3.70 m in the study. Backpedal sensitivity fails too.
- [Independent cut check](reports/independent.csv) on two additional SkillCorner games. Six misses and one unresolved. The M11 reserve remains untouched.
- [Engine decision](reports/engine.md). Retain the current motor for comparisons only. Block tactical rankings.
- [Evaluate trackeR recovery](reports/shuttle-capacity.csv). Capacity carries over between shuttles. No speed prediction, so it cannot replace performance fatigue.
- [Separate solo and paired drill evidence](reports/sidesteps.svg). Within-athlete comparisons show a pace difference without identifying its cause.
- [Benchmark five upstream alternatives](reports/motor.md) on fresh sprint and braking gates. Cutting Lab passes the sprint screen but fails cuts and repeated efforts. Keep tactical rankings blocked.
- [Replay 27 recorded cuts](Cuts.html) and [compare planned and reactive turns](reports/motor.md#planned-turns). Planning helps Cutting Lab, but its best mean path error remains 1.51 m. Retain the baseline.
- [Test planned routes on 12 DFL cuts](reports/motor.md#football-transfer). Neither pace setting passes a complete cut. Holding pace worsens path errors in both matches. Keep planned turns out of the passing lane.
- [Test MetaboliSim's supplied athlete on six shuttles and fresh controls](reports/energy.md). Energy-limited mode never slows these runs. Maximum effort ignores rest. Fatigue remains unverified.
- [Run Google Research Football under direct control](reports/grf.md). Plausible 40 m time, excessively fast start, no matched braking speed and no repeated sprint slowdown. Keep the baseline.
- [Test O9’s earlier sprint](reports/lane.md#o9-sprint-start). The isolated p95 error falls from 5.52 to 2.92 m. Neither shared start preserves the D1 and O2 paths. Keep the original replay.
- [Check O9 against source footage](reports/ufa.md). Two receptions support the clock. The distance remains unverified. Two of 27 development cuts have review flags and all scores are preserved.
- [Compare 27 cuts with the 25 unflagged cases](reports/curves.md). The exit speed error ranking holds on shared matches.
- [Inspect all 14 routes and player views](Play.html). Extra directions reduce bend error but worsen the defender gap. Keep the original orders.
- [Screen body contact on all 18 D1 switches](reports/lane-spacing.csv). Eight outcomes need review. Test a sprint directly at the thrower.
- [Check eight contact cases](reports/curves.md#contact-review). Six pre-release runs miss the pick criteria. Two later impacts meet the receiving-foul threshold conditional on a failed catch. All eight remain unresolved.
- [Run the upstream catch contest](reports/contest.md) on the original play and 18 D1 switches. Distinguish catches, blocks, drops and call remedies. Keep all eight contact cases unresolved.
- [Test repeated attempts](reports/contest.md#retry-timing) with identical paths and seeds. Changing only retry timing changes 34 of 256 outcomes at the 13.8 s switch.
- [Compare a single attempt per player](reports/contest.md#single-attempt-comparison) with Cutting Lab on five passes. Its 20 Hz result depends on clock alignment. Neither model clears the strategy screen.
- [Test U9 from a moving start](M03.md#lane-motor-result) across one full stride. All 92 paths miss the square cut. M03 remains open.
- [Check hard plants on the original pass and 18 switches](reports/lane-hard-plants.csv). The fork eliminates O2's 19.6 cm shift.
- [Test the upstream stop-at-target instruction for O2](reports/settle.csv). The original play has no same-foot shift, preserves reach timing and improves O2's p95 error and the defender gap. Eleven cover variants require contact review.
- [Test braking on 23 more receptions](reports/lane.md#receiver-braking). Eleven paths improve, twelve tie. Clip 5 ties, so keep the stop assumption specific to O2.
- [Compare a half-second approach on 22 eligible plays](reports/reception-starts.csv). Mean entry error is 1.02 m. Stopping runs improve on seven paths but aggregate error rises.
- [Inspect the 23 solo receivers](Play.html) with both braking requests and all eligible starts.
- [Test a single inferred turn](reports/lane.md#receiver-curves) on the same 23 starts. Both braking choices improve mean bend error and mean p95 without extra same-foot shifts.
- [Audit all 23 approaches](reports/receiver-audit.csv). Clip 2 O5 is the only flagged receiver. On the other 22 paths the turn still improves mean p95 and bend error.
- [Run 22 paired receptions](reports/pairs.md). Turning both players increases transfer gap error on the 20 pairs clear of warnings in both variants.
- [Isolate each turn](reports/spacing.csv). The defender cue alone produces the largest mean error on the 20 shared pairs.
- [Cross sprint and moving starts](reports/pairs.md#starting-motion-and-sprint). Five misses persist across all 16 settings.
- [Test three braking requests](reports/pairs.md#braking). Sprint with arrival braking recovers clip 3 O5 but loses two other entries.
- [Test a longer approach](reports/cutter-entry.csv). Clip 5 O6 enters the radius without a support shift. Exclude lead-ins that overlap possession.
- [Compare 44 team approaches](reports/pairs.md#team-spacing). Six direct runs and four turn runs clear the review checks.
- [Isolate D5 in the O6 miss](play/spacing.test.js). Registration order changes the three-player gap by 0.76 m with identical commands.
- [Compare the Cutting Lab challenger with disc](reports/contact.md). Both fail the three-player order check. The challenger wins 12 of 22 spacing comparisons but misses three more entries.
- [Challenge with hard contact alone](reports/contact.md#hard-contact-only). Three registrations reach and three miss with the same commands. Reject the challenger.
- [Transfer braking between engines](reports/contact.md#combined-arrival). Test native stop requests and Cutting Lab speed requests with the disc motor.
- [Check combined defense on 44 team runs](reports/combined-roster.csv). Mean player p95 falls in 42 runs. 18 of 22 turning trials still require review.
- [Grade combined braking on the 92 locked U9 entries](M03.md#combined-braking-challenger). P95 falls to 3.81 m. Neither engine passes. Both retain support in all 24 same-foot cases.
- [Compare the champion with five challengers in the replay](Play.html). Show registration spread, missed entries and paired wins for matching commands.
- [Check heading and speed on every U9 tick](M03.md#combined-heading-challenger). No support shifts and turn within tolerance, but the path and speed fail.
- [Check U9 against earlier cap images and shadows](reports/m03/cap-entry.md). Three positions give the smallest image velocity error in all 102 comparisons. A large mismatch precedes the cut and leaves its true starting state unresolved.
- [Reconstruct U9’s turn and the pass to O14 in two cameras](reports/m03/stereo.md). The cap and track turn at the same x. The first usable depth measurement arrives after the slice starts.
- [Transfer combined heading to trios and full teams](reports/contact.md#heading-transfer). Defense wins 13, loses five and ties four. O6 enters on only three registrations.
- [Isolate O6 and D12 at tick 26](play/o6-contact.test.js). The upstream personal-space pass sends the same receiver in opposite directions.
- [Test combined defense on the original O2 pass](reports/contact.md#passing-lane). Seven D1 switches change under reversal. Withhold their catch counts in the replay and export.
- [Repair contact order in disc](reports/contact.md#contact-repair). The two-body corrections match, all six trio registrations agree and all 18 D1 switches survive reversal. [Upstream PR 67](https://github.com/gsiener/disc/pull/67) is pending.
- [Measure help defense and screen 18 O6 approaches](reports/contact.md#help-defense). Nearest coverage changes 13 of 154 comparisons. The on-time approach leaves both defenders over a metre too far away.
- [Use one athlete renderer for player view and video](reports/arms.md). Measure six run and sprint recordings on the same rig. The live animator overextends elbows in the 4 to 5 m/s band.
- [Test motion matching on all 13 off-disc players](reports/arms.md#matching-the-passing-lane). Reject both native queries and the combination with lane toe and hip positions. Every challenger worsens path error.
- [Synchronize captured elbow bend to running stride](reports/arms.md#running-comparison). Mean elbow percentile error falls from 21.7 to 12.5 degrees at 4 to 5 m/s. [Watch O9](reports/stride-comparison.mp4).
- [Isolate O11's hand jump](reports/arms.md#o11-stop) with just the pivot and one jog command. Both render settings reproduce it.
- [Reduce the displayed hand jump while stopping](reports/arms.md#stop-comparison). O11's peak falls from 468 to 85 mm per tick in the full play. Low-speed elbow error worsens by 1.6 degrees.
- [Compare startup motion across 26 hands](reports/arms.md#first-stride). Reject shoulder carry into the first stride on low-speed arm lift.
- [Check both crossings against camera footage](reports/contact.md#d5-crossing). A wider D5 route restores O6 entry but misses timing and still requires contact review. [Replay the decision](Play.html#crossingCase).
- [ ] Recheck [upstream #68](https://github.com/gsiener/disc/issues/68) and verify hand motion through starts, cuts, stops and throws. Withhold reach and block conclusions.
- [Test first-leg pace across all 22 receptions](reports/contact.md#pace-into-the-cut). Reject the best average spacing result because it loses two O12 entries and still misses O6.
- [Check recorded clearance before judging simulated contact](reports/contact.md#recorded-clearance). Flag six samples in two trios and repeat the pace verdict on the remaining 18 unflagged plays.
- [ ] Resolve the O6/D5 clearance discrepancy with independent tracking or measured body geometry before requiring exact replay. Resolve the O6 entry miss with D5 present. Keep the 0.640 m recorded gap, 1.6 s entry and contact and support checks together. Compare all 22 receptions before promotion.
- [ ] Reproduce the recorded play within measured uncertainty, including legal possession. O2's gap error is 0.023 m on this play but the path misses by 0.95 m at p95. Tactical conclusions remain blocked.
