# Does a jump put O10 in reach?

## Trial plan

Use the two paired estimates of O6's first pass in Q2 clip 5. Freeze all 14 starts from track frames 23, 24 and 25. The primary replay opens at 25, 1.2 s before the reception tag at 37. Retain the two throw hypotheses, both rates and both shoulder checks from the [earlier look](early-look.md). O10 uses **Check left** or **Right on first miss**. Everyone else checks left. Compare no order to a single external jump request at 0.70, 0.80 or 0.90 s. The motor's gather precedes takeoff. The middle request targets takeoff around the last apparent planted foot at video 324. The raised shadows are ambiguous. This uses reviewed footage and is a scripted intent test. No claim of an inferred or autonomous jump.

Only a present jump request may cross from the script into movement. Keep ordinary player decisions, including their delayed private visual cues. A jump by itself gives no knowledge of the disc, hand target or cut direction. Do not aim a hand from telemetry. Pass the existing movement request and jump action to the upstream motor. Ignore movement targets in the air. Keep the takeoff, clearance, velocity and landing for review. A rejected jump, rebound without contact, steering aloft, unresolved landing or player contact blocks physical conclusions.

Check through the tag before looking at the recovery. Report the earliest possible touch, opening and tag errors, minimum wrist-to-disc-centre distance, opportunity to see, jump, reach request and joint clock sensitivity. Stop on a possible touch or ground event and withhold later scores. A wrist-centre gap or vertical reach envelope does not certify a catch. Follow the runner beyond the tag to check recovery where the play remains unobstructed. Compare with the no-jump response using the same flight and policy. Reject promotion if spacing or the runner’s position worsens, results depend on the rate or no validated touch is possible.

## Recorded comparison

All [32 full-team starts](receiver-jump.csv) stop when D8 and O14 intersect, at tick 4 of 120 Hz or tick 7 of 240 Hz. No view is delivered. None of the 24 scheduled jump requests reaches the motor. The last usable wrist sample is at 0.025 s. Leave the comparison against eight no-jump controls, the reception and any landing unscored. Discard any full-team jump results after that stop.

In [Read the pass](../Play.html#read), select **O10’s jump**, run the play and choose **Inspect stop** to see the affected pair. The independently measured [head and shadow positions](receiver-shadow.md) still describe the video. They cannot place a simulated hand.

## Collision regression

The [isolated controls](../play/receiver-jump.test.js) separate motor behaviour from the full play. O10 alone on the paired forehand at 240 Hz receives the scripted order at 0.80 s, jumps and enters the landing state after the disc grounds. The airborne horizontal velocity stays constant. The same O10 without a request has the identical history through 0.80 s.

With just D9 and O10, the frame 25 paired backhand, first-miss right check and a jump request at 0.80 s, the surfaces meet at tick 237 of 240 Hz (0.9875 s). Stop there. Waiting for the collision circles at tick 245 would include an invalid interval. Neither test can establish a legal reception or a tactical advantage.

Use the [early look environment](early-look.md) with the same disc commit. Run `node play/check-receiver-jump.js`, `node --test play/receiver-jump.test.js play/early-look.test.js play/read-pass.test.js` and `npm run build`. The trial has no random selection.
