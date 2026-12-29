# When did the disc leave the hand?

The holder changes in UFATrack are useful comparison points. Subtracting
a flight time from each change can leave a thrower pivoting with an
empty hand. In Q2 clip 5, O6’s third pass is already clear at camera
frame 465. By frame 477 the disc is at (1207, 442) pixels, about 113
pixels left of its position at 465. These exposures correspond to
tracking frames 81 and 85 on the nominal clock. A mock release at 85
misses at least 0.4 s of visible motion.

Use [release orders](../examples/possession-windows.json) tied to the
[two videos](../examples/pass-cameras.json). In [Choose a slice](../Play.html#motion)
select **Inspect O6’s pass** to see the previous second of paired camera
estimates in blue and a grip-angle trial in gold while it is in flight.
At tracking frame 25 the first pass is about 2.58 m above the turf
under the primary camera solution. Measurements are for review only.
They cannot steer the disc or enter an athlete’s observation.

## Two separate clocks

The source files are [right camera 4](https://drive.google.com/file/d/10B1JIlg9EV_ThdbAhfw4s9tQOIQeK-_m/view)
for clip 5 and [right camera 2](https://drive.google.com/file/d/1N6kGO6e_keU5xXKMHF6MioA3kMM7rshT/view)
for clip 2. Count decoded 1920 × 1080 exposures from zero. Use 1001/30000 s
per exposure for flight. Compare each 10 Hz tracking index f to the
nearby exposure 222 + 3f or −9 + 3f respectively. The negative origin
for clip 2 puts its earliest tracking samples before this file starts.
The difference between three exposure periods and 0.1 s accumulates
to 18.4 ms across 184 tracking intervals. Do not infer contact to
millisecond precision.

Use OpenCV 5.1.0 to track features in the stands and railings outside
play against the calibration exposure at 264 in camera 4. Across [ten
checks](pass-camera-stability.csv), 178–186 of 200 feature locations
agree with a partial affine transform to within the 1.2 px inlier
threshold. The two probes at (500, 460) and (1200, 460) shift less
than 0.4 px. Keep the same [projection](camera-flight.md) for both
clips. This checks camera movement. Field calibration error remains.

Mark approximate feet at five other exposures per clip and project
the recorded positions at each of nine offsets from −4 to +4 tracking
samples. Compare horizontal RMS in pixels, weighted by number of
players. Repeat after removing the throwers and receivers on that
sequence. Identities are approximate and informed by the tracks.
The [full table](pass-clock.csv) includes the alternate radial lens,
vertical residuals and worst player per exposure.

| Clip | Players included | Marks | −1 tick | Chosen | +1 tick |
|---|---|---:|---:|---:|---:|
| 5 | All marked | 56 | 14.47 | 6.55 | 7.10 |
| 5 | Exclude 6 and 10 | 46 | 13.96 | 6.36 | 6.59 |
| 2 | All marked | 52 | 15.19 | 13.32 | 15.66 |
| 2 | Exclude 9, 11, 12 and 13 | 35 | 17.76 | 15.80 | 17.70 |

Both lenses and both groups favour the chosen clock in each clip.
The fit does not establish every track. At exposure 411 of clip 2,
the projected feet of D4 and O6 are about 54 and 61 px left of the
manual marks. Keep the measurements and flag these positions for
review. No timing correction, identity swap or velocity change is
applied to an individual runner.

## Release and arrival

The [ten brackets and replay results](possession-windows.md) use
hand proximity and separation in the images. Round the middle estimate
to the nearest tracking sample and include the adjacent sample on
either side. They are sensitivity checks. A late sensitivity can place
a pivot after separation. Avoid treating a change in contact between
these runs as a defensive effect.

The [169 additional disc observations](../examples/short-passes.csv)
cover the nine passes following or separate from the
[opening arc](shadow-pass.md). Of these, 66 also have an identifiable
shadow. Use the same nine prior background samples, component thresholds
and search radii as on the opener. Interpolation of the manual search
windows locates candidate regions only. Reject ambiguous detections
and the listed overlaps. Leave observations without shadows in image
space. Movement against a jersey or a reversal near the hand cannot
establish possession.

The [new timing comparison](return-contact.csv) keeps all nine
combinations of the first two releases. Changing only the second
release from frame 62 to 63 produces a 6/10 warning at 6.600 s for
opening frame 14. The [regression](../play/slice.test.js) also checks
the 6.525 s warning when O10 is held through frame 65. Results based
on a release at frame 85 in this clip or 142 in clip 2 cannot support
training labels, physical possession or tactical rankings.

## Reproduce

Run the following from the repository root with Python 3.12.14,
NumPy 2.5.5, SciPy 1.18.1, OpenCV 5.1.0, Node 24.19.0 and the
[local disc fork](../play/README.md). The hash check uses the original
videos. No footage is distributed with the observations.

```sh
python pass_clock.py path/to/right4.mp4 path/to/right2.mp4
node play/check-possession-windows.js
node play/check-throw-motion.js
node --test play/slice.test.js play/motion.test.js play/throw-motion.test.js
python -m pytest -q test_pass_forecast.py
```

Omit the paths to check the clocks from the stored foot marks.
The [flight comparison](pass-predictions.md) describes the limits of
reconstructing the additional arcs.
