# When does a pass hit the ground?

An inclined disc can reach the grass with its edge while the centre is higher than a flat disc's half thickness. An interception on the touchdown tick changes possession. An estimated launch already through the ground cannot explain a camera frame.

## What ends the flight

[DiscPhysics](../upstream/disc/src/sim/DiscPhysics.ts) supplies the throw, attitude and flat skid condition. At launch, at game steps and at sampled exposures, [Three.js](../play/disc-volume.js) checks the lowest vertex of the oriented disc against the ground. Use the same cylinder for sight, body and ground tests. It has radius 136.5 mm and half thickness 13 mm. The 64 sides leave a maximum radial difference of about 0.165 mm from a circle. Once either check reports contact, withhold the aerial sample and any catch on that tick. The sideline replay may still show a skid.

[TDisc and FrisPy](../plate_contact.py) use the same exported vertices in the engine's body frame and stop at contact with SciPy's terminal event. These are checks against a level surface and a disc envelope. Actual turf, body compliance, precise edge profile and contact within a 120 Hz game step remain unresolved. Compare 240 Hz runs before interpreting a close call.

## Why some trajectories have no score

* [Nine low opening states](../examples/low-drone-starts.json) come from the [single-camera study](drone-plates.md). Seven intersect grass at the opening instant. The other two clear the ground. Reject every result from the fit that admitted those penetrations. The [test](../test_plate_contact.py) preserves both sets.
* [Pass 4, frame 424](../test_drone_partial.py) lies on tick 64. Summing 64 game steps gives a clock about 6 × 10⁻¹⁶ s later than the exposure. A landed throw has only 15 of the 16 positions, even in that case. [Pass 2](drone-passes.md) also has a paired TDisc push that lands at 2.184 s before its last measurement at 2.200 s.
* A small height change in a TDisc derivative probe on pass 4 can remove the final sample. Treat a ground crossing in a [SciPy finite-difference evaluation](https://docs.scipy.org/doc/scipy/reference/generated/scipy.optimize.least_squares.html) as an unusable starting guess. Preserve the failed trial and try remaining guesses. In the [single held camera view](camera-flight.md) three command and four grip comparisons lose their usable fit to this check.
* [Opening contest seed 394065380](../play/contest.test.js) puts a reach on the ground tick. A throw that touches grass cannot be carried away by the receiver on that tick.

## Checks on the game

The [660 clip 5 forecasts](clip5-predictions.csv) exclude six continued forehands at zero spin that would reach the last scored image with flat contact alone. All six use the [excluded FrisPy model](flight-heading.md). The game and TDisc retain the same complete-window RMS scores for this pass. Their contact times can still change outside that window. The [pass slices](pass-slices.csv), [free-speed controls](pass-slices-free.csv) and [return passes](return-speeds.csv) include the exposure count through the last airborne sample.

Across [144 attempts to throw from a held grip](possession-handoff.csv), 32 are interrupted during the step, 75 hit the field, 30 have no reach by the tag, four reach a defender first and three reach the intended player early. Six of the ground calls are clip 2 frame 19 backhands that would appear unresolved at the tag using just the flat skid condition. [Pivot](pivot.csv), [power](pass-power.csv) and [grip recovery](grip-recovery.csv) trials include changes to contact time. The [held handoff](handoff.md) and the [independent recorded throw](flight.md) still fail their acceptance checks. Do not use these throws to rank tactics.

Run `node --test play/disc-volume.test.js play/contest.test.js` and `python -m pytest -q test_plate_contact.py test_drone_partial.py test_drone_pass.py test_f2302.py` with the [flight environment](pass-predictions.md). Use the linked comparisons to regenerate measurements.
