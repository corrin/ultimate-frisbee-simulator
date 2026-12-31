# Can the hand hold the simulated disc?

**Every stock grip tested puts part of the hand through the disc.**
The [28 poses](palm.csv) use both hands on each of the fourteen player
models. This blocks a throw even with a stationary pivot, the correct
release location and no other player nearby. The [O10 comparison](return-throw.md)
shows the effect on a short pass. The [full possessions](possession-windows.md)
have no supported release.

## One player, zero steps

Use Node 24.19.0 with Three.js 0.186.1 and the [local disc fork](carry.md)
at `1a1ab8d64c84db19d4bf86b8ff1811dc5e9e2529`. Run
`node play/check-grip.js` then
`node --test play/grip.test.js play/handoff.test.js play/throw-motion.test.js`.
Select O10 at (45, 27) m without a run-up, height 1.83 m, body seed
350 and the right hand. The test uses the [same rig](../play/lane-rig.js)
and native Animator at time zero. Other seeds are 340 plus the slot.
These are synthetic bodies. A slot does not specify the same person
across recordings.

The [upstream grip](https://github.com/gsiener/disc/blob/f514a47a996b1b49c5244d908ab157a2890c1673/src/entities/anim/Upper.ts#L426-L457)
places the centre 8.5 cm down the fingers, 2 cm off the palm and
1.4 cm along the chosen thumb axis. Inspect the skinned right hand.
On face 15331, vertex 9741 lies 1.40 cm below the disc midplane and
vertex 9733 lies 2.07 cm above. Both are within 2.51 cm of the axis.
The disc in the engine extends 1.3 cm on each side of the midplane.

An edge joining those two points stays inside that central circle
and passes through both face heights. Even a hollow disc with a
continuous flight plate anywhere between them would intersect it.
This does not depend on treating the rim as a ball or filling the
underside. It applies to the engine's geometry. The
[league's 2025 disc](https://shopufa.com/products/2025-official-ufa-frisbee)
requires separate shape and inertia measurements.

## What the simulator checks

[The gate](../play/grip.js) tests faces bound entirely to the carrying
hand. It requires all three vertices inside half the disc radius, with
two lying strictly beyond opposite faces. Since all three inherit the
same rigid hand transform as the seated disc, the crossing persists
through the carry. [The test](../play/grip.test.js) independently poses
the edge through Three's skinning path, checks the triangle indices and
coordinates, and verifies that a distant disc does not trigger the
same report. A clear result on this narrow test would still require
a complete surface, grasp and release check.

The [O7 drill](../play/hands.js) retains the disc when blocked, produces
no flight samples and makes no catch draw. Separate offline probes
can initialise a free flight at an assumed grip. The [launch review](../play/handoff.js)
keeps the fault on those probes, including trials preserving the plate
angle. A raw reach, catch draw or fitted trajectory cannot award
possession or support a tactical ranking. An earlier foot, stance or
carry failure can be the first reported reason even when the grip
also fails.

## What would qualify a replacement?

A handle for displaying the disc and a physical grasp have different
requirements. The [USA Ultimate forehand cues](https://usaultimate.org/wp-content/uploads/2020/09/USAU-cue-cards_final-set1.pdf#page=3)
and the [release measurements](release-limits.md) guide the choice of
grip and the instant to inspect. A fingertip distance alone cannot
recover the thumb, pressure, rim orientation or the separation impulse.
The [captured throws](swings.md) supply independent movement checks but
lack a tracked disc and a measured release.

A replacement must keep the rim in contact without penetrating the
hand through a stationary hold, a change of direction and the windup.
At separation it must supply the velocity, orientation and angular
velocity of that same disc, at both integration rates, and predict
later exposures kept out of the fit. Moving the disc until this single
edge clears would supply no evidence for any of those requirements.
