# M02 · Four falls and two wrong turns

**Neither controller passes.** The supported D5 baseline reproduces exactly. Both controllers fall on D5 and U9 before the second aim. Both complete the football drill but turn the opposite way to the recorded player. Keep locomotion as the regression comparison only. The [earlier standing-body results](https://github.com/corrin/ultimate-frisbee-simulator/blob/cf40fe705b20c00179039f17aede1807879af1dc/reports/m02/README.md) cannot support controller selection.

![Recorded and simulated paths on the same clock](paths.svg)

[D5 general video](cut-general.mp4) · [D5 baseline video](../d5-cut.mp4) · [Matched samples](paths.csv) · [Scores](scores.csv)

## Supported entries

Both bundles start from the same full CMU 2020 state in each case. Use DeepMind's reference-pose initializer, keep the captured speed and joint state, and rotate the entire pose to the specified travel direction. Verify foot contact without non-foot ground contact, no more than 10 mm ground overlap and at most 0.10 m/s planar velocity error. The selected pose is a test condition. The recordings lack joint-level ground truth.

| Play | CMU clip and zero-based frame | Initial support | Field velocity (m/s) | Entry error (m/s) |
|---|---|---|---:|---:|
| D5 | 047_01, 34 | Left toes | −0.958, +0.268 | 0.044 |
| U9 | 143_42, 68 | Right foot | +2.906, −0.888 | 0.027 |
| Football | 127_08, 29 | Right foot | −4.939, +0.694 | 0.0998 |

Use the first [supported D5 walking phase](../ground.md) and the [screened U9 start](../../M03.md#start-screening-before-rollout). For the reversal use the first supported speed match in dm_control's RUN_JUMP_TINY in dataset order and increasing frame order. The tenth speed match passes the contact check. No outcome enters selection. Field y runs towards the camera for UFATrack and upwards in [SkillCorner's field map](https://github.com/SkillCorner/opendata/blob/master/assets/field.jpg). The [field axes](../../cut_starts.py) govern initial heading, target positions and scoring. Raw qpos and qvel stay in MuJoCo axes.

## Results

| Play | Second aim | Locomotion | General |
|---|---:|---|---|
| [D5](../../examples/cut.json) | 1.50 s | [1.38 s, right thigh and finger](cut-locomotion.json) | [1.44 s, left fingers](cut-general.json) |
| [U9](../../examples/square.json) | 1.20 s | [1.14 s, left arm](square-locomotion.json) | [1.08 s, right thigh](square-general.json) |
| [Football](../../examples/reversal.json) | 1.20 s | [5.50 s, completed](reversal-locomotion.json) | [5.50 s, completed](reversal-general.json) |

Fall times are the first control tick with reported non-foot ground contact. The crosses mark the last valid control samples. Repeating each failed trial reproduces all samples and contacts. Changing D5’s second aim has no effect before either termination. Its response remains untested. The scorer stops at the last simultaneous time.

### D5

| Window | Recording (vx, vy) and speed in m/s | Locomotion | General |
|---|---|---|---|
| 13.5–14.0 s | (−0.92, −0.94) 1.32 | (−0.98, +0.31) 1.03 | (−1.14, +0.31) 1.18 |
| 14.0–14.5 s | (−0.66, −3.40) 3.46 | (−1.21, −0.43) 1.28 | (−0.98, +0.41) 1.06 |
| 14.5–15.0 s | (−1.02, −2.06) 2.30 | — | — |

Both bundles initially move the wrong way in y. Neither can be graded on the final speed window, deceleration, bend or complete path. The [promotion checks](../../M02.md) therefore reject both.

### Football

| Source | Approach / exit (m/s) | Signed turn | Median error (m) |
|---|---:|---:|---:|
| Recorded | 3.01 / 2.06 | −162.54° | — |
| Locomotion | 4.47 / 1.85 | +127.95° | 1.76 |
| General | 3.18 / 1.38 | +61.79° | 1.73 |

Full trials have 56 samples. The signed turn uses the same two half-second displacement windows as U9. Similar median errors conceal two different direction errors. This transfer drill cannot certify either controller for Ultimate.

## Reproduce

From the repository root on Windows, use the [pinned SkillCorner checkout](../../CUTS.md) for match 1874553. The scorer reads the recording after both controllers have run. Setup uses Python 3.10, dm_control 1.0.7, MuJoCo 2.2.2, Torch 1.13.1 and [pinned dependencies](../../requirements-d5.txt). The [installer](../../setup_d5.ps1) verifies the transfer archive and extracts both MoCapAct go_to_target bundles, general_low_level and locomotion_low_level. Seed 0, physics 5 ms, control 30 ms.

```powershell
.\setup_d5.ps1
.venvs\cut\Scripts\python.exe d5_cut.py
.venvs\cut\Scripts\python.exe grade_d5.py
.venvs\cut\Scripts\python.exe d5_cut.py --m02
.venvs\cut\Scripts\python.exe grade_d5.py --m02
```

Run the commands in order and stop on any error. Run the [repository tests](../../README.md#rebuild-and-test-on-windows) after grading.
