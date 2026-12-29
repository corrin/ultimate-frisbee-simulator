# Can we use a pass when the shadow disappears?

## Test before using a missing shadow

Use all six [drone events](drone-passes.md). Keep the complete-pair comparison intact. On passes 1, 2, 4 and 6 take exactly those same early and late exposures but retain only the first early shadow. On 3 and 5 keep only the plate when the shadow overlaps a player or disappears. Do not fill empty images. Score the later plate centres in their original pixels with the same time correction and midpoint split. This is exploratory work on reviewed video.

For 3 and 5 apply the same 65–145 px size limit **before** testing plate uniqueness. The images suggest the narrower search can distinguish the disc from a small white glove. Omit 338 due to possible hand contact. Use 339–346 to forecast 347–353. Use 657–665 to forecast 666–671 on pass 5. At 669 the disc blends with a field line. At 668 and 670 only a partial plate is visible. Mark those two centroids and report the error without them too. Three clean late images cannot satisfy the original four-image minimum. Withhold the pass 5 comparison from any ranking.

Compare the same unmodified engines, spin command, airborne launch ranges and early-fit selection as the paired test. Allow one early pair in the fit. Remove even that shadow for a second test. Seed the solver from the same constant-height projection for both tests. In both cases compare with straight and quadratic extrapolation of the last six registered image positions. Never give later observations to the fitter. Use the same measurements for all predictions. Keep failed fits and early landings. Do not derive 3D labels or claim release height, spin, grip or possession from the forecasts.

## What the camera can tell us

A single shadow helps fix the vertical scale on pass 2. With it, the two fits put the disc 1.29 and 1.30 m above the grass at frame 147. Without it, the same models start at **9 cm and 20.72 m**. Both of the latter fits miss the early plate centres by less than a pixel RMS. Neither reaches a parameter bound. Reject an image-only estimate as evidence of a particular 3D starting state.

For each model choose the converged style with the lowest early pixel RMS including any retained shadow. Keep that choice if it hits the ground. Each pair below gives the game's 120 Hz result followed by TDisc. Errors are RMS distances in pixels to later plate centres. The last columns extrapolate positions directly in the registered image.

| Pass | Early / late | One shadow | No shadow | Line | Quadratic |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 | 10 / 8 | landed / landed | 1.01 / no fit | 2.50 | 4.99 |
| 2 | 33 / 32 | 17.44 / 2.90 | 17.00 / 8.54 | 26.81 | 6.63 |
| 3 | 8 / 7 | 0.93 / 1.26 | 1.77 / 1.79 | 3.23 | 3.28 |
| 4 | 16 / 12 | 6.92 / 4.04 | 5.74 / 3.96 | 14.10 | 3.99 |
| 5 | 9 / 5 | 1.76 / 1.77 | 1.59 / 1.63 | 2.26 | 2.38 |
| 6 | 7 / 6 | 1.91 / 1.72 | 0.48 / 2.38 | 8.32 | 1.59 |

On pass 1 both one-shadow winners reach a parameter limit and [touch the grass](rim.md) at 0.392 and 0.372 s. On pass 3 the paired exposure is 341. Both one-shadow predictions beat the two image extrapolations. Omitting the shadow improves early residuals but puts the opening disc at 7.16 or 4.19 m and makes both late forecasts worse. On pass 5 the pair is 658. Keeping only the three clean late plates gives 1.59 / 1.62 with one shadow and 1.44 / 1.45 without. Leave this event out of model selection. The six flights give too little evidence for a general winner.

[All 210 rows](drone-plates.csv) include 156 complete forecasts, 45 that land early and nine failed fits. The rows share footage. They include 240 Hz checks and transfers of the same launch between engines. No fit needed to discard a grounded derivative probe in this set. [Three additional plate marks](../examples/drone-plates.csv) supplement the existing measurements.

## Repeat or inspect

Use the [paired pass environment and camera data](drone-passes.md#reproduce). Run `python drone_partial.py` to fit from those measurements, or pass the same video path as an argument to repeat the measurement review too. Then run `python drone_replay.py` and `npm run build`. Open [Play.html](../Play.html#flight), select a drone pass, switch the shadow input and compare trajectories or export the exposure table. The fitted window is a retrospective estimate. No player receives any of these images or parameters as a decision input.
