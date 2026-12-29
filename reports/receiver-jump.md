# Does a jump put O10 in reach?

## Trial plan

Use the two paired estimates of O6's first pass in Q2 clip 5. Freeze all 14 starts from track frames 23, 24 and 25. The primary replay opens at 25, 1.2 s before the reception tag at 37. Retain the two throw hypotheses, both rates and both shoulder checks from the [earlier look](early-look.md). O10 uses **Check left** or **Right on first miss**. Everyone else checks left. Compare no order to a single external jump request at 0.70, 0.80 or 0.90 s. The motor's gather precedes takeoff. The middle request targets takeoff around the last apparent planted foot at video 324. The raised shadows are ambiguous. This uses reviewed footage and is a scripted intent test. No claim of an inferred or autonomous jump.

Only a present jump request may cross from the script into movement. Keep ordinary player decisions, including their delayed private visual cues. A jump by itself gives no knowledge of the disc, hand target or cut direction. Do not aim a hand from telemetry. Pass the existing movement request and jump action to the upstream motor. Ignore movement targets in the air. Keep the takeoff, clearance, velocity and landing for review. A rejected jump, rebound without contact, steering aloft, unresolved landing or player contact blocks physical conclusions.

Check through the tag before looking at the recovery. Report the earliest possible touch, opening and tag errors, minimum wrist-to-disc-centre distance, opportunity to see, jump, reach request and joint clock sensitivity. Stop on a possible touch or ground event and withhold later scores. A wrist-centre gap or vertical reach envelope does not certify a catch. Follow the runner beyond the tag to check recovery where the play remains unobstructed. Compare with the no-jump response using the same flight and policy. Reject promotion if spacing or the runner’s position worsens, results depend on the rate or no validated touch is possible.

## Recorded comparison

In [Read the pass](../Play.html#read), select **O10’s jump**. Keep **Right on first miss** and the paired forehand. Compare **No jump** with **At +0.80 s**. Use **Inspect frame 333** to see the estimated head positions. The jump request comes from the outside script. **Through eyes** displays the view at capture, 0.10 s before a decision. Neither the command nor the head estimates appear in a player's observations.

The [32 replays](receiver-jump.csv) contain 8 controls and 24 jump attempts. No possible disc touch is reported. In the forehand trials, jumping helps O10 get closer to the disc. In every jump that reaches the tag without a collision, O10 also ends up **farther from the tracked player** than in its matched control. At the tag, the tracker itself differs from the [shadow estimate](receiver-shadow.md). Keep both discrepancies visible.

| Forehand request | Closest wrist (m) | Hip lift at tag (m) | Position miss at tag (m) | Mean spacing error (m) |
|---|---:|---:|---:|---:|
| None | 1.43–1.49 | 0 | 2.49 | 0.50–0.51 |
| 0.70 s | 0.61–0.66 | 0.78–0.80 | 2.83–2.84 | 0.13–0.14 |
| 0.80 s | 0.59–0.66 | 0.70–0.72 | 2.73 | 0.19 |
| 0.90 s | 0.56–0.62 | 0.52–0.54 | 2.64–2.65 | 0.28 |

The two 0.90 s forehands with the first-miss right check are the only runs where O10 requests a reach. Both requests occur at 1.10 s. A wrist near the disc is not a grip. [Arm motion near a stop](https://github.com/gsiener/disc/issues/68), hand anatomy and body contact still require independent checks.

All 18 unobstructed jumps enter the landing state. In those jumps the hip rises 0.79–0.80 m above the standing reference. This is a motor output. Vertical speed falls and horizontal speed is constant throughout the uninterrupted airborne samples. The landing check can extend past disc impact, with no additional disc decisions or scoring.

## Collision regression

At 240 Hz all six backhand jumps end in D9–O10 contact review between 0.94 and 1.10 s. At 120 Hz all six reach the tag. The [minimal case](../play/receiver-jump.test.js) needs only those two players, the frame 25 position start, paired backhand, first-miss right check and a jump request at 0.80 s. At tick 245 the body centres come to 0.637 m and the solver changes the airborne velocity. Retain the frame, withhold the collision tick from scoring and stop. No decisions, landing assumptions or tag statistics can follow. Discard measurements beyond that event. Contact is unresolved at this resolution. Do not recommend a jump or a shoulder rule.

Use the [early look environment](early-look.md) with the same disc commit. Run `node play/check-receiver-jump.js`, `node --test play/receiver-jump.test.js play/early-look.test.js play/read-pass.test.js` and `npm run build`. The trial has no random selection.
