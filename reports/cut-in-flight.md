# Why does O10 keep running towards the sideline?

## Comparison before the run

In clip 5, pass 1 from frame 17, [Check left](airborne-slices.md) ends up 9.34 m from O10's track after two seconds on the forehand. O10's first delivered sighting comes at 1.40 s. The runner in the recording has already turned. Testing a different flight and a different opening at the same time would confound this comparison.

Test whether the movement controller can express the bend under **external mock cut decisions**. Use the existing [approach orders](../play/motion.js) every half-second, with a shorter final segment if needed. A cut requests the recorded segment's average speed along its direction with the upstream sprint gait. Keep the desired point beyond the end of the segment so the motor can run through it. Only the current request reaches the motor. Preserve all natural acceleration, braking, turn, foot placement and player-contact consequences. A request can be impossible. Never fit the body to the next sample. Never change the entrance or use tracking velocity to set a target.

Compare no outside movement request, receiver alone, closest starting defender alone and both. Keep the visual decisions on Check left with their individual queues and memory. A mock cut takes priority over the player's movement request. It cannot tell that player where to look or reach. The script writer uses **later** track positions. Only these mock requests test execution. No result here can validate an autonomous policy.

Use the identical moving start, gaze, forehand and backhand hypotheses and 120 and 240 Hz trials from frame 17. Run the same comparison for clip 2 pass 4 from frame 141, clip 5 pass 2 from frame 66 and clip 5 pass 4 from frame 123. These are selected development examples. A dispute cuts off all four comparisons at the earliest common clear 10 Hz sample. Record stops, first delivered disc, first pursuit, receiver and defender errors, pair spacing and full-team error. Separate a shorter clear interval from a better track. Check the unmodified controls against the airborne table.

A missed decision can explain **part** of the error if supplying cuts improves both players' paths and spacing under both spin hypotheses and rates. Report remaining position error against the [M03](../M03.md) 0.75 m median and 1.50 m p95 screens. Reject a clean reproduction if any earlier stop occurs, a comparison loses support or an entry misses the 0.01 m/s screen. Report short windows and inconsistent cases separately. Do not promote a response from this test.

## Results on four development plays

[64 trials](cut-in-flight.csv) · [Two players at every measured instant](cut-in-flight-paths.csv) · [Run play](../Play.html#read)

Choose clip 5, pass 1, frame 17 and the forehand. Leave Check left and 120 Hz selected. Compare **Visual responses only**, **Receiver cuts**, **Defender cuts** and **Both cut**. The replay names the scripted runners. The log shows the player's own requests even while an external movement order takes precedence.

| Movement source | O10 endpoint miss | D9 endpoint miss | Final separation | Mean absolute separation error |
|---|---:|---:|---:|---:|
| Players only | 9.34 m | 9.07 m | 3.27 m | 99 cm |
| Script O10 | 54 cm | 9.07 m | 8.78 m | 2.49 m |
| Script D9 | 9.34 m | 72 cm | 8.81 m | 2.01 m |
| Script both | 53 cm | 73 cm | 1.07 m | 12 cm |

The tracking points finish 71 cm apart. This is a straight-line distance. At 240 Hz with both cuts, O10 finishes 54 cm away from the track, D9 74 cm, and the separation is 1.07 m. At both rates the paired median errors are below 29 cm and p95 errors below 71 cm. The backhand hits the turf at 1.675 s with all four assignments, so compare only through 1.6 s. Mean separation error falls from 67 cm to about 6–7 cm. All 64 openings meet the requested 1 cm/s velocity tolerance. The 16 controls reproduce the stop, sight, pursuit and comparable receiver scores from the [airborne runs](airborne-slices.md).

This is a narrow result. **The rest of the team is far off.** With the paired script on the long forehand, all-player mean path error is still 1.81 m. O10 never gets an identifiable disc in a delivered view during that script. The 3D forecast still misses by 3.50 m at the final withheld camera pair. Two successful motor requests cannot establish a catch.

- In clip 2, pass 4, the O9 and D1 script brings O9 to 12–13 cm from the track after 0.9 s compared with 1.08–1.64 m for the control. D1 is the closest opponent at the start. They finish over 12 m apart, a poor test of a mark.
- In clip 5, pass 2, all assignments stop for a possible O6 touch. Compare to 0.2 s forehand and 0.3 s backhand. The script reduces the endpoint miss but mean separation error increases from about 2 cm to 3 cm.
- In clip 5, pass 4, O6 and D3's cuts bring the mean separation error from 21 cm to about 4 cm through 0.4 s. Again there is a large absolute gap.

Use `node play/check-cut-in-flight.js` to reproduce. [The tests](../play/cut-in-flight.test.js) change a later target, require all 14 private decision logs and check the consequence of an impossible reversal. The same fork and recordings apply as in the moving pass study. Do not use this comparison to rank policies.
