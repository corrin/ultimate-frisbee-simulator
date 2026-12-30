# Why does O10 keep running towards the sideline?

## Comparison before the run

In clip 5, pass 1 from frame 17, [Check left](airborne-slices.md) ends up 9.34 m from O10's track after two seconds on the forehand. O10's first delivered sighting comes at 1.40 s. The runner in the recording has already turned. Testing a different flight and a different opening at the same time would confound this comparison.

Test whether the movement controller can express the bend under **external mock cut decisions**. Use the existing [approach orders](../play/motion.js) every half-second, with a shorter final segment if needed. A cut requests the recorded segment's average speed along its direction with the upstream sprint gait. Keep the desired point beyond the end of the segment so the motor can run through it. Only the current request reaches the motor. Preserve all natural acceleration, braking, turn, foot placement and player-contact consequences. A request can be impossible. Never fit the body to the next sample. Never change the entrance or use tracking velocity to set a target.

Compare no outside movement request, receiver alone, closest starting defender alone and both. Keep the visual decisions on Check left with their individual queues and memory. A mock cut takes priority over the player's movement request. It cannot tell that player where to look or reach. The script writer uses **later** track positions. Only these mock requests test execution. No result here can validate an autonomous policy.

Use the identical moving start, gaze, forehand and backhand hypotheses and 120 and 240 Hz trials from frame 17. Run the same comparison for clip 2 pass 4 from frame 141, clip 5 pass 2 from frame 66 and clip 5 pass 4 from frame 123. These are selected development examples. A dispute cuts off all four comparisons at the earliest common clear 10 Hz sample. Record stops, first delivered disc, first pursuit, receiver and defender errors, pair spacing and full-team error. Separate a shorter clear interval from a better track. Check the unmodified controls against the airborne table.

A missed decision can explain **part** of the error if supplying cuts improves both players' paths and spacing under both spin hypotheses and rates. Report remaining position error against the [M03](../M03.md) 0.75 m median and 1.50 m p95 screens. Reject a clean reproduction if any earlier stop occurs, a comparison loses support or an entry misses the 0.01 m/s screen. Report short windows and inconsistent cases separately. Do not promote a response from this test.
