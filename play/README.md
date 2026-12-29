# Passing lane experiment

[Throwing motion](../Play.html#swing) compares O6's simulated swing to two CMU recordings. To refresh the sample data follow the [input instructions](../reports/swings.md#repeat-the-comparison) and run `python swings.py`, `node --test play/swing-poses.test.js`, `python -m pytest -q test_swings.py` and `npm run build`. The wrist peaks are retrospective measurements. Keep these samples out of player decisions and throw execution.

Use **Compare O6’s pivot** in [Choose a slice](../Play.html#motion) to compare the opening steps. The [pivot tests](pivot.test.js) cover the first slide, the arm clock, order timing and unsupported throws. Run `node play/check-pivot.js` and `node --test play/pivot.test.js` for [the comparison](../reports/pivot.md).

For [Measured throw](../Play.html#flight), regenerate the [marker comparison](../reports/optitrack.md) and [game forecasts](../reports/pass-predictions.md) with `python flight_lab.py` and `python game_flights.py`. Run `node --test play/flight-lab.test.js play/game-flight.test.js` before `npm run build`. The [heading check](../reports/flight-heading.md) excludes original FrisPy aerodynamic fits, forecasts and tilt. Inferred airborne states are for comparisons only.

For [Compare cuts](../Play.html#cut), use the [lane scores](../M03.md), [motion matching](../reports/m03/matching.md) and [Meta Motivo](../reports/m03/motivo.md) results. Run `node --test play/cut-cases.test.js play/cut-aim.test.js`. The build checks all 56 tracking samples against the graded median, p95 and worst miss before embedding each trace. Playback uses the scoring clock. No model weights are embedded.

For [drone passes](../reports/drone-passes.md), run `python drone_forecast.py`, `python drone_partial.py`, `python drone_replay.py` and `node --test play/drone-flight.test.js play/drone-projection.test.js` before building. Pass 4 has unevenly spaced camera exposures. Use the saved clock for both playback and scoring. All six passes have [image comparisons](../reports/drone-plates.md). Later 3D starts require paired observations. [Rim contact](../reports/rim.md) ends the airborne trajectory.

Use `node play/check-release-mark.js` to reproduce the [opening block check](../reports/release-mark.md) for all starts before each release. Test the two athletes alone and with all 14. An [interrupted step](pivot-step.js) excludes the affected pose. The comparison stops at a potential touch during the upstream catch delay. The mesh overlap test continues for diagnosis only.

For a [continuous tracking slice](../reports/slices.md), run `node play/slice.js 2_3 247 269`. Each frame includes all 14 recorded and simulated velocity vectors. Frame bounds are inclusive. Add `history - stride slice` to initialise at frame 247. The equivalent options in [Play](../Play.html#motion) are **Continue from frame zero** and **Export · 1.5 s approach**. These retrospective starts can contain later motion. Use `node play/check-slice-starts.js` and `python camera_entry.py` to reproduce the comparisons. The offline build embeds all 20 recordings and the camera check.

Run `node play/slice.js 2_5 25 29 coast - positions slice` for [all 14 runners from earlier positions](../reports/player-history.md) with no later target or holder script. Try `lastStep` for the last interval alone. For export controls, `stride3` and `stride45` give a runner who misses the requested velocity a longer approach in isolation. Compare `requestMiss` with `velocityError`, which uses the export.

For an [opening with motion](../reports/possession-windows.md#opening-motion), use `node play/slice.js 2_5 21 37 sprint 14 approach`. The half-second run-up is hypothetical. [Script extraction](slice.js) uses the recording offline. The [replay](execute-slice.js) accepts saved sparse orders, including mock pivots, and runs without the tracks. Pivots do not adjudicate catches.

For [five successive releases](../reports/possession-windows.md) run `node play/slice.js 2_5 0 153 history 14,63,80,117,132`. The release list gives one absolute frame per successive possession from the start of the clip. Use `node play/check-possession-windows.js` to check the motion and flight evidence.

In [Play](../Play.html) the default [grip angle](../reports/handoff.md) trial uses the held disc plane with an assumed exit speed and spin. Use `npm run possession -- handoff` before `npm run build` for the paired release check. The command angle trials have a discontinuity at launch. All catch draws remain under review.

Choose **O2 turns** or **O2 and D1 turn** under Routes. Keep O2 running and use **O2 stops + O7 command angle** or **Inferred defensive pace + team stops** to see the six paired results. The [receiver comparison](../reports/possession.md#receiver-approach-and-turn) uses `node play/check-bends.js`, `node play/check-lead.js` and `npm run possession -- cutter` before `npm run build`.

At the start of a movement comparison, check both upstream heads with `git -C upstream/disc ls-remote origin HEAD` and `git -C upstream/ultimate-sim ls-remote origin HEAD`. Check ancestry against the engine pins. If upstream has new commits, evaluate them in a separate checkout with any outstanding fork patches. Drop patches already included upstream. Keep the previous commit and reports available for replay.

Test engine changes on a fork before opening an upstream PR. Keep a clean control checkout and pin each candidate by commit. Run the same failing play, seeds, roster permutations and recorded approaches against both. Include the upstream locomotion, move, AI and camera checks. Record any pre-existing failures separately from regressions. Test the combined fork as well as each candidate when patches interact. Keep the current default unless the recorded comparison supports promotion.

The temporary disc pin is a fork combining [roster separation](https://github.com/gsiener/disc/pull/67) and [cut support](https://github.com/gsiener/disc/pull/71). When upstream includes both repairs, change the checkout and pins in `build.js` and `check-order.js` together. Rerun `npm run receivers`, `npm run contests`, `npm run contact-order`, `npm run possession`, `npm run possession -- approach`, `npm test` and `npm run build` before switching.

Run `npm run contact-order` with both pinned upstream sources before rebuilding the [engine comparison](../reports/contact.md). The offline replay embeds the measured scores. Compare engines selects the benchmark trio, stationary start, cutter stop and inferred turns. Changing those inputs hides the table.

Run `node play/check-lead.js` and `npm run possession -- lead` for the [defensive lead-in checks](../reports/possession.md#defensive-approach-speed). The four configurations share the scored orders. The inferred gait is a mock decision derived offline from the second before scoring.

The [catch experiment](../reports/contest.md) uses a separate replay through ground. It leaves the original first-reach runs intact. The browser embeds the trial summaries and includes the selected rows in the export. To regenerate them, also check out [Cutting Lab](../reports/motor.md) at `f7a2c193130e01f2bc6bd22e7f5e0e8cf28fcc8e` in `upstream/ultimate-sim`, then run `npm run contests` before `npm run build`.

[Player views and route experiments](../reports/curves.md) use the pinned disc animator and Three.js. The player view needs WebGL 2. Body heading and disc tracking are spectator controls. Footwork moves the eye camera forward 27 cm to clear the torso. The default replay launches from the animated grip. DiscPhysics determines the flight. Body-centre releases are invalid comparisons. Regenerate the [paired hand-release results](../reports/flight.md#hand-release) with `npm run possession -- grip` before rebuilding.

Each grounded motor must expose a positive collision radius in metres per player. A reported impact or a pair inside their combined radii at any 120 Hz tick through first reach or ground yields `Review contact`. Follow-on movement and `diagnosticReach` remain available for inspection only. [Contact review](../reports/curves.md#contact-review) shows the first pair for up to 0.4 s either side of contact. The export includes impact events and the selected pair's physics steps.

The default requests [upstream stopping at O2's target](../reports/lane.md#receiver-braking) with passive defender eligibility. Choose Arrival braking for the original comparison. The movement selector includes two O9 sprint starts at 12.5 s, a team lead-in at 12 s and comparisons starting at 13 s. The isolated O9 test mixes start times. Use the shared start to inspect a single recorded lineup.

Q2 sequence 10, frames 130–148. The first holder change identifies O2 at 14.8 s.
Before scoring, use a 0.5 m discrepancy in player location or nearest defender
gap as a warning because it consumes much of the 0.82 m standing reach.
One sample (0.1 s) is the timing warning threshold. These are diagnostic
flags only. Tracking uncertainty is unknown. Even a clean comparison cannot
validate a strategy. Freeze the 14 movement orders plus one release in
[the example](../examples/lane.json). A variation adds one D1 order.

## Run or rebuild

Open [Play.html](../Play.html) directly in a browser. Pick any of the 18 switch times to replay a defensive variation. The export includes all 18 first events and both selected runs. The embedded reference contains only the selected player observations. No network is needed. To rebuild with Node 24 from the repository root, clone the dependencies if absent and use a clean checkout at the revision below.

```sh
git clone https://github.com/gsiener/disc.git upstream/disc
git -C upstream/disc fetch https://github.com/corrin/disc.git 5a1853074076aaf2768f99a95d404efb41d3d00c
git -C upstream/disc checkout --detach 5a1853074076aaf2768f99a95d404efb41d3d00c
git clone https://github.com/jay-web-apps/ultimate-sim.git upstream/ultimate-sim
git -C upstream/ultimate-sim checkout --detach f7a2c193130e01f2bc6bd22e7f5e0e8cf28fcc8e
git clone --filter=blob:none --no-checkout https://github.com/shunsuke-iwashita/VTCS.git upstream/VTCS
git -C upstream/VTCS sparse-checkout set --no-cone '/README*' '/LICENSE*' '/data/input/UltimateTrack/'
git -C upstream/VTCS checkout
npm ci
npm test
npm run possession
npm run possession -- approach
node play/check-contest.js
npm run control
node play/check-read.js
node play/judge.js
npm run build
```

## What can change independently

| Part | Contract |
| --- | --- |
| [Source](recording.js) | Papa Parse reads tracking. Return 10 Hz frames with player positions in metres and holder identity. Only the starting frame goes to the simulator. |
| [Decisions](../examples/lane.json) | One move per change of intent. Elapsed seconds, ID, target x, target y, gait. Pass fields specify release time, holder, heading target, power, spin and throw family. The scenario names no winner. |
| [Runner](run.js) | Pass a third argument like `{...components, lineup: replacement}`. One fresh instance per run. Keep the clock at 120 Hz and samples at 10 Hz. The scripted scheduler has no sensory or reactive policy. |
| [Motion](disc.js) | `lineup(start)` returns advance, release and read. Keep body feedback in the upstream motor. Map the field x,y to Three.js x,z with vertical y. |
| [Flight](disc.js) | `release(thrower,pass,options)` returns the handoff, velocity, advance and read interfaces. The default lane run carries the plane of the held disc into still air. No trajectory correction. |
| [Interaction](disc.js) | `firstReach` returns an event or undefined. Finish disc evaluation at ground, possible release contact or first standing reach. Players continue to the end of the comparison window. |
| [Scoring](score.js) | Compare reference and output only after both exist. Keep the same IDs and clock. |
| [View](view.js) | D3 renders simulation and reference. Export includes both scenarios, frames, event times, upstream revision, default motor seed and baseline diagnostics. |

## Historical stationary control

The following results describe the original stationary start with a body-centre release. Use the [moving start](../reports/slices.md) and [grip checks](../reports/handoff.md) to inspect why these numbers cannot support a defensive decision.

The [upstream engine](https://github.com/corrin/disc/tree/5a1853074076aaf2768f99a95d404efb41d3d00c/src/sim) supplies game locomotion, stamina, separation, pivot constraints and six-degree-of-freedom flight. These are unvalidated here. The starting positions come from the clip. The motor starts stationary, facing its default direction, with default attributes and full stamina. This does not satisfy the moving-start test. The runner omits the upstream omniscient team AI. All decisions are scheduled externally. No visual, auditory or memory model, throwing arm, catch skill, foul or legal possession resolution is tested. The 0.10 s exclusion after release also prevents evaluating immediate mark blocks. This fixture covers one interior pass, with a four-second simulation limit.

| O2 order | Inferred D1 | D1 switches at 13.5 s |
| --- | --- | --- |
| Run, original | Ground 15.96 s | Review contact |
| Jog, explored after the miss | O2 reach 14.76 s | D1 reach 14.58 s |

D1 and O2 each exceed 0.5 m position error at 13.3 s in the original. At 14.8 s the nearest defender gap is 3.74 m simulated versus 2.75 m recorded. The recording locates the holder change, without an independent flight trace. The jog is a sensitivity check on this clip. Neither case establishes what a defender could perceive or whether the disc would be caught. Keep these fixtures when comparing replacement engines. Recheck the failed cases and keep the reserved clips separate.
