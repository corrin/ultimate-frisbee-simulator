# Clip 5 opening pass in the right camera

See the [grip angle comparison](handoff.md) for the same fits constrained to the animated plate angle.

## Comparison plan

Keep the frame-14 pivot release and approach-sprint motor from
[the possession comparison](possession-windows.md). Measure whether a
single throw can reproduce the visible arc without changing the physics.
Compare the engine's AI request with a backhand and forehand inferred from
the first second of footage. Use the same grip, spin request, still air
and 120 Hz step. Estimate only aim, elevation, bank and power offline.
No target corrections after release. The engine sees no camera evidence.

Use [right camera 4](https://drive.google.com/file/d/10B1JIlg9EV_ThdbAhfw4s9tQOIQeK-_m/view)
and [manual pixel observations](../examples/clip5-camera.json).
Fit one camera from four ground landmarks and ten off-disc players at
frame 264. Exclude the thrower, receiver, covering defender and a player
near a possible official. Check those four and the lineup at frame 333.
Estimate inputs through camera frame 294. Reserve frames 300 through
324 for late projection errors. The split tests extrapolation within
one visually inspected development throw. It cannot establish transfer.
Use release frames 263, 264 and 265 for sensitivity. A fit to all visible
samples measures reconstruction only.

Reject early ground and report all failures. Compare pixel RMS with the
scale of the ground checks. Preserve the 0.5 m site and 0.1 s timing
warnings from the lane test and check contact separately. Keep standing
reach distinct from the overhead attempt visible in this play.
One view cannot identify depth, spin or legal control.


## Result

**The recorded pass remains unresolved.** The receiver reaches overhead.
None of the 96 diagnostics identifies O10 as the first player with
standing reach. Eleven early fits hit ground before the last disc
observation. Two early and one full-window attempt lose all usable
starting guesses to [rim contact](rim.md) during fitting.
D5 requires [release review](release-mark.md) in 20 runs,
and is in reach later in five others. Projections continue through
potential touches solely to diagnose free flight.

| Release at camera frame 264 | First error (px) | Early RMS (px) | Late RMS (px) | Horizontal miss at tag (m) |
| --- | ---: | ---: | ---: | ---: |
| Carry, AI backhand | 40.3 | 68.1 | 198.6 | 8.86 |
| Carry, AI forehand | 40.1 | 67.8 | 199.9 | 8.77 |
| Facing downfield, AI forehand | 25.0 | 83.3 | 210.6 | 8.90 |
| Forehand swing, default facing, AI | 28.0 | 71.3 | 205.8 | Ground |
| Forehand swing facing downfield, AI | 8.7 | 81.1 | 212.3 | Ground |
| Same pose, early fit | 12.3 | 10.3 | 29.1 | 5.77 |
| Same pose, full fit | 13.3 | 13.0 | 7.7 | 1.12 |

[Trials](camera-flight.csv) and [frame errors](camera-pixels.csv) use
the fixed lens unless marked radial. In the early forehand fit D5 has
a potential touch 0.067 s after release. Moving the assumed release to
263 or 265 changes the late error to 45.5 or 43.3 px, and the free-flight
miss at the tag to 14.81 or 22.22 m. Fitting radial distortion at 264
gives 29.7 px but 7.77 m at the tag. Small image errors can hide large
errors in depth. Halving the flight step changes projected positions by
less than 0.1 px at the shared airborne samples.

### Release defect

The smallest control is O6's held grip at 1.4 s and the AI backhand.
The [animated hand](../play/possession-pass.js) and free disc agree
on position, but their plate normals differ by 59.7 degrees at the same
instant. Across the trials this difference spans 35.2 to 151.5 degrees.
The requested velocity differs by 13.4 to 28.1 m/s from the last 1/120 s
grip displacement divided by the step. The latter is a finite-window
estimate, not an instantaneous speed measurement. The animator supplies
a pose and DiscRuntime.release sets a separate attitude and speed.
A different stance or a better camera fit cannot certify this handoff.
Treat the first pass, its descendants, inferred throws and catch counts
as diagnostics. Require continuous attitude and a measured or supported
throwing motion before using the results for tactics.

### Reproduce

Run `node play/check-possession-windows.js`, `python camera_flight.py` and
`python -m pytest -q test_camera_flight.py` with the local disc fork
5a18530, Node 24.19.0, Python 3.12.14, NumPy 2.5.5, SciPy 1.18.1 and
OpenCV 5.1.0.95. Use the [same handler and rig seeds](possession-windows.md#flight-checks).
The reports contain observations only. No camera files are redistributed.

* Frame numbers start at the first decoded frame, 30000/1001 fps,
  1920 by 1080. Pixel coordinates start at the top left. Inspect the
  white disc clearing the mark, rising across the field and approaching
  the raised hands. Stop at 324 before the disc crosses a white jersey.
  Exclude frame 267 against the mark. For example, inspect frame 294
  with `ffmpeg -i q4r.mp4 -vf "select=eq(n\,294)" -frames:v 1 pass294.png`.
* [OpenCV](../camera_flight.py) fits a centred pinhole camera with square
  pixels to approximate foot locations and four assumed landmarks.
  The halfway line intersects a nominal 10-yard soccer circle twice.
  The near goal pylon and far back corner use the UFATrack field.
  Manual readings, lens assumptions, airborne players, pitch markings
  and timing all contribute to error. Ground fit RMS is 4.3 px.
  [18 other player observations](camera-ground.csv) give 7.8 px RMS.
  Those checks use the same tracking calibration, so they cannot
  establish metric accuracy or a confidence interval.
* The [pose comparison](../play/camera-pass.js) crosses facing with
  charge. The face order is +x. The swing uses the upstream 0.075 s
  whip key and an assumed 0.25 s charge. The visual charge and flight
  power are separate. Keep all 14 running on the original clock.
  [Check the animator clock](../play/pivot.test.js) at release. Scores
  from the 83.3 ms pose overshoot the key by one tick and are excluded.
* SciPy least squares starts at heading pi/8 from +x toward +y,
  elevation offset 0.1 rad, zero bank and powers 0.3 and 0.6. If both
  hit ground in the fit window, try the engine's upper elevation bound.
  Exclude grounded starts and choose the lower pixel cost. A
  finite-difference probe that hits grass leaves the slope undefined.
  Reject that start and try the next one. No accepted fit can hit the
  turf in its fit window.
  [Sample each exposure](../play/observed-flight.js) from the preceding
  physics tick on a copy of the state. Scores exclude ground and all
  later frames. Incomplete windows have blank RMS.
  Fitted shots share the seeded spin setting and preset nose angles.
  The AI control uses the prerecorded target. The early fit uses only
  early disc samples, verified by changing all later image positions.
