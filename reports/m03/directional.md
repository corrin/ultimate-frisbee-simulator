# Can the published MyoSuite walker enter U9's turn?

## Test before the cut

The square-cut replay needs an incoming run at (2.88, −0.88) m/s and a turn of about 105° after the second aim. D5's approach is much slower at (−1.00, 0.28) m/s. Use the [same two fixtures](../../M03.md) as the lane motor, MoCapAct, Motivo and motion matching. An unmatched start rules out a path comparison. A supported start alone cannot qualify a controller or validate an athlete.

The [authors' directional walker](https://github.com/MyoHub/myosuite/tree/bb27f80848d117f7b0f94e7b4adfc93fa721a02f/training/chasetag_teacher) controls 354 muscles from a heading and the body's own state. It is a student of a steered motion tracker. The authors evaluate survival and alignment over 2 s, and use an adapter for a two-player tag game. Neither test establishes timing through a cut. Evaluate the original eight headings and ten seeds with the published walker first. Do not use the game adapter, which would give an opponent position directly to an agent.

Use the same ten seeds (0–9) for each cut. Run the native 100 Hz scene for up to 3 s facing and requesting the fixture's incoming direction from reset. From 0.50 s onward accept the **first** supported step per seed with at most 0.10 m/s planar velocity error and at most 10 mm ground overlap. Use exactly the live motor state at that step. Translate field coordinates to the fixture origin. Never change a body state to meet the test. Record the best supported error and peak speed on rejected approaches. Stop at a fall, non-foot ground contact or invalid state. The approach and all trial choices exclude later positions.

For each eligible approach, supply just the direction of the current target to the motor. Use the two U9 or three D5 position requests on their original clocks. The motor can turn towards a point but exposes no speed or stopping request. The scripted target is an outside decision. Score the original grid with the [M02 metrics](../../grade_d5.py) and all [M03 tolerances](../../M03.md). Score D5 as a development comparison only. Keep every failure. No training, physical parameter changes, grip or full-team result is involved.
