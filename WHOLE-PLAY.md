# Can the physics reproduce a recorded possession?

[Run offline](Play.html#physics) · [Shared runs and first failures](reports/whole-play.md)
· [Disc and shadow](reports/sun-flight.md) · [Throw reconstruction](reports/throw-orders.md) · [Turn evidence](reports/facing.md)
· [Velocity and camera depth](reports/track-depth.md) · [D1's chase](reports/chase.md)

[Catch practice](Play.html#catches) · [Evidence](reports/catches.md) · [Two camera angles](Play.html#angles) · [Wrist checks](reports/wrist-window.md) · [Grip](reports/grip.md) · [Carry](reports/carry.md) · [O10’s return throw](reports/return-throw.md)

**Decision · 30 December 2026.** Suspend autonomous play, tactics and new
moves until we can keep all fourteen players and the disc on one clock.
Give an external coach the entire recording. Let it try as many directions,
speeds and throw choices as needed. Run the resulting orders through the
same bodies and disc used in the simulation. Inspect the first departure
from the play, even when a receiver eventually arrives in the right place.

**Current stop.** [Review O9’s high rim attempt](Play.html#pincers).
The moving-surface trial begins with the disc in free flight. Both index
fingers reach the rim. The [camera and contact checks](reports/reception.md)
still show an opening error for O9, a 1.73 m peak deviation and up to 35.6 cm
of disagreement with paired disc estimates. The grip would displace the
disc by 19.7 cm. Under ordinary player clearance rules D3 and O5 already
block the opening. Keep release, footing, catch and the lead unresolved.
See the [checkpoint](CHECKPOINT.md) for cases to reproduce.

The [running control](reports/sprints.md) keeps all 14 horizontal tracks
inside the provisional limit, but O9 runs under the disc. This uses
alternative references for D1, D4 and O6. The [original four team launches](reports/sun-flight.md)
fail the extended disc check before contact. The original O12 order starts
2.29 m from the handler horizontally. [Compare the approach](Play.html#hands)
from four exposures earlier.

## What has to pass

Use **10 cm per player and 10 cm for the disc** as a provisional maximum
at any time. Two independent 10 cm errors can consume 20 cm of a 50 cm
lead. Check the signed lead of the original receiver over the original
mark separately, including the side of the defender, arrival order and
whether uncertainty could change the result. A close call remains open.

* Track each player in field metres and the disc centre in three dimensions.
  Report the largest error, identity, first breach time, duration covered
  and gaps. Check original timestamps including the opening and the final
  observation. A team average, a favourable time shift or dropping a player
  cannot rescue the trial.
* Check every physics tick against a separately labelled interpolation
  between observations. Keep the full-rate state and the comparison at the
  original camera exposures. Interpolation cannot certify what happened
  between exposures. Require independent measurement accurate enough to
  distinguish the target before claiming 10 cm accuracy on grass.
* A missed turn, invalid plant, intersecting bodies, disputed touch,
  ground strike, inconsistent result across physics rates or missing
  observation blocks the affected claim. End the joint comparison before
  the first disputed state. Show the missing tail. An isolated throw or
  runner can diagnose a fault but cannot count as a completed play.
* Require an unbroken release, flight and legal reception before counting
  a pass. Build through a return pass and the next cut without resetting
  any player. Check jumps once grounded play works. A layout adds takeoff,
  reach, safe clearance, possession through landing and recovery.

## Why change course

The straight-run baseline uses Q2 clip 5, pass 1 from frame 17. All 546
movement responses say to continue. Only O10 and D9 receive additional
scripted cuts. Eleven runners are over 50 cm away after one second.
Even the best straight run from each correct start cannot keep ten runners
within 50 cm at both one and two seconds. For a constant velocity the
position at two seconds equals twice the position at one second minus
the opening position. The triangle inequality gives a lower bound of
`|p(2) - 2 p(1) + p(0)| / 3` on the larger of the two misses.

The [source methods](https://arxiv.org/pdf/2603.06585#page=30) describe
identity corrections on tracked boxes. The authors have no independent
estimate of absolute position accuracy. The track is sampled at 10 Hz.
Its airborne disc is interpolated between holders. Neither the box nor
a direction of travel establishes the location of a hip, planted foot,
torso orientation, hand or gaze. A fit to the file is one test. An
independent measurement of the play is another.

## Three experiments in order

1. **Check the evidence.** Fix the clock and field landmarks independently
   of the runners. Audit incoming and outgoing displacements, simultaneous
   jumps, impossible spacing and occlusions. Compare competing measurements
   against visible landmarks and reserve a camera view when possible.
   Preserve all source coordinates, disagreements and unobserved intervals.
   If broadcast coverage cannot distinguish 10 cm, collect synchronized
   calibrated views of a small repeated cut, mark, release and catch,
   including known cues, torso headings, hand positions and disc orientation.
   Keep seven-a-side replay as the acceptance test.
2. **Find feasible controls.** Fit the opening approach and all fourteen
   sets of high-level orders offline. The engine receives only the current
   request. It must earn every velocity, acceleration, turn and stop. Fit one
   throw using every reliable disc and shadow pair, then run free flight
   from that state. Preserve the motor, poses, collision geometry, spin
   model and aerodynamic coefficients. Never insert an intermediate state,
   translate a runner for visual spacing or steer a flying disc. Test the
   same locked orders at 120 and 240 Hz in one shared world. Compare the
   simple constant motion and individual fits with the integrated outcome.
   A failed optimizer is evidence about that attempt. A geometric
   contradiction can rule out any set of orders for the given inputs.
3. **Resume from anywhere.** A slice of the fitted play is part of the
   original run. Replay its history up to the requested tick or restore
   upstream state including stride, support, stamina, pending actions, random
   generators, contacts and disc spin. Check the state and continuation
   against an uninterrupted run. Do not initialize each slice from a fresh
   derivative of a noisy position. Keep a separate test for estimating a
   live opening from earlier observations alone.

Only after this succeeds should we restrict the coach to sparse commands
and then replace the coach with fourteen private decision processes. Each
can use only that player's vision, hearing and private memory. No fitted
script, future position, private intent of another player or scoring error
is a sensory input. Reconstructing a seen game cannot establish prediction.
Freeze the procedure before evaluating a new match.

## How to act on failure

| First thing that fails | Next comparison |
| --- | --- |
| Two observations disagree more than the budget | Check field calibration, time, identity and body reference against an independent view. Carry unresolved cases forward. |
| A known approach misses even alone | Compare published locomotion controllers on the same measured approach, braking and reversal. Retain falls and unreachable starts. |
| Solo runs work but the team intersects | Preserve the pair and first offending tick. Inspect the actual limbs, body directions and support. Test alternative commands without weakening collisions. |
| The flight misses with an independently observed launch | Compare stock flight models on that launch across throws, including spin, wind, plate normal, height and arrival time. Keep release-estimation error separate. |
| A restart diverges | Restore missing upstream state or replay the prefix. Invalidate scores and training derived from the broken slice. |

The [cut trials](CUTS.md), [flight controls](reports/optitrack.md),
[velocity audit](reports/player-history.md) and [body checks](reports/body-clearance.md)
remain evidence about specific components. The old milestone checklist and
films are historical. They cannot establish readiness for tactical use.
