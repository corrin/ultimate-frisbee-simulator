# Can O10 see the pass in time to make a play?

## Before changing the glance

Use Q2 clip 5, first pass. O10 rarely sees the plate on the [late start](shadow-pass.md) and has no qualifying approach on the later receiver checks. This is a development case. Compare the same visual rule for a player checking over either shoulder on the first absent sighting or on the second. Keep the 100 ms delivery delay, 20 Hz exposures, sight test, growth requirement, look target, reach and all motor settings unchanged. Run the other thirteen on **Check left**. Also keep O10 looking ahead as a control. No listener gets a call, clock, receiver label, tracker, later order, body feedback or scoring input. Only the experiment assigns policies to players.

Use tracker frames 18, 21, 24 and 25 with three past or present positions for **each** athlete. These starts are 1.9, 1.6, 1.3 and 1.2 s before the possession tag at 37. Fit the first airborne state separately with each available prefix of the clear pairs. For all candidate anchors (video 263–265 at tracking frame 14) withhold any exposure after the start and stop fitting by 294. Carry the primary camera fit forward to the requested opening on the 264 clock. Repeat the same primary spin forehand and backhand at 120 and 240 Hz. Use the same launch for the policies being compared. Include fit failure, premature landing, contact, suspected touch or support shift in the outcome. Retain unresolved outcomes separately. Neither fitted state is a sensory input.

Score camera forecasts on unseen pairs through 324. Compare matched pairs by first delivered sighting and pursuit, receiver position and spacing error versus D9, whole-team mean error, disc separation and any touch review. If a runner gets a usable sighting only under one pass, rate or opening, keep that limitation. Require an earlier pursuit without worse path or spacing and without a disputed physical result at both rates to recommend a change. A sighting, pursuit or near pass cannot establish possession. Never use the later scores to choose an opening pose.

For a common late comparison use exposures 298–324. Under at least one clock alignment, 295–297 precede the start at frame 25. All 27 later exposures follow every start. Guard both boundaries before scoring.

## Keep the current response

Of [80 runs](early-look.csv), 60 reach the tag, 20 land early and none reaches a possible touch. All 14 players enter on their requested horizontal motion to within 10⁻¹⁰ m/s on average. There are no reported player contacts or support shifts. This measures execution against requests. The average disagreement with the retrospective opening velocity is 0.57–0.63 m/s.

| O10 looks | Runs | Sees at least once | Pursues | Reaches |
| --- | ---: | ---: | ---: | ---: |
| Forward | 16 | 0 | 0 | 0 |
| Left after two misses | 16 | 14 | 0 | 0 |
| Left on first miss | 16 | 14 | 0 | 0 |
| Right after two misses | 16 | 10 | 4 | 4 |
| Right on first miss | 16 | 10 | 5 | 5 |

Each reach is an attempted motion. The difference in the rightward trials occurs only at 120 Hz for the forehand opened at tracking frame 21. At 0.35 and 0.40 s the earlier look gives widths of 165 and 186 milliradians. At 0.45 s the visible centre is pixel (905, 12), width 214. The receiver pursues. At 240 Hz the first two widths are 165 and 187. The third sighting is absent. [One isolated O10](../play/early-look.test.js) reproduces this difference within eight decisions using the same incoming stride and fixed flight. No blocker is necessary. Withhold the result from any ranking. The full-team run at 120 Hz improves O10's mean path error from 3.18 to 3.04 m and mean absolute separation error from 2.32 to 1.51 m. At 240 Hz both errors stay at 3.18 and 2.26 m.

On the frame 18 forehand at 120 Hz, looking right earlier advances pursuit from 0.50 to 0.45 s. It worsens O10's path from 3.42 to 3.64 m and spacing from 0.42 to 0.60 m. At 240 Hz both start at 0.45 s. Neither later opening, 24 or 25, produces a pursuit from O10. A player cannot steer to a disc that has yet to be seen.

## Same 27 camera checks

The [eight fits](early-openings.csv) use the primary still-air spin, forehand and backhand from [the original pass](shadow-pass.md). All converge away from their bounds. Use the [saved states](../examples/early-openings.json) between camera samples. The table gives RMS distance in metres from the predicted centre to the [later 3D estimates](early-checks.csv) at 120 Hz. The 240 Hz scores agree to 0.001 m. These observations share a camera, light and throw, and are not independent replications.

| Start | Last image | Pairs | Forehand | Backhand |
| --- | ---: | ---: | ---: | ---: |
| 18 | 274 | 6 | 2.570 | Ground |
| 21 | 281 | 13 | 0.806 | 1.939 |
| 24 | 292 | 21 | 0.493 | 0.927 |
| 25 | 294 | 23 | 0.445 | 0.858 |

The frame 21 backhand clears the last scored image but lands before the tag. Early starts conflate a longer run, a poorer estimate of the disc and a different starting stride. Avoid attributing differences across starts to the glance.

## Repeat

In [Read the pass](../Play.html#read) choose **O10’s first look**, a start at 2.1 s, a forehand and **Right on first miss**. Change the rate and rerun. Inspect the decision at +0.45 s through O10’s eyes. The [jump trials](receiver-jump.md) use the same sight requirement.

Use the [flight environment](pass-predictions.md), Node 24.19.0 and disc 5a18530. Run `python early_read.py`, `node play/check-early-look.js`, `python -m pytest -q test_early_read.py` and `node --test play/early-look.test.js play/disc-eyes.test.js play/read-pass.test.js`. The [opening controller](../play/read-player.js) retains only its own recent views. The caller chooses the shoulder rule. No training or random search is involved.
