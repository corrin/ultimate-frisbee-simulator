# Which velocity explains U9’s run into the cut?

## Test before comparing the starts

Check the [opening at 11.8 s](../../examples/square.json) using only cap images through native frame 660. O14's later reception provides a clock alignment, an offline reference. With a three-frame shift either way, frame 660 still precedes the [slice boundary](../../examples/square-camera.json). No player receives the images, alignment, or later rows.

The white cap is distinguishable in a narrow strip in the left camera during the approach. The shadow runs into other players and the right camera misses the beginning. Check the published manual marks at 636–660 and retain missing or ambiguous observations. Use OpenCV connected component centroids at grayscale threshold 106, then 96 and 116. These choices follow an image survey at six-frame intervals. Keep the same strip and minimum four-pixel area at all thresholds. Do not fill gaps. A threshold that confuses the cap with the crowd, jersey or a second cap is unusable.

Check three velocities available at 118. Compare the half-second average in the fixture, the last two positions and the three-position quadratic derivative in the viewer against the same image movement. Report the tracker export and adjacent difference separately as retrospective controls. Project each velocity from the same starting location through the published camera registration. Fit the slope on exactly the same usable observations for each. Use 0.2, 0.3, 0.4 and 0.5 s of history, at least six marks, cap heights 1.4, 1.7 and 2.0 m, and the three clock settings from [the centred check](../../M03.md). Report the relative error of the rates in pixels per second. Compare the movement of the tracked positions across the whole approach as a separate check on time and identity.

This tests a constant velocity hypothesis over each preceding window. Braking, leaning, rising and running on a curve can each invalidate that approximation. A preference that changes with the window or calibration cannot settle the opening. Keep the original cut, thresholds and timings intact. No adoption as a 3D reference without independent depth evidence.
