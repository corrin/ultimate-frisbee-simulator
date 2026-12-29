# Which velocity explains U9’s run into the cut?

## Test before comparing the starts

Check the [opening at 11.8 s](../../examples/square.json) using only cap images through native frame 660. O14's later reception provides a clock alignment, an offline reference. With a three-frame shift either way, frame 660 still precedes the [slice boundary](../../examples/square-camera.json). No player receives the images, alignment, or later rows.

The white cap is distinguishable in a narrow strip in the left camera during the approach. The shadow runs into other players and the right camera misses the beginning. Check the published manual marks at 636–660 and retain missing or ambiguous observations. Use OpenCV connected component centroids at grayscale threshold 106, then 96 and 116. These choices follow an image survey at six-frame intervals. Keep the same strip and minimum four-pixel area at all thresholds. Do not fill gaps. A threshold that confuses the cap with the crowd, jersey or a second cap is unusable.

Check three velocities available at 118. Compare the half-second average in the fixture, the last two positions and the three-position quadratic derivative in the viewer against the same image movement. Report the tracker export and adjacent difference separately as retrospective controls. Project each velocity from the same starting location through the published camera registration. Fit the slope on exactly the same usable observations for each. Use 0.2, 0.3, 0.4 and 0.5 s of history, at least six marks, cap heights 1.4, 1.7 and 2.0 m, and the three clock settings from [the centred check](../../M03.md). Report the relative error of the rates in pixels per second. Compare the movement of the tracked positions across the whole approach as a separate check on time and identity.

This tests a constant velocity hypothesis over each preceding window. Braking, leaning, rising and running on a curve can each invalidate that approximation. A preference that changes with the window or calibration cannot settle the opening. Keep the original cut, thresholds and timings intact. No adoption as a 3D reference without independent depth evidence.

## Follow the disagreement before judging the motor

A review of the approach shows a moving cap separated from the other players until it meets the midfield cluster. Compare its position and those of neighbouring players at 603, 633 and 660 at the same three clock offsets and heights. Measure pixel errors directly.

Use the earlier clear pairs from 450 through 612 to estimate how far along the field that cap travels. Use the [O6 shadow method](../shadow-pass.md), with sunlight from other people at 360, 450 and 540. Withhold each group of calibration marks in turn and stress the four image coordinates by ±1 pixel at the crown and ±2 pixels at the tip. Compare speed along the field over the 48 frame intervals from 564 to 612 against the track. This window ends before the shadow overlaps another player. Do not extend its velocity to 118 or replace the locked reference. Time, marking and player association remain uncertain.

## What agrees with the image?

The three-position start comes closest in **102 out of 102** usable combinations. Even this start misses the cap velocity by 29.0–40.1 px/s. At threshold 106, nominal clock, 1.7 m and 0.3 s there are 14 usable images. The cap moves right and down at (160.3, 3.2) px/s.

| Input | Field velocity (m/s) | Projected velocity (px/s) | Error (px/s) |
| --- | ---: | ---: | ---: |
| Half second | 2.88, −0.88 | 98.9, −2.4 | 61.7 |
| Two positions | 3.40, 0.90 | 118.8, 2.8 | 41.6 |
| Three positions | 3.60, 1.45 | 126.1, 4.4 | 34.2 |
| Export, retrospective | 3.32, 1.05 | 116.2, 3.2 | 44.1 |
| Adjacent, retrospective | 3.55, 1.60 | 124.6, 4.8 | 35.8 |

The [centroids](../../examples/u9-cap.csv) cover 60 of 61 exposures at 106. Each of the five manual checks is within 1.5 px. At thresholds 96 and 116, coverage is 58 and 57. Six of the 108 combinations have fewer than six observations, so all five errors are blank in those cases. The [full results](cap-entry.csv) include the 27 longer comparisons. Over the last second the primary horizontal rate is 161.7 px/s. Projecting the tracked positions at matching times gives 84.4 px/s.

## Is the whole camera displaced?

In the [neighbouring heads](cap-neighbours.csv) comparison, the primary projection at frame 603 puts U9 80.9 px to the right of the cap. Horizontal errors for the other five players range from −19.5 to +3.7 px. At 633 U9 is 39.1 px ahead and by 660 only 10.3 px ahead. All nine clock and height combinations put U9 over 75 px ahead at 603 and each of the other five within 40 px. That pattern contradicts a common horizontal offset.

The [shadow review](cap-approach.csv) puts the cap 7.14 m behind U9's projected x at 450, 4.78 m behind at 540, 2.49 m behind at 600 and 1.99 m behind at 612. Its estimated height over these four exposures varies from 1.71 to 1.76 m. The primary rate along the field over frames 564–612 is 4.56 m/s, against 2.17 in the track. Combining the extreme marking offsets at either end and omitting each calibration group in turn gives 4.39–4.72 m/s. Varying the clock gives 2.16–2.18 m/s for the track. These ranges describe a sensitivity check on approximate marks, without a probability interpretation.

This discrepancy is present **before** a simulator takes a step. A head can move relative to the body. The time range of the last usable shadow ends about 0.85 s before the proposed start. The cap may be assigned incorrectly. Keep both the motor failure and the unresolved reference. Do not tune a player to close this gap.

## Repeat

Use the [flight environment](../pass-predictions.md) with NumPy, SciPy and OpenCV and run `npm ci`. Run `python cap_entry.py` from the repository root. To repeat extraction, append the path to the [left recording](https://drive.google.com/file/d/1ZxJgVNPAlhX-gEHT6s0h5vxIbXLHg77h/view). The script verifies its SHA-256. The [nearby heads](../../examples/u9-neighbours.json) and [early shadows](../../examples/u9-approach.json) are approximate manual references. The [opening check](../../play/check-cap-entry.js) calls the viewer's `positionFrame` using rows 108–118 with exported velocities withheld. Run `python -m pytest -q test_cap_entry.py`.
