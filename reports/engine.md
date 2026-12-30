# Does the default athlete earn a place in tactical comparisons?

**No. Keep it for regression and visualisation.** The stopping and square-cut failures are large enough to change who reaches a pass. The separate failures in repeated efforts also block comparisons that depend on wearing down a defender. Keep the flight and recording adapters independent of this decision.

## Solo drills, paired drills and match play

![Change in speed per athlete](sidesteps.svg)

I used the processed Vicon pelvis tracks from [Oonk et al.](https://doi.org/10.34894/LZPY3B), whose [methods](https://doi.org/10.1080/02640414.2025.2497678) describe the single and two-person tasks. The archive includes 66 solo and 130 double sidestep trials. All 196 passed continuity checks. Twenty-three of the 24 participants had both conditions. Each athlete contributes one median per condition, regardless of trial count.

For each trial take the fastest 0.5 s horizontal displacement divided by time. Eighteen of 23 had lower peaks in the paired task. Median within-person change was −0.226 m/s, with the middle half from −0.372 to −0.089. A 0.25 s window gave −0.189 m/s. [All trials](sidestep-trials.csv) · [Sensitivity checks](sidesteps.csv).

These are sidestep speeds within the capture volume. The two tasks differ in spacing, trajectory and interaction. The athletes are not the same people as in the match data. This comparison cannot assign an energy cost to watching play or estimate a general drill-to-match discount.

A [planned and reactive soccer experiment by Bettle](https://jewlscholar.mtsu.edu/items/37a45833-003c-4148-bebe-ebb2f8be442d) separates the first response from subsequent movement. It reports a longer response for reactive trials and no statistically significant difference in movement duration. Its tables 2 and 3 contain inconsistent component and total means, so no timing constant is taken from it.

For Ultimate, keep three comparisons separate. Use announced cuts to test physical limits. Measure visible cue to first movement in reactive drills. Grade the achieved route and separation independently during matches. Without a known cue or effort, leave the cause of a miss open. No global speed penalty was applied.

## Sprint and braking results

The [split comparison](sprints.csv) includes 149 soccer tests (57 M, 92 W). ID 486 has inconsistent times. The game athlete has no declared matching cohort. Both reference distributions matter.

| Measure | Engine | Soccer median | Middle 80% |
|---|---:|---:|---:|
| 0–10 m time | 1.88 s | 2.12 s | 1.97–2.22 s |
| 10–20 m speed | 8.39 m/s | 7.52 m/s | 7.01–8.26 m/s |
| 20–30 m speed | 8.63 m/s | 8.09 m/s | 7.40–8.93 m/s |
| 30–40 m speed | 8.70 m/s | 8.18 m/s | 7.40–9.14 m/s |
| 40 m time | 5.38 s | 5.91 s | 5.43–6.33 s |

The 40 m time is within the male sample range and faster than the female sample range. This is a default-athlete calibration warning. Differences in start procedure and the 120 Hz gate resolution limit interpretation.

At 6.31 m/s the [brake command](stops.csv) stops the body 1.64 m past the line after 0.52 s. The reference is 3.70 m and 1.03 s. The study ends at first backward hip movement. A supplementary backpedal command gives 1.84 m and 0.68 s. The paced approach takes 3.62 s to reach 20 m, outside the study's 5% allowance relative to the engine's unrestricted 3.08 s. Unrestricted backpedal gives 3.02 m and 0.80 s but enters at 8.57 m/s. Neither version matches the complete protocol. Gate times use the first crossing sample, including at most one step of travel before braking.

## Independent football check

Credit [SkillCorner Open Data](https://github.com/SkillCorner/opendata/tree/4340d274572876239c154c90bc507a9b3250a656). Of [nine candidates](check-selection.csv), one keeper and one previously selected player were excluded without replacement. The remaining tracks were screened for continuity and inspected before running the motor. The [seven comparisons](independent.csv) all met the approach and angle criteria. Six missed the exit speed tolerance. One had an acceptable speed and unresolved turn timing. The four square cuts exited 1.23–1.74 m/s too fast, with game means of +1.48 and +1.57. The reversal means were +0.50 and −1.04 m/s. No eligible diagonal remained. This is independent evidence for the motor drill only. It cannot validate full possessions.

## Recovery model check

I ran the unmodified [trackeR 1.6.1 Wexp function](https://github.com/cran/trackeR/blob/d76a22ec58a67d21850d7f81e862f0f542668590/R/Wprime.R) on the simulated 120 Hz shuttle speeds, including braking and rest. The 2015 option uses no future average. A prefix test checks for leakage. Two [published three-minute running test group estimates](https://www.scielo.br/j/rbce/a/DW4wcxJjL3Yp8TD7r8fZ3gv/?format=html&lang=en) supply example critical speeds and distance capacities. These groups are separate from the shuttle study.

For 3.90 m/s and 176 m, remaining capacity after 20 seconds rest falls from 162.69 m after effort one to 141.55 m after six. The second profile falls from 169.41 to 146.95 m. [One- and twenty-second results](shuttle-capacity.csv). This monitor distinguishes incomplete recovery from the game's full reset. It does not produce a running time or muscle force. I rejected it as a standalone performance replacement. No inferred capacity enters an athlete or changes the run.

## Decision rules

Use the [pinned upstream engine](../play/README.md) on level ground at 120 Hz with its unmodified default athlete, fresh for each independent trial. Keep the current engine as a replay baseline if any control fails. Require every control before allowing tactical rankings. These engineering screens do not establish biological limits.

1. Compare cumulative 10/20/30/40 m sprint times and individual 10 m segment speeds against all valid soccer tests in [Haugen, Seiler and Breitschadel, UiA/Olympiatoppen](https://doi.org/10.18710/PJONBM). Reject missing, nonpositive or nonincreasing splits. Use the middle 80% of the combined sample as a broad screen, show each sex separately, and flag either tail. Require all segments inside the combined range. Time from first order. A different start trigger can affect the first interval and cumulative times. Use 30–40 m as a speed proxy, not an instantaneous maximum.
2. Request 6.31 m/s through the sprint motor. At 20 m issue the upstream brake command. Compare 19–20 m approach speed, distance past 20 m and time from the line to rest against [Harper et al., Table 1](https://ray.yorksj.ac.uk/id/eprint/3381/1/Relationships%20between%20knee%20strength%20and%20maximal%20deceleration%20%28accepted%20JSCR%29.pdf#page=25). Require approach within one reported standard deviation (0.48 m/s), distance within 3.70 ± 0.52 m and time within 1.03 ± 0.15 s. Also report the two surrounding speeds and unrestricted sprint. Record both the first sample under 0.1 m/s and a complete halt. An instantaneous command is an ideal motor test, without a perceptual delay.
3. Retain the existing [matched cut screen](turns.md). The fresh independent check uses SkillCorner matches 2006229 and 2006363 from outside the M11 split. Use the candidate selection in CUTS.md, excluding listed keepers and repeat identities. Keep every candidate and exclusion. Apply the existing two-command run drill unchanged. No jog, no new calibration. Report mean and individual exit errors by band and match, plus unresolved timings. Flag each matched exit outside ±0.5 m/s or timed turn discrepancy greater than 0.2 s. Any miss blocks reliance on that class of cut. Do not count unmatched entries or unresolved timing as successes.
4. Keep the [six-shuttle test](turns.md) separate. For a replacement to influence movement it must accept supported running inputs and yield a performance consequence. A workload estimate alone cannot pass. Use the published first and sixth group means ± one reported SD and require slowing across the set. This screen is retrospective for the baseline. The next candidate must also pass the fresh controls.

## Reproduce from the repository root

Use the [Node setup](../play/README.md), the [SkillCorner checkout and Python environments](../CUTS.md), and the [plot environment](lane.md). The commands below use PowerShell and R 4.4.1. Keep downloaded data local. The two-game screen uses the original index to exclude repeated player IDs.

```powershell
New-Item -ItemType Directory -Force data/reference/drills | Out-Null
curl.exe -fsSL https://dataverse.no/api/access/datafile/7965 -o data/reference/sprints.tab
curl.exe -fsSL https://dataverse.nl/api/access/datafile/457890 -o data/reference/drills/preprocessed_dataset.zip
uv pip install --python .venvs/football/Scripts/python.exe pyarrow==27.0.0
.venvs/football/Scripts/python.exe sidestep_drills.py
.venvs/football/Scripts/python.exe check_matches.py
node play/independent.js
node play/straight.js
node play/repeats.js
.venvs/load/Scripts/python.exe turn_report.py
git clone https://github.com/cran/trackeR upstream/trackeR
git -C upstream/trackeR checkout d76a22ec58a67d21850d7f81e862f0f542668590
New-Item -ItemType Directory -Force .venvs/Rlib | Out-Null
'install.packages("zoo",lib=".venvs/Rlib",repos="https://cloud.r-project.org",type="binary")' | & 'C:/Program Files/R/R-4.4.1/bin/Rscript.exe' -
& 'C:/Program Files/R/R-4.4.1/bin/Rscript.exe' shuttle_capacity.R
npm test
```

The comparison used zoo 1.8-15. The local archive also includes the [International Society of Biomechanics joint-angle drills](https://www.isbweb.org/resources/data-resources/140-movement-data/511-cutting-movements) at `data/reference/drills/ang.tar.Z`. These are joint angles and were excluded from the horizontal speed comparison.
