# Can all 14 players enter a pass already in the air?

## Test before running

Use all four [UFA flights with clear paired observations](pass-predictions.md) and every eligible 10 Hz start. An observer can compare a later track or a later camera pair. Neither may be used to set the opening, select a launch, choose who reacts or guide an action.

- Use the middle [release index](../examples/possession-windows.json) and corresponding [exposure bracket](../examples/pass-cameras.json) to align clocks. The recording has 30000/1001 frames per second. Fit only plate and shadow pairs available by the start under **every** anchor. Reserve a pair for comparison only if it is later than the start under **every** anchor. Use at least four pairs over 0.1 s or more, before the earliest possible arrival, with at least one later pair. Record excluded starts. Keep the published exposure lists through 324, 428, 597 and 435. Timing and point identity are estimates.
- Use the existing SciPy and game flight fit with free initial speed, the first and last available pair for heading, both speed seeds and primary spin. Try both forehand and backhand at every start. Record non-convergence, active bounds, failed probes and early landings. Propagate the fit to the requested instant on the middle clock. Include full linear and angular velocity and orientation. Do not provide the fit, release, intended receiver, anchor or comparison images to the evolving world.
- For each of the fourteen runners estimate the opening velocity from the quadratic through their current and previous two positions at 10 Hz. Ask the existing controller to run in at that speed and heading. Report the largest actual miss against that request and all individual vectors. A miss over 0.01 m/s at the boundary blocks a clean moving start. The export velocity includes future movement. Use it only as a retrospective comparison. Also check the next 0.1 s of travel.
- Compare the same flight at 120 and 240 Hz for all fourteen holding course, watching ahead, checking left or checking right. Every athlete has private memory, eye-level occlusion, 20 Hz exposures and 100 ms delivery delay. No calls. Only the motor sees body feedback. Use the tag as a scoring cutoff. Do not award possession. Stop at possible touch, player contact, support shift or disc landing. Keep any rate disagreement visible.
- Report the independent disc forecast against later camera estimates and the simulated team against subsequent track positions through the last usable tracker sample. Withhold comparisons after disputes and record any opening failure. A response must improve path and spacing on common time spans without losing physical validity across both rates and both passes of each type before it can replace the control. These overlapping windows are development examples from one game. They cannot establish transfer, hand contact, tactical advantage or a true release type.

## Moving openings

[Open Read the pass](../Play.html#read) · [Watch the 41 s demo](in-flight.mp4) · [Run the camera comparison](field-view.md)

Of the [50 candidate windows](airborne-windows.csv), 33 have enough information. Eight have too little history, five may already include arrival and four have no definitely later pair. The earliest eligible start has only four pairs. The fullest has 48. Both launch hypotheses converged in each case, with no landing during the probes. Both fits for clip 2 frame 140 reached a bound. Retain the uncertainty about speed, spin direction, timing and ownership.

The [opening states](../examples/airborne-openings.json) are separate from [the withheld checks](../examples/airborne-checks.json). [All 462 player entries](airborne-players.csv) use the same motor preparation at both game rates. Each entry agrees across both flights and all responses. The largest position discrepancy is below 10⁻¹² m. **461 of 462** meet the 0.01 m/s velocity tolerance against the request. In clip 5 frame 20, O11 requests (2.15, 8.45) m/s and enters at (2.118, 8.325) m/s. Keep the 0.129 m/s miss. The opening also fails the player clearance check.

These are errors against a three-position estimate. The exported velocity usually [includes two future positions](player-history.md) and differs from the simulated vector by 0.552 m/s on average. Only 12 openings permit a comparison 0.1 s later. The opening-by-opening team mean error there ranges from 0.038 to 0.081 m and averages 0.058 m. Neither measure establishes the true velocity of a runner.

## Airborne disc

Free flight against withheld disc and shadow observations is scored independently of roster stops. Count each launch once at 120 Hz. Distances are in 3D. RMS covers **all** later usable pairs within one forecast. The last error uses only its furthest observation. Both medians below exclude flights that hit the ground early.

| Q2 clip and pass | Starts | Reached last pair / launches | Median RMS (m) | Median last error (m) |
|---|---:|---:|---:|---:|
| 5, pass 1 | 17 | 31 / 34 | 0.706 | 1.099 |
| 2, pass 4 | 8 | 15 / 16 | 0.217 | 0.324 |
| 5, pass 2 | 3 | 6 / 6 | 0.154 | 0.183 |
| 5, pass 4 | 5 | 10 / 10 | 0.309 | 0.433 |
| Combined | 33 | 62 / 66 | 0.470 | 0.820 |

The four early landings are backhand hypotheses at frames 17, 18, 19 and 140. Finishing forecasts range from 0.069 to 2.063 m RMS. Clip 5 frame 17's forehand misses the last paired position by 3.50 m. The same game, shared camera fit, overlapping intervals and different forecast lengths preclude independent estimates of general accuracy.

## What actually reaches the tag?

[All 528 outcomes](airborne-slices.csv) include two step sizes, two spin hypotheses and four responses per start. The same status and last scored 10 Hz sample occur at both rates in every one of the 264 comparisons. A disputed tick remains visible, but the [score](../play/read-score.js) ends strictly before it. No outcome awards a catch.

| Last event | Trials |
|---|---:|
| Player clearance warning from circles | 256 |
| Additional posed player intersection | 112 |
| Disc touch under review | 56 |
| Ground | 40 |
| Clear through the comparison | 64 |

Nineteen openings stop immediately (304 trials). The [surface review](body-clearance.md) identifies three openings where the bodies intersect despite separate circles. D8 and O14 account for 256 player stops, D3 and O5 for 96, D9 and O10 for 16. Only **two** openings run to the tag for all launches and responses at both step sizes, clip 2 frame 141 and clip 5 frame 123. Four more reach it under one hypothesis, frame 17 forehand, frames 120 and 121 backhand and frame 122 forehand.

There are still 50 rate pairs where the precise stop time changes, by up to 0.025 s. Sight counts differ in 68, pursuit counts in 13 and reach counts in two. The receiver's first pursuit differs in 12 cases, including two with pursuit at just one rate. First reach differs in five, including one that disappears. The common status masks genuine differences in execution.

## Decision comparison

Each complete launch at each rate gives a common comparison against holding course. In 16 such comparisons, every visual strategy improves both team path and nearest-opponent spacing error in just the four cases from frame 141. Check left ties in the remaining 12. Watch ahead ties in ten and worsens both in two. Check right ties in six, worsens both in five and trades worse path for better spacing once.

On the frame 141 forehand, O9's first pursuit is at 0.55 s at 120 Hz and 0.60 s at 240 Hz with Check left. O9 finishes 1.43 and 1.64 m from the tracked position. Holding course gives 2.38 m at both rates. The 120 Hz team mean error changes from 0.506 to 0.492 m and mean absolute spacing error from 0.450 to 0.439 m. The effect does not transfer across passes. O10 misses the tracked endpoint by **9.34 m** in the frame 17 forehand at either rate. Keep the control and withhold all tactical rankings.

## Reproduce

Use the [development checkout](../SETUP.md), including both read-only data sources. The published game engine is [the tested disc fork](https://github.com/corrin/disc/tree/5a1853074076aaf2768f99a95d404efb41d3d00c). The browser bundles the fitted openings, with no requirement for a local camera file. The [surface shortcut](air-proximity.md) includes a direct equivalence test.

```powershell
.venv/Scripts/python.exe airborne_slices.py
node play/check-airborne.js
node play/check-read.js
node play/check-early-look.js
node play/check-receiver-start.js
node play/check-receiver-jump.js
node play/check-proximity.js
```
