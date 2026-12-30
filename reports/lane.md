# Passing lane iteration log

## Receiver braking

**Development result, Q2 sequence 10 only.** In [Play.html](../Play.html), compare **O2 stops at target** with **Arrival braking**. Both receive the original target, pace and clock. For O2 the stop option gets the speed request and arrival radius from the pinned [TeamAI.intent](../upstream/disc/src/sim/AI.ts) formatter with its settle flag and full effort. It uses that runner's motor state and current order only. The original target goes to Locomotion. No autonomous team update runs. Stopping is an inferred instruction.

| Inferred play | Arrival braking | O2 stops at target |
|---|---:|---:|
| O2 p95 position error | 1.48 m | 0.95 m |
| O2 supported-foot shifts | 0 | 0 |
| First O2 reach, transfer at 14.800 s | 14.708 s | 14.742 s |
| Nearest defender gap error | 0.664 m | 0.023 m |
| Mean p95 error, all players | 2.22 m | 2.18 m |

This passes the [predeclared comparison](../MILESTONES.md) for selecting the lane default. The other thirteen trajectories remain identical. O2 still misses the 0.5 m path screen. The [18 cover runs](settle.csv) contain zero O2 supported-foot shifts but eleven contact reviews, up from eight. No same-foot shifts occur across the roster. The [catch replay](settled-contest.csv) reports 248 completions and eight drops in the inferred play. At 13.7–14.0 s switches it reports 248 completions and eight strips each. The [two-player comparison](settled-pair-contest.csv) has no foul calls by design. See [individual rolls per trial](settled-contest-trials.csv). These results cannot rank tactics.

### Other receivers

Use all offensive holder changes in development clips 1–5 after at least 18 frames since the previous holder change. Run a solo receiver from rest toward the reception point rounded to half metres in run mode. Score p95 error over 19 samples including both endpoints. Exclude short possessions, turnovers and targets outside the upstream field margin. Require lower mean p95 in every eligible clip and no increase in same-foot shifts before generalising. These are reconstructions using endpoints inferred from the same tracks, all from one match.

| Clip | Receptions | Arrival braking | Stop request |
|---|---:|---:|---:|
| 1 | 8 | 1.75 m | 1.62 m |
| 2 | 5 | 2.50 m | 2.27 m |
| 3 | 7 | 2.18 m | 2.05 m |
| 5 | 3 | 2.81 m | 2.81 m |

Of [31 holder changes](receptions.csv), six targets fall outside the playable margin, one possession is too short and clip 4 has only a turnover. Eleven of the 23 paths improve and twelve tie. Both requests keep the same-foot shift count at zero. Clip 5 ties, so the generalisation criterion fails. Use the stop request only for this O2 scenario. Rebuild with `npm run receivers`, `npm run contests` and `npm run build`.

### Receiver curves

Use the same 23 stationary starts and [the lane bend procedure](curves.md#routes-and-footwork). Before testing, require lower mean absolute signed bend error and mean p95 with no increase in supported-foot shifts. Fifteen recorded paths bend by more than 0.5 m. Each gets one extra direction change. The other eight keep their original single order.

| Braking | Bend error, direct → turn | Mean p95, direct → turn | Supported-foot shifts |
|---|---:|---:|---:|
| Arrival braking | 0.92 → 0.53 m | 2.18 → 2.05 m | 0 → 0 |
| Stop at target | 0.92 → 0.52 m | 2.05 → 1.92 m | 0 → 0 |

With stopping, the extra order improves 14 of 15 bend errors and 13 of 15 p95 errors. Clip 2 O5 at frame 254 and clip 3 O12 at frame 43 have worse p95. See [every outcome](reception-bends.csv). This supports sparse turn orders for reconstruction. The same observed tracks informed the commands and scores, so the result cannot establish predictive accuracy. The receiver comparison opens with the inferred turn enabled. The full team replay retains its original orders.

### Tracking review

The [receiver audit](receiver-audit.csv) checks the pinned UFATrack files with the existing half-second speed and boundary screens. Only clip 2 O5 triggers a flag. At the 23.6 s start, O5 already averages 8.46 m/s over the preceding half-second. The lead-in reaches 3.73 m/s and starts scoring 3.24 m behind in position. The recorded bend is 0.77 m at 24.2 s. The last two half-second windows end at frames 253 and 254, with 10.89 and 12.03 m/s respectively. Frame 254 is the first holder change to O5. The 9.14 m/s screening threshold comes from the existing sprint comparison. It is no absolute speed limit. Frame numbering is continuous, but distance and elapsed time lack independent confirmation.

Keep O5's original 5.92 m p95 and 5.94 m with the extra turn. Over the remaining 22, braking with a stop gives mean p95 of 1.87 m direct and 1.74 m with the turn. Bend error falls from 0.93 to 0.52 m. Arrival braking gives 2.01 to 1.87 m p95 and 0.93 to 0.53 m bend error. Supported-foot shift counts are unchanged. Run `npm run receivers`, then `uv run --no-project --python 3.11 --with numpy==1.23.5 --with pandas==2.3.3 receiver_audit.py` before rebuilding the replay.

### Rolling entry

The [lead-in experiment](reception-starts.csv) starts each isolated receiver half a second earlier. The first order requests the mean approach velocity inferred over that half-second. The engine accelerates from rest without a state reset or injected velocity. At the scoring boundary the original target takes over. Clip 5 O10 at frame 90 holds the disc during the lead-in and is excluded. Mean start error on 22 approaches is 1.021 m. Negative deltas mean a lower p95 than starting on the recorded spot at rest.

| Clip | Mean entry error (m) | Arrival braking p95 (m) | Stop request p95 (m) | Same-foot shifts, arrival / stop |
|---|---:|---:|---:|---:|
| 1 | 0.73 | 2.06 | 1.86 | 0 / 0 |
| 2 | 0.72 | 2.95 | 2.69 | 0 / 0 |
| 3 | 1.17 | 2.16 | 2.02 | 0 / 0 |
| 5 | 2.44 | 3.76 | 3.76 | 0 / 0 |

Mean stop-request p95 rises from 2.08 to 2.27 m. Seven of 22 improve. The lead-in measures a stationary start shifted back half a second, so it cannot tell us whether a correctly initialised moving runner would perform better. Keep the stationary control. In [Play.html](../Play.html), open Receiver comparison to switch starts and inspect all 19 samples per reception.

## O9 sprint start

In [the offline replay](../Play.html), choose either O9 early sprint option and scrub from 13 s. O9's target remains (55, 20). The sprint begins at 12.5 s, the local pause before the recorded acceleration. The engine starts from rest and carries movement and stamina across 13 s. The other 13 orders and the pass keep their original times in both options.

| Start | Mean p95 | Worst p95 | O9 p95 | D1 p95 | O2 p95 | Gap error | O2 first reach |
|---|---:|---:|---:|---:|---:|---:|---:|
| Original 13 s with passive defense | 2.22 | 5.52 | 5.52 | 1.67 | 1.48 | 0.66 | 14.708 s |
| O9 isolated | 2.03 | 4.42 | 2.92 | 1.67 | 1.48 | 0.66 | 14.708 s |
| Shared 12.5 s, only O9 starts early | 3.31 | 7.97 | 2.90 | 1.89 | 1.57 | 0.62 | Review contact |
| Shared 12.5 s, team orders | 2.04 | 4.48 | 2.92 | 1.73 | 1.70 | 0.59 | 14.700 s |

Errors are in metres. The isolated experiment holds everyone else at their 13 s starting positions during O9's approach. This mixes recording times and is only a diagnostic. The shared start uses one recorded lineup. Leaving the other players idle during the approach worsens both focal paths. The supplementary team test gives the existing [lead-in commands](../examples/lead-in.json) at 12.5 s and retains the 13 s orders. It improves the mean but still worsens D1 and O2. Keep the original default. All four fail reconstruction.

The [track check](o9-track.csv) covers frames 120–148. Every frame contains 14 distinct IDs and finite O9 coordinates with the same team label. The nearest other player stays at least 1.35 m away. This cannot rule out tracking or timing errors. O9 moves 0.02 m from 12.4 to 12.5 s and 0.38 m from 12.9 to 13 s. At 13 s the isolated runner has reached 3.73 m/s and is 0.34 m from the recorded position.

From 13.3 to 13.8 s, displacement divided by 0.5 s gives 10.85 m/s recorded, 4.01 m/s from the standing start and 6.34 m/s isolated. The recorded speed warrants independent verification before using this passage to infer athlete limits. No motor parameters were fitted.

Run `node play/o9-check.js` to regenerate [all 14 player errors](o9-players.csv), [track measurements](o9-track.csv) and [the four comparisons](o9-comparison.csv). The last column gives first reach for 18 D1 switch times in order, D for defense, O for offense and R for [contact requiring review](curves.md). Both shared starts change some outcomes. The isolated experiment preserves all 18 classifications.

## Baseline protocol

Use Node 24 and the [pinned simulator](../play/README.md). Run `node play/judge.js` on development sequence 2_10. Keep the 19 grading samples, throw, 14 commands, D1 forks and original run. Jog and sprint are sensitivity checks. Grade metres at the same clock. Require lower mean per-player p95 error and no increase in D1 or O2 p95, worst player p95 or absolute defender gap error before promoting a replacement. Preserve any matching first reach. The 0.5 m warning and 0.1 s timing screen still apply. These comparisons cannot certify a tactic.

1. Test the upstream arrival taper with the package's gait caps and standard non-settling intent radii. Keep all player orders fixed.

2. Four runners exceed 0.5 m error at the first sample after starting. Start the whole team at frame 120 and issue one inferred movement order per non-holder. Keep frame 130 onwards unchanged for scoring. This adds 13 commands and tests a different starting scenario. Compare with the arrival model, including error at frame 130. Never reset at the scoring boundary.

3. The script issues no bids, jumps or catch actions. Apply the passive defender screen and minimum standing height from the pinned Game.tryCatch. Compare each of 18 cover times against arrival with the same commands. Reject credit for any passive reach beyond 0.55 m or standing reach below 0.20 m. Retain the conservative fingertip ceiling and simultaneous reach ambiguity. This checks eligibility only.

4. Check transfer on all 12 DFL development cuts with the same run gait, from rest, alone, with rounded metre aims at the bend and endpoint. Switch at 1.5 s. Score p95 XY error over all 56 samples. Report paired differences and the number improved by match and band. Require improvement in each match and each band mean before describing the change as broadly helpful. Keep all individual regressions. No selection or model changes based on these scores.

## Results on the recorded Ultimate passage

All distances are metres. The mean and maximum are over the 14 individual 95th percentile errors. The gap column is absolute error at the recorded possession change. All models still fail.

| O2 running | Mean | Maximum | D1 | O2 | Gap | First reach |
|---|---:|---:|---:|---:|---:|---|
| Original | 2.373 | 5.522 | 2.098 | 1.921 | 0.995 | Ground |
| Arrival | 2.219 | 5.522 | 1.671 | 1.482 | 0.664 | O2 |
| Arrival with lead-in | 2.037 | 4.631 | 1.759 | 1.637 | 0.598 | Review contact |
| Arrival with passive defense | 2.219 | 5.522 | 1.671 | 1.482 | 0.664 | O2 |

Arrival braking passes the original run comparison. O2 reaches the disc at 14.708 s. The sprint sensitivity case regresses from 0.913 to 1.067 m gap error. The lead-in starts the grading interval with 1.163 m mean location error and worsens both focal paths. Keep it experimental. Contact leaves the 13.9 s switch and the sprint case at 14.3 s unresolved. The original and unrestricted comparisons are diagnostic only. Reaching the disc does not establish possession.

## Development check on new matches

The [12 paired results](football-cuts.csv) use the [DFL development split and reproduction steps](../CUTS.md). Mean p95 error falls from 5.246 to 4.973 m on J03WMX and 4.424 to 4.103 m on J03WN1. Three of four cuts improve in each band. Mean p95 falls from 3.643 to 2.906 m for square cuts, 4.750 to 4.655 m for reversals and 6.111 to 6.053 m for diagonal cuts. Every run remains above 0.5 m p95.

The three regressions have signed exit heading errors of +23.6°, −4.5° and +56.2° using the 0.3–0.8 s post-bend window. The largest regression (002GOI) has little heading error but moves 2.66 m/s too fast. Ten of twelve exits are too fast. Speed here is half-second displacement divided by duration. The target angle column measures the signed difference between the recorded exit and the direction from the recorded bend to the rounded final aim.

As an exploratory follow-up, changing only the mock gait to jog with braking improves ten paths and lowers mean absolute exit speed error from 1.50 to 0.64 m/s. Jog still averages 4.35 m p95 on diagonal cuts. These are development observations with inferred instructions and stationary starts. They cannot identify the real command or justify making all Ultimate players jog.

## Turning and effort

Keep the run instruction. Mean incoming speed is 4.74 m/s simulated versus 3.49 m/s recorded. Average speed loss to the slowest 0.2 s displacement around the bend is 3.35 versus 1.33 m/s. Measure signed turn from the incoming and outgoing CUTS.md windows. The duration columns use the first 25% and 75% heading crossings from 0.5 s before to 0.6 s after the bend at 10 Hz. Seven simulated crossings fall within a single sample. A zero means unresolved within the sampling interval. Heading near a stop can flip with almost no displacement. A missing duration indicates an incomplete or unsuitable turn. None of the twelve runs match both entry speed within 0.5 m/s and signed turn within 15 degrees. These trials cannot isolate a directional limit.

For the [workload comparison](cut-load.csv), run the CUTS.md development commands and then run the following.

```powershell
uv venv .venvs/load --python 3.12
uv pip install --python .venvs/load/Scripts/python.exe floodlight==1.2.0
.venvs/load/Scripts/python.exe cut_load.py
```

[Floodlight](https://floodlight.readthedocs.io/en/latest/modules/models/kinetics.html) estimates metabolic power from positions. Use the same 10 Hz central differences on both tracks, excluding two samples on each edge. Median per-drill mean power is 50.15 W/kg simulated versus 14.30 W/kg from tracking. These estimates are sensitive to derivatives, interpolation, tracking noise and the stationary start. They are neither measured energy expenditure nor remaining capacity. Do not convert the ratio to a stamina penalty.

The lowest sampled game stamina is 93.97. The [motor's performance penalties](https://github.com/gsiener/disc/blob/f514a47a996b1b49c5244d908ab157a2890c1673/src/sim/move/Attributes.ts) start below 60. All drills start fresh. To test recovery separately, use repeated efforts and known rest intervals. A [running D′ balance study](https://pubmed.ncbi.nlm.nih.gov/40132598/) found that session differences did not yield accurate exhaustion estimates. The inspected [dbalance implementation](https://github.com/brentscott93/dbalance/tree/1b96501be3e9208f0412b4c8c9015c26efb2525e) needs race inputs and athlete-specific capacity. Neither is established by these clips.
