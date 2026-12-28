# Reconstruct a recorded play from sparse decisions

**First campaign · 30 single-session milestones.** Start at the first unchecked row. The [offline board](Milestones.html) counts completed rows and copies the next brief. [Research direction](DIRECTION.md) describes the longer goal of testing strategies on grass.

**Starting evidence** — [Recorded replay](README.md) ✓. The [D5 benchmark](M01.md) misses the recorded turn. [Five of six development runs](reports/m02/README.md) ended before the second aim. Keep that configuration for regression only.

**Finish line** — [Reconstruct one recorded passage](RECONSTRUCTION.md) with 14 players and a contested pass from compact, inferred instructions. Score the motion and interactions before changing one defensive decision. The recording supplies evidence for inferring and grading decisions. The running engine gets only initial state and due instructions.

[D5 benchmark](M01.md) · [Recorded cut selection and evaluation split](CUTS.md) · [Project-wide tool audit and acceptance criteria](reports/Ultimate%20simulator%20framework%20selection.md)

**Simulator defects block conclusions.** Impossible motion, impossible throws and leaked knowledge invalidate affected results. Save the failing play, fix or replace the component and rerun dependent tests. Each decision policy receives only its own eyes, ears and memory. Use external packages for every general capability under [AGENTS.md](AGENTS.md).

## How progress counts

- One session takes one row. Extend the same drill, runner and report. Start with the smallest runnable case. No separate framework, research-only session or second demo. A row can take less than a session.
- Only tick `[x]` when the named output runs, the check has been exercised and the last column links to a durable result. Record the command, inputs, units, finding, largest uncertainty and what the next row can use. A reproducible failure that rules out a model counts as a finding. A broken implementation stays open.
- Update this file and rebuild with `python milestones.py` in the same change. The board derives the count and next task from these rows. No partial credit. Keep the 30 IDs stable. Replace scope explicitly if necessary and explain the trade in the result. Park unrelated ideas outside the campaign.
- A tick tracks delivery. Label findings **synthetic**, **observed**, **held out** or **unresolved**. If evidence is missing, say exactly which conclusion is blocked. Never relabel an assumed coefficient as measured. If a required engine capability fails, repair it before building on it.
- Every row inherits the earlier regression checks. Keep actor inputs separate from evaluation. Freeze tolerances and splits before testing. Report errors and exclusions, including failures. Do not tune on held-out examples. A second match or independent drill is required for transfer claims.

**Choosing model detail.** The milestones specify [interactions to test](DIRECTION.md#model-the-human-interaction-that-decides-the-play). Choose the representation for each interaction when the experiment needs it. Record which assumptions affect the result.

## 01–06 · Reproduce defender 05’s cuts

| Done | ID | Deliverable | One-session task | Check before ticking | Result |
|---|---|---|---|---|---|
| [x] | 01 | Benchmark defender 05 | Use M01.md and a published athlete biomechanics controller to attempt D5’s three cut decisions. | Verify initial pose and contact, isolate the recording and score the turn and path. | [Turn missed by 2.31 m at 16.2 s](M01.md) |
| [x] | 02 | Approach and braking | Follow M02.md to compare two MoCapAct controllers on D5, a square cut and a reversal. Preserve M01. | Check D5’s approach and slowing. Report both additional cases and apply the selection criteria in M02.md. | [Five of six trials stopped before the next aim](reports/m02/README.md) |
| [ ] | 03 | Reproduce the square cut | Use published tools with evidence for changes of direction and a supported moving start. Keep both commands and timing in examples/square.json. Freeze tolerances before running. | Compare the full 5.5 s against the recording using the M02 grader. Check starting velocity, approach and exit speeds, signed turn angle, timing and path error. A fall, injected velocity, future track input or missed tolerance leaves this open. | — |
| [ ] | 04 | Shared traction | Test one recorded turn against the package’s coupled ground contact model. | Check the force against the configured friction model. Rotating the drill preserves distances. | — |
| [ ] | 05 | Plant commitment | Inspect the package’s planted-foot contact in one cut. Sweep the reversal cue across one interval. | Log the first attainable change of direction. A late cue cannot rewrite an earlier impulse. | — |
| [ ] | 06 | Reversal stress test | Replay D5 across a small range of plant phases and find the earliest feasible reversal. Keep the trace with the largest error. | Halve the step with the same events. Reject excess impulse or a velocity jump. Compare the simulated reversal with the recorded one. | — |

## 07–12 · Reconstruct both teams

| Done | ID | Deliverable | One-session task | Check before ticking | Result |
|---|---|---|---|---|---|
| [ ] | 07 | Extract candidate cuts | Turn one development track into sparse cut events using sustained heading changes. Keep clips 16–20 sealed. | Compare against the three manual D5 events under the same budget. Flag discontinuities and never join IDs across clips. | — |
| [ ] | 08 | Speed uncertainty | Compare two past-only velocity windows on the same turns and export their disagreement in m/s. | Changing future samples leaves both estimates unchanged. Mark turns whose classification depends on the window. | — |
| [ ] | 09 | Braking across cuts | Replay one development speed band with the selected package and compare braking against the recorded cuts. | Report sample count, residuals and sensitivity to the velocity window. Preserve the published controller settings. | — |
| [ ] | 10 | Reconstruct both teams | Apply the extractor to all 14 players over the same 5.5 s. Run independent copies of the movement controller and overlay both teams. | Publish per-player command counts, path errors and separation errors. Flag overlaps. No track reads during simulation. | — |
| [ ] | 11 | Held-out reconstruction | Freeze extraction, command density, engine settings and tolerances. Batch score the 21 evaluation cuts in CUTS.md and one window per Ultimate clip in 16–20. | Report sports separately, including failures and exclusions. Score turns by match and angle, plus Ultimate player separation. Keep forecasts separate. | — |
| [ ] | 12 | Cutter sightlines | Test which cues a cutter can see while looking back on the run. | Move a teammate across the sightline. Show a hidden disc with the thrower still partly visible, then restore the view. Document assumptions about gaze and occlusion. | — |

## 13–18 · Put the disc on the same clock

| Done | ID | Deliverable | One-session task | Check before ticking | Result |
|---|---|---|---|---|---|
| [ ] | 13 | Disc crossing clock | Add one gravity-only 3D release to the runner. Interpolate the time and height at a vertical plane. | Match an analytic arc and detect a landing before the plane. Keep this as a numerical fixture. | — |
| [ ] | 14 | Aerodynamic trajectory | Run one flat throw with a documented lift and drag model. Use FrisPy as an independent reference. | Zero aerodynamic forces recover 13. Drag opposes air-relative velocity. Save coefficient sources and assumptions. | — |
| [ ] | 15 | Aim a throw | Infer one intended target from a development holder change. Search a small speed and pitch grid for a release toward it, then integrate freely. | Save crossing errors and sensitivity at half step. An unreachable aim must miss. State which spin and attitude effects are omitted. | — |
| [ ] | 16 | Flight evidence check | Add an importer for one timed independent throw with measured release and crossing. Compare prediction with measurement uncertainty. | Test the importer with a known arc. If no measured throw is available, ship the working comparison with a synthetic fixture and block flight validation. Never use interpolated holder changes. | — |
| [ ] | 17 | Throw around a pivot | Attempt the release from 15 at two offsets from the same pivot. | Keep the pivot fixed. Reject an unreachable release and record how the feasible offset changes the crossing. State how reach was estimated. | — |
| [ ] | 18 | Block a release | Test one timed attempt by the mark to block the disc and check the cutter’s view of the same release. | Compare a touch with a near miss at half step. Include a hidden release without contact. | — |

## 19–24 · Resolve a contested pass

| Done | ID | Deliverable | One-session task | Check before ticking | Result |
|---|---|---|---|---|---|
| [ ] | 19 | Moving reach | Sweep a bounded hand reach volume along the defender path over one disc step. Return first possible contact time. | Detect a crossing between samples and reject one just above reach. Compare at half step. | — |
| [ ] | 20 | Jump commitment | Test one package-driven jump and landing during a cut. | Full braking and full takeoff cannot occur together. No second jump before landing. Save the resulting contact window. | — |
| [ ] | 21 | Receiver control | Reuse the moving athlete for one receiver. Require a configurable control interval after first contact. | Distinguish a brief touch, sustained catch and miss. Report the assumption that changes the catch result. | — |
| [ ] | 22 | Contested outcome | Resolve the two contact timelines together for a single pass. Preserve ambiguous overlaps. | Exercise clean catch, block before contact, untouched miss and unresolved tie. Swapping actor order preserves the result. | — |
| [ ] | 23 | Legal space | Select one target ruleset and cite one applicable contact provision. Add a swept body overlap check for this drill. | Flag a recovery through the receiver for review and keep it out of clean wins. A separated control remains playable. | — |
| [ ] | 24 | Replay a possession | Extend the 14-player overlay with one inferred throw, simulated contacts and recorded holder changes on the same clock. | Compare movement, separation, arrival order and possession against the clip. Keep misses visible. Label flight between holders unverified. | — |

## 25–30 · Test a change to the recorded play

| Done | ID | Deliverable | One-session task | Check before ticking | Result |
|---|---|---|---|---|---|
| [ ] | 25 | Cutter reaction | Deliver the cutter’s sight samples with a fixed delay. Let a visible release cue trigger one adjustment to a scheduled cut. Log capture, delivery and response. | Vary a fully hidden release with other cues fixed. The cutter must keep identical actions until a difference is delivered. Removing the screen enables the response. | — |
| [ ] | 26 | Reactive recovery | Give the defender a separate delayed view of the cutter using 12 and 25. Trigger recovery at the next available plant after seeing the turn. | Reverse actor order and vary an unseen cut. Neither may change actions before a visible difference arrives. Compare defender arrival with disc crossing. | — |
| [ ] | 27 | Mock a commitment | Deliver one inferred throw or reset intent at a recorded decision estimate. Have the controller attempt it from the actual simulated stance. | Verify no anticipation, no forced release from impossible states and no assigned catch. Report timing and holder mismatch. | — |
| [ ] | 28 | Matched defences | Fork the reconstructed passage into tight coverage, a genuine opening and late recovery at three cue times. Hold the throw intent fixed. | Count every attempted release, failed release, miss, contact flag and unresolved outcome. Assigned throws cannot measure take-up. | — |
| [ ] | 29 | Challenge the shortcuts | Vary one modelling assumption about a player screening the cutter during a close pass. Keep the same initial state and intents. | Compare first visible release, cutter response and outcome. Repeat at half step. If the result reverses, identify what measurement would resolve it. | — |
| [ ] | 30 | Test a recovered play | Publish the recorded versus simulated possession scorecard and the matched late-recovery forks. Link the decisive replay. | Identify the first mismatch and whether it could reverse the result. Withhold tactical claims if the reference play fails reconstruction or relevant inputs remain unvalidated. | — |

## After 30

Stop and review the verdict before funding more scope. A robust failure can rule out this version of the tactic within the tested assumptions. A surviving candidate still needs independent movement and flight measurements, free-choice and assigned-target trials with unfamiliar players, and point value against adapting opposition. Evidence for fatigue under repeated effort is required before evaluating sustained play. Variable wind, learned tactics and full points require separate tests. Reopen the relevant assumption if it could reverse a finding.
