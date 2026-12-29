# Can motion matching reproduce U9’s turn?

**No U9 trial passes.** The turn looks convincing at the peak. By the halfway point of the first second the database runner at entry pace has gone 0.13 m across the field. The recording shows 1.83 m. Holding the opening pace brings both speed averages into tolerance. The full paths still miss. Carrying entry pace into the D5 regression makes that cut worse.

| U9 trial | Approach and exit (m/s) | Signed turn | Peak frame | Median and p95 miss (m) | Worst (m), frame |
|---|---|---:|---:|---|---|
| Recording | 2.48, 2.67 | 105.1° | 131 | | |
| Database, jog | 3.25, 3.10 | 107.4° | 133 | 1.26, 2.56 | 2.65, 159 |
| Learned, jog | 3.34, 3.00 | 106.4° | 133 | 1.33, 2.48 | 2.56, 159 |
| Database, entry pace | 2.73, 2.53 | 105.4° | 132 | 1.25, 2.28 | 2.36, 128 |
| Learned, entry pace | 2.86, 2.56 | 105.1° | 133 | 1.33, 2.49 | 2.57, 128 |

See the [eight trials and trace digests](matching-cuts.csv), [60 Hz pelvis samples](matching-paths.csv) and [toe locks](matching-locks.csv). The four primary paths repeat with the toe diagnostics enabled. Both paces start with the same supported pose per controller. U9 reaches 3.05 m/s after 347 database frames and 3.08 m/s after 345 learned frames, on the right foot. All eight approaches and cuts stay over 3 m from every obstacle. The steering proxy departs from the pelvis by as much as 0.27 m on U9. D5 p95 is 1.01 and 1.06 m at a jog, 3.47 and 3.52 m at the entry request.

On U9's learned jog the left toe lock spans ticks 16–28. The target is stationary. From tick 16 to 17 the incoming toe moves 28.6 mm, the blended toe moves 35.3 mm and the final toe moves 35.3 mm horizontally while staying 20 mm above the plane. The controller blends motion into a lock with a 0.1 s half-life. From 100 ms after lock onset the largest single step in this plant is 6.1 mm. The lock signal cannot supply a stationary foot or verify support. Keep this matcher out of player contact and pivot rulings.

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

## Reproduction

Use the revision linked above, [Raylib 5.5](https://github.com/raysan5/raylib/releases/tag/5.5) for Linux x86-64, [raygui 4.0](https://github.com/raysan5/raygui/tree/25c8c65a6e5f0f4d4b564a0343861898c6f2778b), Xvfb, g++ 13.3.0 and GDB 15.1 on Ubuntu 24.04. Keep a separate copy of the upstream resources because the demo writes its search features at launch. The debugger reads the pose after each frame at controller.cpp line 1499. [Raylib automation events](https://github.com/raysan5/raylib/blob/5.5/src/rcore.c) supply the gamepad and checkbox. Only the current pelvis, current aim and requested pace enter [the jog request](../../play/cut-aim.js). The full order sheet and scorer stay outside the character.

From a scratch directory, set `root` to this repository, `src` to Motion-Matching, `gui` to raygui and `ray` to the extracted Raylib release, all absolute. Use Node 24.19.0 with the disc fork at 5a18530. Set `ULTIMATE_NODE=node.exe` in WSL if using Windows Node. Use a local Linux filesystem for the trial folder.

```sh
g++ -g -fno-eliminate-unused-debug-types -O0 -D_DEFAULT_SOURCE -DPLATFORM_DESKTOP \
  -I"$gui/src" -I"$ray/include" -I"$src" "$src/controller.cpp" \
  -L"$ray/lib" -lraylib -lm -ldl -lpthread -o cutter
mkdir trials && cp -r "$src/resources" trials/
export LD_LIBRARY_PATH="$ray/lib:$LD_LIBRARY_PATH"
export LP_NUM_THREADS=2 LIBGL_ALWAYS_SOFTWARE=1 DEBUGINFOD_URLS= OPENBLAS_NUM_THREADS=1
cd trials
for ULTIMATE_MATCHER in database learned
do
  for ULTIMATE_CUT in square cut
  do
    for ULTIMATE_PACE in jog entry
    do
      export ULTIMATE_MATCHER ULTIMATE_CUT ULTIMATE_PACE
      xvfb-run -a gdb -nx --batch -q ../cutter -ex "source $root/matching_cut.py"
    done
  done
done
```

Back at the project root, run `python matching_score.py /path/to/trials` in the M01 grading environment with Shapely 2.1.2. The score uses the native pelvis displacement, including the opening stride. The SHA-256 digests of the supplied resources are

| File | SHA-256 |
|---|---|
| database.bin | `1212e97aee2c1bdf80caf60d9bf8c151d4c2d4631b285dc88a7ccb756daeb4d8` |
| decompressor.bin | `5ce6b5a1a2de96991b745376846b34e65df35c54a9a315d13a06213e65fa0f29` |
| projector.bin | `2c5c688aff94bf9143562665d419b714069af6df24aa1f6e9a66141babb761ce` |
| stepper.bin | `5f695c3e08d5c25ffa23045d202fdcab0a2a28c4921655f09770fcf025308662` |
