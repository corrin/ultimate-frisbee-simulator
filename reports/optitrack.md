# A short independent throw with measured pose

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
