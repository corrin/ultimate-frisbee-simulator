# One throw from the replay

**An order can repeat a flight exactly inside the same engine. A recording can
support several orders.** [Open the local replay](../Play.html#physics),
choose a pass and scroll to **Replay one throw**. Use **Measurements → Team reference** for the orders on this page. Select a fitted order, play
it at quarter speed and use **Save order**. **Load order** can run it again
from the team reference point. The **Disc and shadow** comparison uses
the full midpoint fit's starting point for loaded files. Switching the
reference can change the launch site and time even for the same file.

**Coverage limit.** The results below cover the original windows only.
The [earlier sightings and shadow checks](sun-flight.md) challenge all
four team orders. Including two extra pairs at 401 and 402 raises the
O12 peak on this same 3D test from 6.3 to 15.8 cm. Including 574 raises
the peak on clip 5 pass 4 from 6.4 to 22.7 cm.

The comparison separates three questions.

* What release reproduces these measurements? The coach sees all the data.
* Can that release predict new measurements? Withhold later exposures.
* Can a runner actually throw it? Begin with a supported pivot and a disc
  in the hand, and test separation, flight and reception in order.

## What can be reconstructed from a game?

For each of four [UFA camera windows](../examples/pass-cameras.json)
use all accepted disc and shadow pairs plus every [additional disc
sighting](../examples/pass-sightlines.json). A pair gives a 3D position
conditional on the [field and light calibration](shadow-pass.md). For
a lone sighting, measure the shortest distance from the simulated centre
to its calibrated sightline. That is a lower bound. No missing depth
is imputed. The 10 cm test is provisional. The largest miss covers both
types of observations.

| Clip · pass | Pairs + rays | Team order | Speed | Axial spin | Peak | TDisc peak after its own fit |
|---|---:|---|---:|---:|---:|---:|
| 5 · 1 | 53 + 7 | O6 forehand | 15.22 m/s | +535 rpm | 20.9 cm | 12.4 cm |
| 2 · 4 | 30 + 3 | O12 forehand | 12.28 m/s | +535 rpm | 6.3 cm | 6.3 cm |
| 5 · 2 | 12 + 3 | O10 push | 7.88 m/s | +319 rpm | 8.3 cm | 8.2 cm |
| 5 · 4 | 19 + 6 | O10 push | 11.45 m/s | +191 rpm | 6.4 cm | 8.1 cm |

These are **fits** to the original sightings in still air, at the middle of the
release brackets, assuming a right-handed release. The team starts from
a fitted release site. No measured hand velocity or release orientation
was available. Three game orders reach a spin limit. The minimax fit
cannot rule out other solutions. On the long throw even the best TDisc
fit tested here misses the 10 cm goal. The [paired positions](../examples/airborne-checks.json) and [per-exposure
misses](facing-exposures.csv) also cover the isolated flight after
interaction stops the team run.

## What is the AI allowed to say?

[The command](../play/throw-order.js) contains type, hand, aim heading,
power, elevation adjustment, bank adjustment, nose adjustment and spin
request. Angles are in radians in the JSON. Heading runs from field +x
toward +y. Power and spin are normalized from 0 to 1. The
[throw specifications](https://github.com/corrin/disc/blob/5a1853074076aaf2768f99a95d404efb41d3d00c/src/sim/aero/Throws.ts)
determine actual speed, attitude and signed axial rate. The runtime
supplies the disc position. The file cannot supply a destination,
velocity, path or catch.

The offline coach searches for commands with SciPy least squares and
SLSQP. [The comparison](../fit_throw.py) ranks each actual simulated
arc by its worst error and rejects early landings. A single
`DiscRuntime.release` starts the flight. The live disc advances only
on physics ticks. An off-clock camera comparison advances a copy by
the fractional step. [Repeating each order](throw-orders.csv) compares
position, velocity, orientation and all three angular rates at every
tick with a second live runtime at that rate. The result is identical
within the same runtime and build. Changing the step, release state,
wind, contact or flight model can change the trajectory.

On O12's pass, keeping a separately fitted right backhand unchanged but
moving it to the forehand start gives a worst miss of 8.4 cm. Refit the
backhand from that same point and the miss is 6.9 cm. All six combinations
of throwing hand and forehand, backhand or push fit within 7.7 cm there.
The [shared-site comparison](release-site.json) tests both power starts
and two low-spin, banked starts. A player never chooses a future landing or
receives camera scoring data. These orders are mock decisions, with the
same isolation requirements as the [team test](whole-play.md).

## When does the inverse test work?

We ran three controls before trusting an inferred order.

1. **Known answer in the game.** Use the same exposure times as the
   four passes, replace the paired observations with noiseless positions
   from a known order, and retain all or only the first half of them.
   Give the solver the start or ask it to estimate that too. Across
   [all 16 tests](recover-throw.json), the best orders miss by less than
   2 × 10⁻⁹ m through the last paired exposure, including all intervening
   120 Hz steps. This tests the solver on its own equations.
2. **Change the flight model.** Send each complete initial state to the
   [two engines](cross-launch.json). With the game release, the largest
   TDisc misses for 5 · 1, 2 · 4 and 5 · 2 are 4.28 m, 45.2 cm and
   25.3 cm. TDisc lands early on 5 · 4 at 0.804 s. In reverse, even the
   12.4 cm long-pass [TDisc fit](throw-ultrastar.json) strikes turf in
   the game at 1.725 s after only 51 of 60 observations. Each model can
   offset its own errors by choosing a different launch.
3. **A captured disc with visible orientation.** Use the
   [UTAFrisbee 100 Hz recording](https://github.com/woroko/UTAFrisbee/blob/3b5ea0a9b27f43a9d49da8951b2140e2470e9a4f/Assets/FrisbeeAssets/HyvaHeitto.csv)
   with the [origin and timing checks](optitrack.md). Starting at frame
   165, a [left push fit](captured-orders.json) to 24 positions stays
   within 5.0 cm, yet the disc normal differs by up to 47.7°. Fit only
   the first 12 and the subsequent worst miss grows to 22.3 cm. Fitting
   velocity and angular velocity to [three moving markers](marker-release.json)
   instead gives 2.3 cm on the fitted points and 13.5 cm on later points
   in the game, with 6.6° maximum late normal error. TDisc misses later
   points by up to 15.0 cm. Those numbers use the reported centre.
   Keep the alternative centres and later starting frame in the comparison.
   This one short segment cannot establish a general throwing envelope.

## Can the hand make that throw?

A fitted release site can be a long way from the simulated body. For
O12 the horizontal distance is 2.29 m at the nominal exposure. Varying the
[light and release time](whole-release.csv) changes that gap. Even an
apparently reachable position leaves velocity, plate orientation, spin
and support to establish.

For O10's short return, an [aim search](pivot-aim.json) that keeps the
held disc plane has a best target miss of 17.1 cm. Compare the mounted
throw to the [additional windup sightings](o10-swing.csv), including
the six original exposures at 404–407 and 409–410. Its position at 406
misses the disc sightline by at least 62.8 cm. Tests of the
[velocity leaving the hand](pivot-exit.csv) and [moving defenders](pivot-duel.csv)
also leave unresolved release and body contact. These throws cannot be
counted as executed possessions.

For the transfer and lab controls, use the [flight environments](pass-predictions.md),
the recorded [TDisc revision](optitrack.md) and the same builds as the
[shared runs](whole-play.md). With their inputs available, run
`recover_throw.py`, `throw_models.py`, `cross_launch.py`, `captured_order.py`
and `marker_release.py`. Recheck the windup against the saved aim trials
with `node play/check-swing.js`.
