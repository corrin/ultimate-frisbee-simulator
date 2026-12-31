# Does a jump put O10 in reach?

## Trial plan

Use the two paired estimates of O6's first pass in Q2 clip 5. Freeze all 14 starts from track frames 23, 24 and 25. The primary replay opens at 25, 1.2 s before the reception tag at 37. Retain the two throw hypotheses, both rates and both shoulder checks from the [earlier look](early-look.md). O10 uses **Check left** or **Right on first miss**. Everyone else checks left. Compare no order to a single external jump request at 0.70, 0.80 or 0.90 s. The motor's gather precedes takeoff. The middle request targets takeoff around the last apparent planted foot at video 324. The raised shadows are ambiguous. This uses reviewed footage and is a scripted intent test. No claim of an inferred or autonomous jump.

Only a present jump request may cross from the script into movement. Keep ordinary player decisions, including their delayed private visual cues. A jump by itself gives no knowledge of the disc, hand target or cut direction. Do not aim a hand from telemetry. Pass the existing movement request and jump action to the upstream motor. Ignore movement targets in the air. Keep the takeoff, clearance, velocity and landing for review. A rejected jump, rebound without contact, steering aloft, unresolved landing or player contact blocks physical conclusions.

Check through the tag before looking at the recovery. Report the earliest possible touch, opening and tag errors, minimum wrist-to-disc-centre distance, opportunity to see, jump, reach request and joint clock sensitivity. Stop on a possible touch or ground event and withhold later scores. A wrist-centre gap or vertical reach envelope does not certify a catch. Follow the runner beyond the tag to check recovery where the play remains unobstructed. Compare with the no-jump response using the same flight and policy. Reject promotion if spacing or the runner’s position worsens, results depend on the rate or no validated touch is possible.

## Recorded comparison

All [32 full-team starts](receiver-jump.csv) stop when D8 and O14 intersect,
at tick 25 of 120 Hz or tick 51 of 240 Hz. Three delayed observations
reach each runner. O10 has no sighting. The last clear tracking comparison
is at 0.20 s. None of the 24 jump requests reaches the motor. Withhold
the comparison against the eight controls, reception and landing.

In [Read the pass](../Play.html#read), select **O10’s jump**, run the play and choose **Inspect stop** to see the affected pair. The independently measured [head and shadow positions](receiver-shadow.md) still describe the video. They cannot place a simulated hand.

## Collision regression

The [isolated controls](../play/receiver-jump.test.js) separate motor behaviour from the full play. O10 alone on the paired forehand at 240 Hz receives the scripted order at 0.80 s, jumps and enters the landing state after the disc grounds. The airborne horizontal velocity stays constant. The same O10 without a request has the identical history through 0.80 s.

With just D9 and O10 on the frame 25 backhand and a first-miss right check,
the 120 Hz trial stops at tick 88 when D9’s planted right foot moves
19.4 cm. The 240 Hz trial stops at tick 156 when that foot turns through
95.7° in one step. Both events precede the planned jump at 0.80 s.
The [isolated O10 check](jump-hands.csv) follows the reaching hand through
withdrawal and landing. It tests 209 and 416 moving hand intervals.
The maximum wrist displacement at the start of withdrawal is 6.45 cm
in 8.33 ms or 3.20 cm in 4.17 ms. These world distances include the
runner’s forward motion. They cannot establish a safe anatomical limit.

Use the [early look environment](early-look.md) with the same disc commit. Run `node play/check-receiver-jump.js`, `node --test play/receiver-jump.test.js play/early-look.test.js play/read-pass.test.js` and `npm run build`. The trial has no random selection.
