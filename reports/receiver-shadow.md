# Was the pass out of O10’s reach?

## Decision before measuring the runners

At video frame 333 O10's [position tag](../data/2_5.csv) and the [disc estimate](../examples/clip5-reception.csv) differ by more than two metres in the ground plane. Their predicted and measured horizontal pixels are just nine pixels apart. Check the site of the catch independently of the flight and runner models. This is a review of Q2 clip 5. The receipt and the late images have already been seen.

Use the [same right camera](https://drive.google.com/file/d/10B1JIlg9EV_ThdbAhfw4s9tQOIQeK-_m/view) and the [shadow method](shadow-pass.md) for the dark receiver and the disc. Take the top of O10’s head and the tip of its shadow on every third frame from 297 to 348 where distinguishable. Record D9 separately if visible. Keep ambiguous assignments separate. Test the primary camera, its radial variant and a fit to field marks without players. Repeat with the two sets of sunlight marks separately. Test the [D10 corner perturbations](d10-camera.md) where the head and shadow can be read. Compare projected feet with observations of ground contact. A lifted foot has no measured ground site.

Compare each estimated head position with its track and its horizontal displacement over the previous half second. Compare the horizontal disc gaps to the tracker, head and defender on the same exposure. Inspect the final approach, reach, first possible touch and landing. Neither the head nor the point under it establishes a hand, plant or possession. No player receives a mark, future frame or video tag. Withhold conclusions from a disputed assignment, unresolved calibration or a comparison that changes under these alternatives. Do not change the flight fit to meet the receiver.

## Opening velocity check

Test the existing [14-player response to the pass](shadow-pass.md#d9s-reaction) at track frame 25. Use five preceding measurements of O10's head and shadow for a straight-line estimate as in [D10](d10-camera.md). The sideline blocks part of D9's history. Keep D9 and the other twelve players on their three-position start.

**Clock check.** The opening is 1.1 s after track frame 14. At 30000/1001 Hz, frame 297 comes 1.1011 s after 264 and later still if the pass starts at 263. Discard starts fitted to 285–297. Use frames 282, 285, 288, 291 and 294, which all precede the opening even at the earliest release. At the primary alignment the fit extrapolates 0.099 s from 294. The nominal 297–321 matches are for evaluation only. They differ from the 10 Hz clock by 1.1–1.9 ms at this alignment. The recorded clip, camera and sunlight estimates remain offline inputs.

Compare O10's three-position request with a five-position tracker slope, then substitute the camera position only, the camera slope only or both. Use the two paired flights, coasting and checking left at both physics rates. Score O10's path against independently read head sites before raised arms obscure the shadow, and compare displacement from the opening separately. Also score the tracker, body gap and disc separation through the tag or earlier stop. Check the opening velocity actually achieved, contact, plant and sight results. The camera interpretation must survive the alternate calibrations. Withhold promotion if motion or spacing regresses, results depend on rate, or any physical check fails. Never score ambiguous head assignments as truth.

## Frame 333 cannot rule out a play on the disc

Open [Read the pass](../Play.html#read) and select **Inspect frame 333**. The [tracker](../data/2_5.csv) puts O10 about 2.30 m from the disc horizontally. In the primary camera solution, three plausible shadow tips put the top of O10's head **0.37, 0.47 or 0.59 m** away. The corresponding heights are 2.04–2.18 m. These are estimates during a reach. O10 and D9 overlap, an arm can cast the tip and their feet do not give an identifiable ground point on this exposure.

| Horizontal gap to the disc at 333 | Nine calibrations and three tips | Including the marking perturbations |
| --- | ---: | ---: |
| O10 tracking point | 1.97–2.60 m | |
| O10 head | 0.35–0.63 m | 0.27–0.87 m |
| D9 head | 0.69–0.90 m | 0.63–1.10 m |

The two perturbed ranges overlap. These comparisons use the same camera for both disc and shadow. They cannot place the hands, establish first contact or assign possession. Even at 297 with a visible shoe, projecting vertically down from O10's head misses that sole by 4.4 px while projecting the track misses by 11.3 px. At 306 the gaps reverse to 9.3 and 5.7 px. A point under the head is a poor substitute for a particular foot. The [manual record](../examples/clip5-runners.json) separates the last clear approach through 321, alternatives from 324 to 339, and the unassigned end at 342–348. There is no reliable landing assignment. [Per-frame results](receiver-shadow.csv) leave disc comparisons empty after 333.

## What changes when O10 starts moving differently?

Keep **Last three positions** as the default. At track frame 25 it requests (6.00, 3.35) m/s. A straight line through the last five tracker positions gives (4.89, 5.49). The five earlier camera images give (4.94, 4.97) m/s at (78.77, 37.52) m under the primary calibration. These are requests to the game motor. They do not measure the athlete's centre of mass.

| Input for O10 | Runs | Head site (m) | Displacement (m) | Track (m) | O10–D9 spacing (m) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Last three positions | 8 | 0.274 | 0.189 | 0.354 | 0.330–0.509 |
| Five tracker positions | 8 | 1.333 | 1.019 | 1.437 | 0.346–1.031 |
| Camera position only | 72 | 0.162–0.491 | 0.189 | 0.272–0.604 | 0.453–0.715 |
| Camera velocity only | 72 | 1.111–1.129 | 0.773–0.798 | 1.210–1.229 | 0.133–0.801 |
| Both camera estimates | 72 | 0.960–1.318 | 0.773–0.798 | 1.078–1.438 | 0.204–0.971 |

The first three errors average the eight clear comparisons at 300–321, with the primary calibration as the common head reference. Displacement subtracts the respective starting point. Spacing uses the absolute error in separation of the two runner centres versus the track through the tag. The [232 results](receiver-starts.csv) include all nine camera calibrations for each camera variant, with each launch and rate paired against the identical strategy. All eight controls reproduce [the original read](paired-read.csv). O10's simulated horizontal velocity starts within 10⁻¹⁰ m/s of every request.

Changing only the opening site reduces track error in 24 of 72 comparisons, all using the sunlight estimate from 264 alone. It worsens spacing in all 72. Using only the camera velocity improves spacing in 52 of 72, but worsens O10's path. Substituting the camera slope worsens displacement in all 144 comparisons, including when scored against the calibration that supplied the start. That is evidence against replacing the default. It cannot distinguish motion error from tracking the wrong part of the body. Each run reaches 1.2 s without a reported support shift, contact, ground stop or touch. O10 sees the disc at least once in 96 runs and never pursues. Those sightings alone cannot explain the reach on video.

## Repeat

With the [paired camera environment](shadow-pass.md), run `python receiver_shadow.py`. Give it the original Q4R movie path as an argument to verify the shadow components too. Run `node play/check-receiver-start.js`, `npm run build`, `node --test play/receiver-start.test.js` and `python -m pytest -q test_receiver_shadow.py`. Choose **O10’s moving start** to inspect a primary calibration or export a run. Use [the saved requests](../examples/o10-starts.json) to check the alternate views.
