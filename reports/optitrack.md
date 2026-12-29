# A short independent throw with measured pose

The [marker-centre comparison](marker-origin.md) tests an unknown offset in the recorded pivot. The following scores use the exported pivot. The ordering of the two flight engines changes in two sensitivity trials. Neither keeps the disc within the stated limit throughout.

**No engine clears both position and pose.** In the [40 trials](optitrack.csv)
the disc fork beats TDisc on position in every matched comparison.
The [heading test](flight-heading.md) excludes original FrisPy's flight
and all its angle estimates. Those CSV rows reproduce the failure.
Keep the game engine for diagnostics. The evidence blocks extrapolation
to longer passes or rankings that depend on release height.

| Model | Position RMS | Worst sample per run | Normal RMS | Runs within one radius throughout |
| --- | ---: | ---: | ---: | ---: |
| disc, 120 Hz | 13.4 cm | 26.2 cm | 6.2° | 0/8 |
| disc, 240 Hz | 13.4 cm | 26.2 cm | 6.2° | 0/8 |
| TDisc | 14.6 cm | 29.4 cm | 6.6° | 0/8 |
| Gravity alone | 13.4 cm | 25.3 cm | — | 0/8 |

Each error column gives the median across eight interpretations of one
throw. The gravity row is a position control. No aerodynamic engine beats gravity on position
for every start. The 120 Hz disc finishes 16–29 cm high and TDisc
20–32 cm high. Halving the live step changes position RMS by at most
0.0006 mm. TDisc's advantage on [Hummel's fitted flight](flight.md#reproducing-f2302)
does not transfer to this test.

### Primary case

Starting at 1.65 s from the marker plane and quadratic derivative gives
7.19 m/s, -28.55 rad/s axial spin and 6.48 rad/s transverse rate.
The last sample is 0.37 s later. The live disc misses it by 23.1 cm,
including 21.7 cm high. The timestamped rigid-body error-per-marker
field spans 1.27–2.30 mm over scored samples. This describes marker
fit, not uncertainty on centre of mass, velocity or aerodynamic forces.
The two estimates of the local face axis differ by 1.14 degrees.
The three model marker positions average to within 0.001 mm of the
reported body position. Rotation of an off-centre marker cluster could
bias estimated velocity.

## Decision and frozen comparison

Can a published disc engine predict the last two metres of an independent
throw from motion capture? Compare the disc fork, FrisPy and TDisc without
changing model parameters. Include zero-air-density FrisPy as a gravity
control. Keep the full state, including off-axis rotation. Use the default
UltraStar or flying-disc model of each package. This test can reject a
transfer from a long fitted example. It cannot establish match accuracy.

[UTAFrisbee](https://github.com/woroko/UTAFrisbee/tree/3b5ea0a9b27f43a9d49da8951b2140e2470e9a4f)
uses OptiTrack markers. The authors provide [HyvaHeitto.csv](https://github.com/woroko/UTAFrisbee/blob/3b5ea0a9b27f43a9d49da8951b2140e2470e9a4f/Assets/FrisbeeAssets/HyvaHeitto.csv)
at 100 Hz. Inspect the Motive rigid body, timestamp and marker channels.
Use measured rows only. The other file, disc_throw_test.csv, loses
tracking with little evidence of a freely spinning flight. Exclude it.
Keep the source repository separate.

* Initialise at frame 165 from frames 159–165. Repeat at 169 from
  163–169. Derive linear velocity with a quadratic Savitzky–Golay
  derivative and angular velocity with SciPy RotationSpline. Repeat
  with a straight-line velocity over the same prefix. Use the marker
  plane for the normal. Repeat with the resting orientation over
  frames 317–330 as an independent calibration assumption.
* Compare the same 24 later samples in contiguous windows 171–190 and
  199–202. Exclude the isolated frame 197, missing frames and the
  uncertain net interaction beyond 202. Keep one uninterrupted flight
  through the gaps. Never feed the later samples back into a launch.
* Report RMS and worst Euclidean position error, height and lateral
  residuals, angular error of the disc normal, and numerical sensitivity
  at twice the live step rate. Any premature landing fails. Flag a
  position miss over the nominal 0.135 m disc radius. This is a scale
  for comparison only, not measurement precision. Prefer an engine
  only if its position advantage survives the initialisation choices
  without worse normal errors. Require more launches and documented
  equipment before changing the game model.
* The measured point is the marker centroid. Its offset from the mass
  centre is unknown. Neither marker error nor sensitivity across these
  choices bounds the total measurement error. The disc model, mass with
  markers, wind, hand separation frame and release style are unverified.
  Classify this as short free-flight evidence with inferred initial rates.


### Inspect the throw in Play

Open [Measured throw](../Play.html#flight). Each start uses the seven
poses ending at frame 165 or 169. A linear or quadratic fit estimates
velocity. The initial face comes from the three markers at frame 159.
The resting calibration is excluded from this live comparison because
it uses later measurements.

The browser runs [DiscPhysics](../play/observed-flight.js) at 120 and
240 Hz. [Four sets of inputs](../examples/observed-throw.json) include
the TDisc and gravity predictions. They share the same
launch state as the game simulation. The [comparison](../play/flight-lab.js)
reads the recorded poses only after the path is complete. Its 16 sets
of errors are tested against the corresponding marker rows in
[the benchmark](optitrack.csv). Use the slider or click the chart to
inspect a sample. The CSV contains predictions at every 10 ms tick and
leaves measurements blank outside the 24 scoring frames.

### Reproduce

```sh
git clone https://github.com/woroko/UTAFrisbee.git upstream/UTAFrisbee
python optitrack.py
python flight_lab.py
node --test play/flight-lab.test.js
npm run build
python -m pytest -q test_optitrack.py test_f2302.py
```

Use the [engine checkouts](flight.md#reproducing-f2302) with Node
24.19.0, SciPy 1.18.1, NumPy 2.5.5 and Python 3.12.14. The reference
take at 3b5ea0a has Git blob baaf54913b0218dface56d645328eb819302ac42.
The [comparison](../optitrack.py) uses the exported rigid-body centre
and quaternion, not UTAFrisbee's forecast. Its [Unity predictor](https://github.com/woroko/UTAFrisbee/blob/3b5ea0a9b27f43a9d49da8951b2140e2470e9a4f/Assets/FrisbeeAssets/Scripts/Prediction.cs)
assumes a standard 175 g disc and constant transverse speed. That
assumption cannot identify the thrown disc.

Axes in the residuals are the original OptiTrack X, vertical Y and
downrange Z, predicted minus observed, in metres. Rates are in rad/s
and normal errors in degrees. A degree of 1 or 2 selects the polynomial
for the linear velocity estimate. DiscPhysics integrates the remaining
fraction of a tick on a copy for each off-clock exposure. Both Python
models use SciPy solver output at the requested times. All three
engines must reproduce the starting position and normal before scoring.
The two scoring windows share one launch. Blank observations never
become simulated targets.
