# Do the simulated disc and run line up in the original camera?

## What the comparison can show

Compare the same 14-player trajectories and disc used in [Read the pass](airborne-slices.md) with their appearance in the Q2 right-camera recordings. Check clip 2 pass 4 (frame 141), clip 5 pass 1 (frames 17 and 18) and clip 5 pass 2 (frame 66). Hold the approach, response, step size and launch fixed. Check the projected position of the disc, the selected runner and the D8–O14 pair. Keep the earlier inferred flight and measured later sites separate. The field camera never feeds the players.

Use the [fixed lens](../camera_flight.py), the middle clock alignment and the [sun direction](../return_flight.py) from the existing independent pass checks. Render the actual poses and full rim orientation. Require agreement with OpenCV projections to within 0.001 px when converting camera coordinates to a Three.js view. That tolerance checks the coordinate conversion alone. The field calibration, timing and player identities remain uncertain.

Verify the original files against [the recorded digests](../examples/pass-cameras.json). Compare corresponding frames at the recording's native 30000/1001 Hz. Match each exposure to its nearest simulation tick and disclose any end rounding. Never extend execution past a stop. Use the same crop in both panels. Do not tune the lens, lighting, clock or runner input against these comparisons. Keep the source video and any composite containing its frames local.

## Inspect a play

Open [Read the pass](../Play.html#read) and choose **Match camera**. The simulation uses the same view as the recording. Gold shows the simulated plate and teal the selected runner's ground position. White dashes mark the disc centre where it was read from the recording. Violet marks the recorded runner on exact 10 Hz ticks only. **Full frame** shows the whole field of view. **Play** and **Player** crop around the simulated runner. − and + step one camera exposure. **Inspect stop** switches to the actual last physics tick.

The [camera comparison](../play/field-view.js) is for the spectator. The player's private view still comes from their eye position 100 ms earlier. No camera frame or mark enters [play execution](../play/read-pass.js).

### Optional private copy with both images

To add [O9’s second camera](reception.md) to the same viewer, include the
[league highlight](https://www.youtube.com/watch?v=Sp59VpBLi4w&t=52s)
as `data/reference/video/Sp59VpBLi4w.mp4` before making the local copy.
The [input description](../examples/reception-views.json) records the exact
file hash. The review uses FFmpeg to extract this angle. Open
`artifacts/Review.html#hands` locally and choose **Broadcast**. The
simulation can use that angle without the footage.

With the [development checkout](../SETUP.md), place the original [clip 2 right view](https://drive.google.com/file/d/1N6kGO6e_keU5xXKMHF6MioA3kMM7rshT/view) at `data/reference/video/uf3.mp4` and the [clip 5 right view](https://drive.google.com/file/d/10B1JIlg9EV_ThdbAhfw4s9tQOIQeK-_m/view) at `data/reference/video/q4r.mp4`. The latter includes material preceding clip 5. Both are from [OpenSTARLab UFATrack](https://github.com/open-starlab/UFATrack/tree/ca55b4d5b1dbffe091d375d6fc009419089de3bf). Use files you have permission to review.

```powershell
.venv/Scripts/python.exe field_view.py
npm run build
.venv/Scripts/python.exe field_view.py --local
```

Open `artifacts/Review.html` locally. The [export](../field_view.py) checks the SHA-256 digests, image dimensions and native frame rate, then keeps 130 WebP stills at quality 95 in that private copy. It includes frames 410–440 for clip 2 and 273–333, 419–434 and 582–603 for clip 5. No upload or web server is required. Use the supplied camera files or specify their folder with `--videos`. The repository copy of Play.html contains the geometry and measured coordinates only. Keep the private copy out of version control.

## Measured comparisons

The fixed lens has 4.294 px RMS calibration error. The [OpenCV cross-check](../test_field_view.py) passes the 0.001 px conversion tolerance for all 66 opening states. [Camera stepping](../play/field-view.test.js) covers all 33 starts at both physics rates. It clamps the tick to the actual trial, so an exposure on the edge of a window can be further from the displayed tick than half a step. The controls report the time difference. A frame number is a zero-based index in its source recording.

For the four examples below use **Check left** at 120 Hz. The same screen area is shown in each panel of the private copy. The left panel uses decoded video and the right panel the game's moving poses, grass, fitted sun direction and oriented disc. The light and shirts are approximations. An image gap is measured in original pixels before any crop. The clock bracket can shift the comparison by one or two source frames.

| Clip, pass, tracking start | Launch | Camera frames | What to inspect |
|---|---|---|---|
| 2, 4, 141 | Forehand | 413–440 | O9's first pursuit is at +0.55 s. The plate is 3.6 px from the measured centre at 429. There is no centre mark at 440. O9 finishes 1.43 m from the track. |
| 5, 1, 18 | Forehand | 276–291 | Select D8. O14's shoe and D8's shin intersect in the model at 0.50 s. Depth remains uncertain in the image. |
| 5, 2, 66 | Backhand | 419–428 | At 428 the simulated disc is 22.6 px from its measured centre. The nearest tick is 36. The [thumb intersection](body-clearance.md) is one tick later. |
| 5, 1, 17 | Forehand | 273–333 | O10 keeps the opening heading. At 333 the disc misses by 152.1 px. O10 is 9.34 m from the track. The gap to D9 is 3.27 m against 0.71 m recorded. |

These are comparisons with a selected recording. Neither the contact locations nor the flight and player errors establish a legal catch. The [simulation-only demo](in-flight.mp4) contains no camera frames.
