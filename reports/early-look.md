# Can O10 see the pass in time to make a play?

## Before changing the glance

Use Q2 clip 5, first pass. The [late start](shadow-pass.md) is blocked before O10 can see the plate. This is a development case. Compare the same visual rule for a player checking over either shoulder on the first absent sighting or on the second. Keep the 100 ms delivery delay, 20 Hz exposures, sight test, growth requirement, look target, reach and all motor settings unchanged. Run the other thirteen on **Check left**. Also keep O10 looking ahead as a control. No listener gets a call, clock, receiver label, tracker, later order, body feedback or scoring input. Only the experiment assigns policies to players.

Use tracker frames 18, 21, 24 and 25 with three past or present positions for **each** athlete. These starts are 1.9, 1.6, 1.3 and 1.2 s before the possession tag at 37. Fit the first airborne state separately with each available prefix of the clear pairs. For all candidate anchors (video 263–265 at tracking frame 14) withhold any exposure after the start and stop fitting by 294. Carry the primary camera fit forward to the requested opening on the 264 clock. Repeat the same primary spin forehand and backhand at 120 and 240 Hz. Use the same launch for the policies being compared. Include fit failure, premature landing, contact, suspected touch or support shift in the outcome. Retain unresolved outcomes separately. Neither fitted state is a sensory input.

Score camera forecasts on unseen pairs through 324. Compare matched pairs by first delivered sighting and pursuit, receiver position and spacing error versus D9, whole-team mean error, disc separation and any touch review. If a runner gets a usable sighting only under one pass, rate or opening, keep that limitation. Require an earlier pursuit without worse path or spacing and without a disputed physical result at both rates to recommend a change. A sighting, pursuit or near pass cannot establish possession. Never use the later scores to choose an opening pose.

For a common late comparison use exposures 298–324. Under at least one clock alignment, 295–297 precede the start at frame 25. All 27 later exposures follow every start. Guard both boundaries before scoring.

## Hold the shoulder comparison

The [80 runs](early-look.csv) all stop at an intersection between D8 and O14. The 20 frame 18 starts reach 0.50 s. Their last clear tracker comparison is at 0.40 s. The other 60 stop before a single delayed view arrives.

| Opening frame | Stop at 120 Hz (s) | Stop at 240 Hz (s) | Last clear later track sample (s) |
| --- | ---: | ---: | ---: |
| 18 | 0.500 | 0.500 | 0.400 |
| 21 | 0 | 0 | — |
| 24 | 0.075 | 0.071 | — |
| 25 | 0.033 | 0.029 | — |

On the frame 18 start, O10 asks to pursue and reach at 0.45 s in all four first-miss right checks and in the 240 Hz forehand with the second-miss right check. No later track sample can measure the effect of those actions. Through 0.40 s the O10 mean path miss is 0.122 m and the mean spacing error is 0.037 m across all 20 trials. Discard full-team comparisons after the stop.

[O10 in isolation](../play/early-look.test.js) still shows a rate-sensitive response. With the frame 21 forehand, a first-miss right check gives apparent disc widths of 165 and 186 milliradians at 0.35 and 0.40 s. At 0.45 s the 120 Hz view shows the centre at (905, 12) with width 214 and O10 pursues. At 240 Hz the first two widths are 165 and 187. The third sighting is absent. There is no evidence here to promote a shoulder rule.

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

In [Read the pass](../Play.html#read) choose **O10’s first look**, a start at 1.8 s, a forehand and **Right on first miss**. Change the rate and rerun. Inspect the decision at +0.45 s through O10’s eyes. At 2.1 s use **Inspect stop** to see the initial intersection. The [jump trials](receiver-jump.md) use the same sight requirement.

Use the [flight environment](pass-predictions.md), Node 24.19.0 and disc 5a18530. Run `python early_read.py`, `node play/check-early-look.js`, `python -m pytest -q test_early_read.py` and `node --test play/early-look.test.js play/disc-eyes.test.js play/read-pass.test.js`. The [opening controller](../play/read-player.js) retains only its own recent views. The caller chooses the shoulder rule. No training or random search is involved.
