# M07 to M10 | Reconstruct both teams

[Recorded and simulated paths](teams.svg) | [31 orders and initial positions](team-orders.json) | [Window and player scores](team-cuts.csv)

Run `python infer_cuts.py | node play/reconstruct.js` from the repository root. Repeat the D5 history and command test with `python -m pytest test_infer_cuts.py`. Use the pinned Locomotion engine in play/build.js. This is an offline reconstruction. Future paths inform inferred commands, never the motor. Each player starts from rest. This motion-only drill omits the disc and pivot. It cannot establish legal possession.

**M07.** For each 56-frame sequence independently, SciPy find_peaks selects up to two heading changes of at least 45 degrees, at least ten frames apart, with at least 0.5 m displacement in both adjacent half seconds. Aim at the next bend or end, rounded to 0.1 m. A frame displacement above 1.2 m flags a possible discontinuity. Missing, duplicate or nonfinite samples fail input checks. These are screening choices. Player numbers have no continuity between clips.

**M08 and M09.** Compare the trailing 0.2 and 0.5 s velocity vectors at sample 12 and classify the turn against sample 23 using CUTS.md angle bands. Changing later points leaves the estimates unchanged. For 22 of 27 Q2 development cuts with 0.5 s entry speed in [2,4) m/s the mean vector disagreement is 1.019 m/s. Eight change angle band. Measure slowing as entry speed minus minimum speed in samples 10 to 21. Mean simulated minus recorded slowing is +1.352 m/s for 0.5 s windows and +0.412 m/s for 0.2 s windows. The CSV also gives the existing turn grader's separate centred estimate. The window affects the interpretation.

**M10.** Q2 clip 10 frames 135 to 190. D5's inferred 13.5, 14.9 and 16.8 s orders give 2.013 m path p95 versus 2.247 m with the three manual orders on the same field. All other commands stay fixed. Player count is 14. Across players, arrival braking (champion) gives mean p95 3.841 m and mean absolute nearest-opponent gap error 0.919 m. The original upstream intent (challenger) gives 4.198 and 1.083 m respectively. Both flag four players for swept overlap or impacts. Keep the champion. Neither reconstructs the play.

## M11 freeze before evaluation

Use the same 120 Hz controller, run intent, peak settings, starting state and three-order cap for both engines. Read only the 21 indexed SkillCorner evaluation cuts and Q2 clips 16 to 20 frames 5 to 60 inclusive. Require five preceding finite samples. Exclude incomplete windows or broken identities without replacements. Require indexed football detection, period and absence of recorded possession. Log discontinuities and retain them as failures. Use 0.5 m path p95 and 0.5 m mean absolute separation error, no fall, impact or overlap. For indexed turns also require resolved turn durations within 0.1 s, signed angle within 15 degrees and entry and exit speeds within 0.5 m/s. Compare equal-weight match means within band. This is a single-use reconstruction check, without forecast claims or tuning.

## M11 | Held-out results

Settings frozen in 26129af. [Per-player results](held-cuts.csv) and [per-match and band summaries](held-summary.csv) include both engines. Reproduce with the pinned [SkillCorner Open Data](https://github.com/SkillCorner/opendata/tree/4340d274572876239c154c90bc507a9b3250a656) checkout from CUTS.md. Run `python evaluate_cuts.py | node play/reconstruct.js evaluation` then `node play/summarize-cuts.js`. The script checks complete IDs and frames before scoring. No exclusions or replacements. The test sets are consumed. Subsequent runs are regressions.

| Source | Attempts per engine | Champion path p95 | Challenger path p95 | Champion / challenger angle error |
|---|---:|---:|---:|---:|
| Football square | 9 | 3.854 m | 3.984 m | 24.70 / 26.86 degrees |
| Football reversal | 12 | 4.378 m | 4.267 m | 33.85 / 34.18 degrees |
| Ultimate full rosters | 70 | 4.544 m | 4.952 m | Unselected turns |

Metrics average the per-player values within each match and then weight matches equally within a band. Counts are totals. No football falls. No attempt in either sport passes the frozen check. The five Ultimate clips give 1.382 versus 1.486 m mean absolute separation error. The champion flags 18 player tracks for contact and zero for falls. The challenger flags 28 and two respectively. Q2 clip 20 player 12 moves 1.508 m from frame 37 to 38. Both retain the discontinuity as a failure. The angle and speed fields for unselected rosters describe a fixed window, without identifying an actual turn.

Keep the champion as a diagnostic baseline. A faster decision or different path alone cannot establish a better tactic. Starting from rest, sparse inference and controller response remain confounded.
