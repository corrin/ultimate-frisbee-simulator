# Can an airborne start predict the rest of six drone-recorded passes?

## Comparison plan

Use the [Iwashita 3-on-3 example](https://github.com/shunsuke-iwashita/USO/tree/2814d74300b7cd4b790840572eeba1dbfe27bb6d/assets/1_1_00) and its [drone recording](https://drive.google.com/file/d/1S9P-a0FNUQCdWEBvM1q3REHFLCkvBcqY/view). The [six event intervals](../examples/drone-passes.json) define candidate passes. Pass 2 supplies the development case for clock, field and disc extraction. The other five are for transfer. The initial survey included a contact sheet and event coordinates from this sequence. This checks prediction across passes in one game, with the same camera and people.

* Score the bright plate directly in the video. Keep its screen position and the ground projection distinct. A line between tracking annotations cannot count as a fresh observation. Mark occlusions and ambiguous regions. Test clock alignment on pass 2 before applying it elsewhere.
* Estimate 3D position only with separately observable depth information, such as a matched shadow and field calibration. Examine the stability of that estimate. If only screen information survives, restrict tests to projection and retain release height and tilt as unknowns.
* Split at the temporal midpoint of each annotated pass. Use complete early measurements only through that time, at least six distinct exposures. Compare the remaining clean observations, requiring at least four. Retain all failures, including premature landing. Use the same early and late exposures for each candidate.
* Compare a constant velocity baseline, the unmodified game and TDisc's UltraStar in still air where the inputs allow it. Use RMS distance over later observations and final error. Compare claims against sensitivity to timing, early starting state and calibration. Withhold catch, intervention and throwing ability conclusions.

After developing on pass 2, lock the same area limits, timing and
forecasting choices for passes 1, 3, 4, 5 and 6. Require single plate and
shadow components of 65–145 pixels each and omit transfer endpoints.
Use 1.6 m median head height as the central camera hypothesis. Make
the primary choice for each engine by minimum combined early plate
and shadow error among its converged forehand, backhand and push
estimates. Test the game at 120 Hz and TDisc with those same starts,
then repeat the game at 240 Hz. Score only complete late windows.
Keep early landings as failures. The line extrapolates the last six
early pairs in 3D. The primary outcome is RMS plate error in the
original images. Also report the shadow, estimated 3D and last-frame
errors. The different models can imply different apparent grips.

## What the camera saw

Open [Measured throw](../Play.html#flight), choose **Drone · 3 on 3** pass 2 and use **Choose by early fit**. Changing the launch model can reverse which engine finishes closer. Both live game rates run from the same position, velocity, orientation and spin. TDisc and the no-air control replay saved predictions. At a later start you can keep the game's estimated state or use the last six pairs to estimate position and velocity. The CSV includes missing exposures and both pixel and metre errors.

[TDisc](https://github.com/TDisc/FrisPy/tree/ec3d950d17f581ee07372a84e8cd9d13077c9820) wins all four image comparisons with its own estimated launch. **Keep the live engine for play.** On pass 2 the game estimates a backhand. With that same state TDisc misses by 40.10 px RMS, versus 15.09 for the game. TDisc estimates a push. With that start the game misses by 120.90 px versus TDisc's 11.59. The apparent type disagrees on every eligible pass. We have no measured release, wind, spin, tilt or disc model here.

| Pass | Early frames through cut → last | Pairs early / late | Line px | Game px | TDisc px | Game / TDisc last px |
|---|---|---:|---:|---:|---:|---:|
| 1 | 29–38 → 47 | 10 / 8 | 2.41 | 2.28 | 1.40 | 3.78 / 2.29 |
| 2, development | 147–181 → 213 | 33 / 32 | 27.01 | 15.09 | 11.59 | 30.52 / 15.62 |
| 3 | Too few early pairs | 1 / 6 | — | — | — | — |
| 4 | 408–424 → 439 | 16 / 12 | 14.36 | 10.99 | 8.89 | 17.99 / 13.86 |
| 5 | Too few pairs | 1 / 0 | — | — | — | — |
| 6 | 835–841 → 851 | 7 / 6 | 9.06 | 1.10 | 0.23 | 1.82 / 0.36 |

| Pass | Game / TDisc type | Shadow RMS px, game / TDisc | Estimated 3D RMS m, line / game / TDisc | Last gap m, game / TDisc |
|---|---|---:|---:|---:|
| 1 | forehand / backhand | 0.96 / 1.69 | 0.183 / 0.070 / 0.050 | 0.116 / 0.083 |
| 2 | backhand / push | 21.49 / 11.18 | 1.858 / 0.465 / 0.534 | 1.008 / 1.086 |
| 4 | backhand / push | 15.26 / 16.41 | 0.421 / 0.674 / 0.552 | 0.997 / 0.801 |
| 6 | push / backhand | 1.11 / 1.24 | 0.226 / 0.050 / 0.029 | 0.093 / 0.056 |

The straight line beats both engines on inferred 3D position for pass 4. The smallest errors on pass 6 are below our ability to locate the true centre. The three transfer windows last 0.30 to 0.50 seconds after the last fitting pair. These are short forecasts from a single movie seen by the analyst. They cannot qualify a catch, identify a grip, or establish generalisation to other games.

## Observations and timing

[Iwashita and colleagues](https://www.researchgate.net/publication/383879446_Space_evaluation_based_on_pitch_control_using_drone_video_in_Ultimate) describe the 54 × 20 m field, manual tracking and their study of space and scoring opportunities. The published coordinates include straight interpolated runs. Use them to find each pass in the 1920 × 774 movie, then measure the bright disc and its shadow from the images. The authors' outcome is different from the flight prediction tested here.

* In the windup and first half of pass 2, 41 distinct plate components give [clock residuals](drone-clock.csv) of 0.77 px RMS at track index `240 + 2n` for zero-based exposure n. Adjacent 60 Hz ticks give 2.05 and 1.81 px. Separate linear fits to the two image axes supply approximate search centres.
* Look within 35 px for a single moving component, grey level at least 200 and at least 28 brighter than the preceding nine-frame median. Search for a darkening of at least 15 within 7 px of the shadow ray and 12–225 px along it. Check both areas. Discard the two transfer endpoints of each nominal interval and [three visual exclusions](../examples/drone-passes.json). At 343 and 344 a shadow touches a shoe. At 664 the apparent shadow belongs to a player. [All 187 exposures](drone-coverage.csv) include 132 accepted pairs. Keep the [raw and registered pixels](../examples/drone-sightings.csv) separately.
* The 30 Hz file shows a common disturbance in [all six players](drone-steps.csv). Measure motion independently of the disc using OpenCV Lucas–Kanade between consecutive frames. Require each nine-frame local median to exceed 1.25 px and every ratio to be under 0.75 or over 1.25. At frames 382, 436 and 437 the median ratios are 0.507, 1.558 and 0.519. Rounding twice each ratio gives intervals of one, three and one 60 Hz ticks respectively. Use two elsewhere. This check cannot exclude smaller errors or ones during slow movement.
* This clock correction followed the initial transfer run. It changes the timing of frame 436 within pass 4, with no change to the early and late paired sets. [Disc-to-annotation RMS](drone-sync.csv) falls from 6.27 to 1.85 px on pass 4 and from 6.67 to 1.80 on pass 6. With equal presentation intervals, pass 4 appears to jump from 15.19 to 4.01 m/s in successive steps. The exposure times give 10.13 and 8.01 m/s from the same sites. Retain the equal-interval comparison under `presentation`. Neither the camera time estimates nor the annotations are observations for an autonomous player.

## Height uncertainty

OpenCV tracks 23 [turf landmarks](../examples/drone-field.json) against frame zero and [registers](../examples/drone-registration.csv) each view with a planar homography. The 204 registrations retain 19–23 points each with at most 0.31 px inlier RMS. This cannot remove parallax above the turf. The main scale assumes the penalty mark and eight corners of a marked football pitch follow [IFAB Law 1](https://theifab.com/laws/2025-26/the-field-of-play/). Turf RMS is 1.66 px. The alternate scale uses four Ultimate corners. Field axes run right and down from an approximate origin. Avoid absolute position claims.

The ray through each head and its shadow helps estimate the common sunlight direction. The 23 manually marked pairs constrain player heights **as fractions of camera distance**. The crop prevents using a [nominal Mavic 3 focal length](https://www.dji.com/support/product/mavic-3) directly. Treating the 1920 pixels as the full width of the 24 mm equivalent image implies a median head height near 0.6 m. Six additional approximate player verticals constrain horizontal camera location. Projecting the other six to the feet misses by 3.49–24.79 px, median 16.72. Lean and marking errors matter.

[Changing median head height](drone-field.csv) from 1.4 through 1.6 to 1.8 m gives effective camera distances of 85.2, 97.4 and 109.6 m with identical shadow residuals. These are choices of scale. Actual camera altitude remains unknown. [All six reconstructions](drone-sites.csv) include the alternative field, low and high reference heights and sunlight estimates from player marks through or after frame 175.

## Launch and ground contact

Use the [same free-speed fitting procedure as the UFA passes](pass-predictions.md), with the speed between the first and sixth accepted positions as an additional starting guess. SciPy least squares fits position, heading, speed, elevation, bank and nose to four pixel coordinates per exposure. Use still air and the same spin command 0.9760047121. It is an input assumption. Exclude the [rotation-sensitive model](flight-heading.md). [All 421 result rows](drone-forecasts.csv) include 383 complete predictions, 22 early landings and 16 insufficient windows. Rows share footage and launches.

For each game's selected start the 240 Hz plate RMS differs from 120 Hz by at most 0.005 px. Changing the head scale or the player calibration subset gives 15.1–17.5 px on pass 2. At the lowest spin command the selected game backhand lands early. Moving the split by one track tick changes the selected game family on pass 1. Only offsets that change the observations are listed. No parameter of either engine was adjusted to the movie.

**Failure case** Pass 2, TDisc backhand estimate, game at 120 Hz. First ground contact occurs 1.950 s after frame 147. The disc is still moving on the ground at the next exposure, 206. Stop the aerial path and withhold the full-window score. All four affected first-pair comparisons, including the 240 Hz run and two TDisc trajectories, are excluded as landings. The [regression](../test_drone_pass.py) saves the launch. The [offline tests](../play/drone-flight.test.js) check the 72 model and launch combinations, the timing change and later moving starts.

## Reproduce

Use the [project flight dependencies](pass-predictions.md), Python 3.12.14, NumPy 2.5.5, SciPy 1.18.1, OpenCV 5.1.0, Node 24.19.0, disc 5a18530 and TDisc ec3d950. To measure from the movie, place the authors' [USO tree](https://github.com/shunsuke-iwashita/USO/tree/2814d74300b7cd4b790840572eeba1dbfe27bb6d) under `upstream/USO` with the two CSVs from `assets/1_1_00`. The first two commands require the unmodified video matching the [recorded SHA-256](../examples/drone-passes.json). Skip those commands for the supplied measurements.

```sh
python drone_pass.py path/to/1_1_00.mp4
python drone_clock.py path/to/1_1_00.mp4
python drone_forecast.py
python drone_replay.py
python -m pytest -q test_drone_pass.py
node --test play/drone-flight.test.js
npm run build
```
