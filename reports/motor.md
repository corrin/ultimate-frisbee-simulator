# Alternative motor benchmark

**Keep the baseline for regression only.** None of the five replacements qualifies for deciding whether a defender can close a throwing lane.

## Planned turns

[Replay 27 Ultimate cuts](../Cuts.html) · [108 runs](lab-routes.csv)

Cutting Lab's planned runner gets one route at the start with the rounded approach speed, a bend after three seconds and the rounded exit heading. Its upstream clock planner receives a 40 m directional target along each leg, with the second leg relative to the projected corner. The reactive runner gets the exit heading at the bend. Neither receives recorded positions. The original test releases the pace request at the bend. Maintaining pace is a separate sensitivity check. The actual player's intent is unknown.

| Pace | Lab runner | Entry and angle matched | Exit also within 0.5 m/s | Paired exit error | Mean path gap across all 27 |
|---|---|---:|---:|---:|---:|
| Release | Reactive | 16 | 2 | 1.52 m/s | 2.11 m |
| Release | Planned | 16 | 4 | 0.95 m/s | 1.59 m |
| Maintain | Reactive | 19 | 7 | 1.27 m/s | 2.08 m |
| Maintain | Planned | 22 | 12 | 0.83 m/s | 1.51 m |

Paired errors use the 16 and 19 cuts respectively where both Lab variants matched. For planned runs, timing was unresolved on 11 of 16 and 12 of 22 matches respectively. Only one released and three maintained attempts passed entry, angle, exit and the 0.1 s timing screen together.

Against the baseline, planned runs with released pace reduced mean absolute exit error from 1.24 to 0.95 m/s on 16 common matches. Holding pace gave 0.82 for baseline and 0.87 m/s for planned on 22 common matches.

For a separate path check, align position at −0.8 s and heading over the entry window, then average horizontal separation every 0.1 s from the bend through +1.5 s. The baseline averaged 1.63 m released and 1.54 m maintained. Planning beat it on just 14 and 12 of 27 paths respectively. A few centimetres of mean improvement on development clips cannot justify switching the game engine. The alignment is for scoring and display only. Run `node play/cutting-lab.js` to regenerate the replay and scores.

## Football transfer

[Replay cuts 28–39](../Cuts.html) · [48 runs](lab-football-routes.csv) · [Match summaries](lab-transfer.csv)

The same commands and scoring windows apply to six development cuts per DFL match. All six contribute to each mean position gap. Exit-speed errors use only cuts where both the baseline and planned runner matched the entry speed and turn angle. The reserved games remain untouched.

| Match | Pace | Baseline gap | Reactive gap | Planned gap | Paths better than baseline | Paired cuts | Baseline / planned exit error | Unresolved planned timing |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| J03WMX | Release | 1.35 m | 1.70 m | 1.32 m | 2/6 | 2 | 1.02 / 0.29 m/s | 2/6 |
| J03WN1 | Release | 1.89 m | 1.95 m | 1.82 m | 3/6 | 3 | 1.88 / 1.21 m/s | 2/6 |
| J03WMX | Maintain | 1.01 m | 1.54 m | 1.18 m | 1/6 | 4 | 0.42 / 0.52 m/s | 2/6 |
| J03WN1 | Maintain | 1.15 m | 1.52 m | 1.36 m | 1/6 | 6 | 0.71 / 0.49 m/s | 2/6 |

Releasing pace reduced average position error by 3–7 cm, with gains on five of twelve paths. Holding pace worsened ten paths. In the latter condition all eight measurable planned turns took 0.1–0.4 s less than recorded through the middle half of the turn. Four reversals had unresolved timing. Across both conditions zero planned runs passed entry, angle, exit speed and timing together. Keep the passing lane unchanged. These inferred orders cannot identify whether the discrepancy comes from the motor or the chosen route.

## Sprint and braking comparison

![Sprint timing and distance beyond the braking line](motors.svg)

## Cutting Lab

The default cutter ran [40 m in 5.93 s](lab-sprints.csv), close to the 5.91 s median across 149 soccer tests. All four cumulative times and segment speeds were inside the combined middle 80%. The baseline ran 5.38 s.

At 6.31 m/s it travelled [2.51 m past the braking line](lab-stops.csv), compared with 1.64 m for the baseline and 3.70 m in the study. It dropped below 0.1 m/s after 0.89 s and never reached exact zero in the trial. The chart uses its final displacement at 12 s. The study used first backward hip movement. The paced 20 m took 3.72 s against 3.42 s unrestricted, outside the study's 5% allowance. These are screening distances with different endpoints.

The [46 cut attempts](lab-cuts.csv) use the [existing sparse orders and tolerances](turns.md). Compare mean absolute exit-speed error only where both engines matched entry speed and turn angle. The unpaced exit uses each engine's own default. Differences include how that command is interpreted.

| Recording | Attempts | Baseline matches | Both match | Baseline error | Lab error | Lab misses over 0.5 m/s among pairs |
|---|---:|---:|---:|---:|---:|---:|
| Ultimate | 27 | 23 | 16 | 1.24 m/s | 1.52 m/s | 14 |
| DFL football | 12 | 11 | 3 | 1.90 m/s | 1.03 m/s | 1 |
| SkillCorner football | 7 | 7 | 5 | 0.97 m/s | 1.10 m/s | 3 |

All Lab matches also matched the baseline criteria. Of the 16 Ultimate pairs, nine were too slow and five too fast by over 0.5 m/s. Only five had resolvable timing in both recording and Lab. Blank timing means unresolved. SkillCorner is a regression check here. M11 games remain reserved.

[Six shuttles](lab-shuttle.csv) took 8.29 s each with 20 s rest. The [recorded group](turns.md) slowed from 7.31 to 8.11 s. A constant time near the last rep cannot establish fatigue.

## Humanoid policies

The [32 trials](humanoid-gates.csv) include eight requests per policy, one seed and one starting pose. Distances exclude terminal samples. Times for near-zero speed, exact zero and first reverse motion are relative to the gate. Empty fields indicate missing events.

| Policy trace | 20 m at 4 m/s request | Furthest forward at 6.31 m/s request | Outcome at 6.31 m/s |
|---|---:|---:|---|
| [Motivo S-1](motivo-gates.csv) | missed | 3.49 m | 45.91 m lateral excursion |
| [MoCapAct general](mocap-general-gates.csv) | 6.15 s | 1.64 m | non-foot contact at 1.47 s |
| [MoCapAct locomotion](mocap-locomotion-gates.csv) | 6.66 s | 2.40 m | non-foot contact at 1.80 s |
| [MoCapAct without low-level policy](mocap-no-gates.csv) | 5.61 s | 2.13 m | non-foot contact at 1.32 s |

None reached 40 m on the sprint request. Motivo's torso-relative forward task failed to hold a field direction. The radial diagnostic reached 20 m at 4.21 m/s and dropped below 0.1 m/s 1.10 s later. This does not qualify as straight-line braking. MoCapAct's standing pose starts with about 0.025 m/s residual horizontal speed. Only the last policy dropped below 0.1 m/s after the 4 m/s control order within the observation period. Locomotion terminated at 9 s. Faster requests test suitability outside the standard task ranges. These results apply to the tested interfaces and weights.

## Reproduce

Use the [baseline data and environments](engine.md), the repository's Motivo setup and [MoCapAct setup](../setup_d5.ps1) with the [published transfer weights](https://huggingface.co/microsoft/mocapact-models/tree/073a9d3b8169939ebb43156ee9377d705ffe2c7e). The last command alone rebuilds the summary and chart from archived CSVs.

```powershell
git clone https://github.com/jay-web-apps/ultimate-sim.git upstream/ultimate-sim
git -C upstream/ultimate-sim checkout f7a2c193130e01f2bc6bd22e7f5e0e8cf28fcc8e
node play/cutting-lab.js
.venvs/motivo/Scripts/python.exe motivo_gates.py
.venvs/cut/Scripts/python.exe mocap_gates.py
.venvs/load/Scripts/python.exe motor_report.py
```

## MoCapAct protocol

After Motivo missed the field gates, extend the same test to all three published MoCapAct velocity-control bundles. Use the world +X axis, the original standing initialiser, 0.03 s control clock, seed 0 and a 12 s limit. Issue the desired speed, direction and current command phase through the policy's target observation. Keep the supplied 166-step phase cycle. Never alter body observations. Their normal request range ends at 4.5 m/s. Use the same 4 m/s control and exploratory faster requests. The backward trial is a request for −X movement, without a required facing. Compare the directional 40 m and 20 m gates before any cut trials.

## Frozen comparison

The game-model comparison uses [Ultimate cutting lab](https://github.com/jay-web-apps/ultimate-sim/tree/f7a2c193130e01f2bc6bd22e7f5e0e8cf28fcc8e) with its default cutter and dry footing. Use its velocity steering and game push at the baseline 120 Hz. No advance turn plan is provided. A run without a pace request uses the package's maximum. Score all 46 recorded cut cases, the same 40 m and four stopping requests and the 20-second-rest shuttle. Report missing exact stops separately from passing below 0.1 m/s. This model has no distinct backward gait or stamina state. Never treat a reversal as a backpedal or infer recovery from a missing fatigue component.

The [existing sprint, stop and rejection criteria](engine.md) apply unchanged. Run the default Meta Motivo S-1 policy in HumEnv on CPU with seed 0 and the same published buffer sample as the running demo. Record the pelvis at the native 30 Hz action boundary. Start from the package's stationary default pose, and use its initial forward direction (−Y) for every field gate. Report lateral excursion. Stop scoring after a non-foot ground contact, a terminal signal or 12 s. Never rotate a path to improve its score.

HumEnv's [standard tasks](https://github.com/facebookresearch/humenv/blob/0548761a19b783c6a3548a14a8c4ea1ca35e94af/humenv/__init__.py) include forward movement at 4 m/s and standing. Use those as the control. The [pretrained policy](https://huggingface.co/facebook/metamotivo-S-1) has no maximal sprint button. For the exploratory 40 m attempt ask for the original engine's observed final segment speed rounded to 0.1 m/s (8.7). Request 5.83, 6.31, 6.79 and 8.7 m/s in the stop tests and switch to standing at 20 m. Repeat 6.31 with the standard 2 m/s backward task. These higher objectives are outside the standard suite.

A missed field gate is a failure. For diagnosis only, also run a separate 6.31 m/s attempt with the stop issued at 20 m net displacement. This cannot pass the straight test. Record first horizontal pelvis speed below 0.1 m/s, first backward step and zero speed separately. Never infer rest from a single low-speed sample. Do not proceed to tactical use if the fresh gates fail.
