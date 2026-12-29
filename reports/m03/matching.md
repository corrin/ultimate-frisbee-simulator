# Can motion matching reproduce U9’s turn?

## Comparison plan

Use [the author’s implementation](https://github.com/orangeduck/Motion-Matching/tree/57b7250e0d34a4e456a34d47e24c2f05fdcc711e), its own database and its supplied learned variant. In [the author’s explanation](https://theorangeduck.com/page/code-vs-data-driven-displacement), a simulation object steers an animated body. Their paths can diverge. The published system blends the results of database searches or neural predictions, adjusts the root and locks the toes. This is a kinematic test. Lock flags cannot establish measured ground forces or prevent slipping. These trials cannot validate a collision, recovery, catch or athletic limit.

Run the desktop controller without source changes. Apply the gamepad through Raylib 5.5. Use the left stick only. Leave all defaults alone apart from the GUI checkbox that selects the learned variant. Start on open ground, moving along native +Z. Request the magnitude of the incoming velocity using the controller’s squared stick response and 4 m/s forward command. Its sideways and backward commands top out at 3 and 2.5 m/s.

* Run straight until beyond the demo obstacles. Their last forward edge is at 8.5 m. Require the pelvis beyond 16 m at entry and above 10 m along this axis through the cut. Discard any entry or path influenced by an obstacle. Use the first sample at which a toe has both contact and a lock, and the last 1/60 s of pelvis displacement gives speed within 0.10 m/s of the fixture. Withhold the run if no such entry appears within 30 s. Retain all approaches. Register field axes to that velocity. Do not move the athlete.
* Give the same two [U9 orders](../../examples/square.json) as the physical controllers. Use the same disc jog request and arrival taper at the current position. Change the target at 1.20 s. Record the requested and represented velocity. Check the full [M03 criteria](../../M03.md#frozen-development-check) against pelvis motion and report divergence of the steering proxy. Compare the two controllers on the same rules. Include the three [D5 orders](../../examples/cut.json) for regression.
* Inspect toe motion during uninterrupted locks, foot height and gaps at locks and releases. Any unexplained slide blocks physical use even if the path passes. No foot force labels are available. The recorded frames and the next target stay outside the controller.

## Obstacle check

The first database run crosses 10 m after 244 cut frames with the pelvis at (−1.00, 9.98) m, to the side of the obstacles. That rule leaves the trial incomplete. Repeat from the identical entry, require the first 244 frames to agree, and replace the coarse exclusion by a conservative check on the actual obstacle locations in both horizontal axes. Check the full run-up too. Exclude trials approaching within the native 0.60 m collision radius, even if the final score improves. Keep the same 16 m starting threshold, settings, aims and trajectory requirements.

## Requested pace

The repeated 347-frame approach and first 244 steps agree. Both jogs turn within three degrees of the U9 observation but approach too fast. The D5 jogs stay within 1.07 m at the 95th percentile. This is insufficient evidence of a physical cut. Both U9 jogs show toe travel of over 2 cm in 1/60 s during a lock.

Inspect the upstream target, its blended position and the final pose at each lock. Repeat the four jogs and require identical paths. Compare the same four attempts with a high-level request to keep the fixture's entry pace through the cuts. This comparison uses only the intended opening and the active target. Use the same arrival taper and stick mapping at both paces. Do not search for a better speed. Keep the jog as primary and evaluate all eight runs. Check whether any U9 gain transfers to D5 at its much slower starting pace.
