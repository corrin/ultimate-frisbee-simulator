# M02 · Five trials stopped before the first change of aim

**Keep the locomotion bundle as a regression baseline.** Only its D5 run completed 5.5 s. Neither bundle demonstrated the additional cuts. The general bundle failed the [selection criteria](../../M02.md) on D5 alone. Do not use either configuration to rank tactics.

![Recorded and simulated paths on the same clock](paths.svg)

[D5 general video](cut-general.mp4) · [D5 baseline video](../d5-cut.mp4) · [Matched samples](paths.csv) · [Scores](scores.csv)

## Simulated outcomes

Times are elapsed seconds. Each termination time is the first control tick where the package reported non-foot ground contact. Each linked trace contains the last valid state, initial conditions, commands and contact labels. The crosses on the plot mark the last valid control samples. No completed-path statistics are assigned to a partial trial.

| Development case | Next aim | Locomotion | General |
|---|---:|---|---|
| [D5](../../examples/cut.json) | 1.50 | [Completed](cut-locomotion.json) | [1.44, left fingers](cut-general.json) |
| [Ultimate square cut](../../examples/square.json) | 1.20 | [0.96, left thigh and right fingers](square-locomotion.json) | [0.87, left thigh and right fingers](square-general.json) |
| [Football reversal](../../examples/reversal.json) | 1.20 | [0.51, left hand](reversal-locomotion.json) | [0.42, right thigh](reversal-general.json) |

Every failure repeated with identical samples and contact data. All starts had both feet in contact and pelvis height 1.087 m. Changing D5’s second aim left the locomotion trajectory identical through 15.0 s and changed it by 15.3 s. The general trajectory stayed identical until termination at 14.94 s. Its response to the second aim remains untested.

## D5 approach

Each entry gives (x, y) velocity, speed and signed speed error relative to the recording, in m/s. Both bundles first move the wrong way along y in the opening half-second.

| Clip time | Observed | Locomotion | General |
|---|---|---|---|
| 13.5–14.0 | (−0.92, −0.94) 1.315 | (−1.04, +0.28) 1.074, −0.241 | (−1.09, +0.24) 1.120, −0.195 |
| 14.0–14.5 | (−0.66, −3.40) 3.463 | (−1.97, −0.02) 1.966, −1.497 | (−2.32, −0.11) 2.319, −1.144 |
| 14.5–15.0 | (−1.02, −2.06) 2.299 | (−1.37, −1.59) 2.100, −0.198 | Incomplete |
| Final minus middle speed | −1.165 | +0.134, +1.299 | Unavailable |

The complete run reproduced every [M01](../../M01.md) sample. Interior median, 95th percentile and maximum position errors were 1.911, 2.807 and 3.008 m. The worst frame was **148**, before the second cue. At frame 162 the error was 2.309 m. Signed excursion reached −0.406 m at 15.1 s versus +0.770 m recorded at 16.3 s. The general bundle has no comparable turn or braking measurement.

## Recorded cuts and limits

The [screening windows](../../CUTS.md) give a +105.1° heading change for Ultimate player 9 with approach and exit speeds of 2.48 and 2.67 m/s. In [SkillCorner Open Data](https://github.com/SkillCorner/opendata/tree/4340d274572876239c154c90bc507a9b3250a656/data/matches/1874553), football player 797295 changed heading by −162.5° with speeds of 3.01 and 2.06 m/s. Both simulated pairs terminated before the approach window ended. Neither gives a measured turn direction, exit speed or full-path median. The 21 evaluation cases were excluded.

**Unresolved moving start.** The M01–02 adapter sets root velocity on a standing pose at 1.04, 3.01 and 4.89 m/s for D5, the square cut and the reversal. These failures rule out the tested combinations for the fixtures. They do not establish the cause. Keep this setup for reproducing the failure only. Use a published controller’s supported start for the next trial.

## Reproduce

From the repository root on Windows, use the [pinned SkillCorner checkout](../../CUTS.md) for match 1874553. The scorer reads the recording after both controllers have run. Setup uses Python 3.10, dm_control 1.0.7, MuJoCo 2.2.2, Torch 1.13.1 and [pinned dependencies](../../requirements-d5.txt). The [installer](../../setup_d5.ps1) verifies the transfer archive and extracts both MoCapAct go_to_target bundles, general_low_level and locomotion_low_level. Seed 0, physics 5 ms, control 30 ms.

```powershell
.\setup_d5.ps1
.venv\cut\Scripts\python.exe d5_cut.py --m02
.venv\cut\Scripts\python.exe grade_d5.py --m02
```

Run the commands in order and stop on any error. Run the [repository tests](../../README.md#rebuild-and-test-on-windows) after grading.
