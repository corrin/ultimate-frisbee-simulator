# Where do the large velocity changes come from?

**The worst short jumps point into the camera view.** D8 on the short return changes from (3.3, 6.8) to (4.2, 4.2) m/s on consecutive 100 ms intervals either side of line-up 65. This is a vector change of 2.75 m/s. The component along the ground from the right camera to D8 accounts for 2.69 m/s. The transverse component is 0.58 m/s. D2 on the later return has a 2.83 m/s change at 123 with 2.82 m/s along the depth axis. At this time the original view also puts D2 behind a cluster of other players.

This is a signature of unreliable depth. Real players can run into or out of the picture. The [UFATrack methods, Appendix D.2](https://arxiv.org/pdf/2603.06585#page=30) describe manually reconciling identities while retaining bounding-box positions. They do not report independent absolute positional accuracy. The left and right views at the short return cover different parts of the field. The second camera cannot triangulate D8 there.

## A directional check

At each original 10 Hz position compare the mean velocity on the preceding interval with the mean on the next one. Take the absolute projection of the difference onto the horizontal ray from the camera to the player. Count a change as aligned if that projection exceeds 90% of the magnitude. The perpendicular and field-axis controls use the same threshold. The exploratory 1.5 m/s cutoff describes the data, without imposing a human limit. [All thresholds and three camera calibrations](cut-depth.csv)

| Change above | Four passes, along ray / total | Other right-side changes, along ray / total | Other, across ray | Other, along field x / y |
|---|---:|---:|---:|---:|
| 0.5 m/s | 259 / 350 | 1,292 / 1,729 | 86 | 122 / 909 |
| 1 m/s | 99 / 109 | 538 / 597 | 5 | 8 / 333 |
| 1.5 m/s | 30 / 30 | 195 / 209 | 1 | 1 / 113 |
| 2 m/s | 8 / 8 | 74 / 83 | 0 | 1 / 43 |

The four passes contain 700 overlapping triples. The other 3,576 triples in the table are from the same clips 2 and 5 with middle x at least 60 m. All three lineups must fall outside the four throws. The two alternate camera calibrations give 195 and 194 out of 209 for the 1.5 m/s screen. Movement and repeated errors are correlated. These counts cannot establish a probability of sensor failure.

## Would replacing the tracks improve them?

Keep all 14 runners in each throw. Compare the published metres with three retrospective estimates computed on whole clips. Alternate two 5 Hz inputs to withhold each of the 812 player positions once. For this test the original control is the chord between adjacent retained positions. No calculation in that column sees the hidden sample. In a separate full-rate test count changes to the original tracks and large velocity jumps. [Per-player results](track-alternatives.csv)

| Estimate | Withheld RMS | Worst withheld miss | Withheld above 10 cm | Full-rate changes above 10 cm | Jumps over 1.5 m/s |
|---|---:|---:|---:|---:|---:|
| Published track | 3.7 cm | 15.7 cm | 11 | 0 | 30 |
| 1 Hz low pass | 6.3 cm | 29.8 cm | 81 | 77 | 3 |
| Field spline | 2.7 cm | 11.1 cm | 2 | 0 | 27 |
| Range spline | 2.9 cm | 11.1 cm | 2 | 0 | 28 |

* [Linke, Link and Lames](https://pmc.ncbi.nlm.nih.gov/articles/PMC7064167/) compared football optical tracking at 25 Hz with motion capture, used a reconstructed pelvis and selected a 1 Hz cutoff after residual analysis. Here SciPy applies a fourth-order Butterworth filter forward and backward with cubic interpolation to missing instants. This is a transfer test. Their multi-camera hardware, accuracy and cutoff validation do not carry over to this footage.
* [SciPy’s smoothing spline](https://docs.scipy.org/doc/scipy/reference/generated/scipy.interpolate.make_smoothing_spline.html) chooses smoothing by generalised cross-validation. Compare filtering field x and y with filtering horizontal camera range only. The latter retains the observed direction at full rate. For a withheld position its direction comes from the bracketing chord. A strong relationship between adjacent observations can make an erroneous cut predictable.

The low pass moves D8 by up to 19.7 cm on the short return. On the chase it also reduces the closest D7–O11 spacing from 37.0 to 33.7 cm. Both are well inside the motor's 64 cm separation. The field spline leaves D8’s jump at 2.74 m/s. A small interpolation error is compatible with a velocity error above 1 m/s.

## Check against the recording

Use the same two pose models and photographs as the [turn review](facing.md). Take the horizontal distance between the point on the field and the line through the estimated hips, allowing any height. Even the best depth choice cannot reduce that perpendicular component. This comparison is largely insensitive to motion along the camera ray. [All 8,400 sightline comparisons](track-sightlines.csv)

On 244 intervening views, including uncertain identities and partially hidden hips, the primary calibration gives these medians. Restricting to the 70 supported shirt views gives medians of 8.9–9.4 cm. The two checkpoints use the same images and crops. They can make correlated mistakes.

| Estimate | Soccer model | Body7 model | Views above 10 cm, soccer / body7 |
|---|---:|---:|---:|
| Published track | 11.47 cm | 10.68 cm | 131 / 128 |
| 1 Hz low pass | 11.02 cm | 10.63 cm | 134 / 126 |
| Field spline | 11.52 cm | 10.72 cm | 131 / 127 |
| Range spline | 11.47 cm | 10.68 cm | 131 / 128 |

Neither the film nor the interpolation trial identifies the right depth correction. Retain all recorded errors. Independently synchronised views of the same half or a tracked reference rig would distinguish a braking step from an apparent change of depth. This comparison changes neither player coordinates nor motor velocities. Run `.venv/Scripts/python.exe depth_review.py` after the [shirt checks](facing.md#repeat).
