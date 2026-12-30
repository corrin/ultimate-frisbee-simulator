# Does each tenth of a second match the run?

Open [the high pass](../Play.html#catch), select **Surface test · O9 runs**,
choose a player and use **See worst interval**. The 14 athletes are driven by a
replay script. The script is outside their decision policies. It sends requests
for pace and direction at 20 Hz. The game decides the movement.

**The running attempt misses the high pass.** All 14 ground tracks remain within
10 cm of the chosen references through 1.467 s at both physics rates. All 14
open within 0.5 m/s on the first 100 ms, and 13 stay within it. O9 reaches
1.259 m/s error near the jump. These are reconstruction targets for this play.
They do not establish the accuracy of the references, the shoe contacts, or
an ability to predict the next cut.

## Which motion is being measured?

The disc leaves at right camera exposure 397. The first complete lineup follows
66.73 ms later. For every 100 ms interval, subtract the recorded displacement
vector from the simulated displacement vector and divide its length by 0.1 s.
A runner can fail despite matching the speed if the direction is wrong.

* **Between lineups** uses the actual 10 Hz sample times. The game position at
  each endpoint is interpolated between adjacent physics ticks.
* **Rolling** starts a window at each simulated tick. The reference between
  samples is a straight segment. The opening 100 ms uses this convention.
  Interpolation cannot establish instantaneous velocity at the release.
* D1, D4 and O6 use the [camera estimates](../examples/opening-reference.csv).
  The other 11 retain the published tags. O9's flight makes that distinction
  particularly important. The film clock advances by 100.1 ms in three
  exposures. The roster uses its stated 100 ms spacing.

| Worst interval, m/s | 120 Hz between lineups | 120 Hz rolling | 240 Hz between lineups | 240 Hz rolling |
|---|---:|---:|---:|---:|
| O6, prior approach | 0.481 | 0.558 | 0.480 | 0.554 |
| O6, pace requests | 0.476 | 0.478 | 0.490 | 0.489 |
| D7, prior approach | 0.607 | 0.607 | 0.622 | 0.622 |
| D7, pace requests | 0.455 | 0.482 | 0.473 | 0.477 |
| O9, both approaches | 1.259 | 1.258 | 1.259 | 1.258 |

The [orders](pace-cuts.json) fit the complete play, including the intervals used
to score them. SciPy least squares selects the approach and external calls at
both rates. Among [four D7 starting sites](pace-approaches.csv), the one with
1.4 cm less field x has the largest minimum D7–O11 separation across rates.
O11 starts 1 cm farther along field x than in the coverage rehearsal. Both
offsets precede the run-in. No joint or motor velocity is overwritten.

The [120 Hz](sweep-pace-2-4-120-surface-play.csv) and
[240 Hz](sweep-pace-2-4-240-surface-play.csv) runs reach all 15 lineups. The
worst ground miss is 9.89 cm on O11. D7 and O11 pass within 2.22 and 2.02 cm
over the full 1.5 s exercise. Motion checks for all 105 pairs per interval raise
no warning in this variant. Ordinary circle contact stops at the opening.
The diagnostic uses the rendered skin and [IPC Toolkit](https://ipctk.xyz/).
The skin is not validated as the physical boundary of the athlete.

The throw fits 32 disc and shadow pairs plus seven single sightings to
8.13 cm using the original calibration. Some measurements constrain only one
direction of view. The [additional broadcast check](reception-disc.csv)
can disagree by much more. Do not use this result to certify 3D clearance.

[The boots](turf.csv) extend below the pitch in 1,626 of 2,478 athlete-ticks
at 120 Hz and 3,274 of 4,942 at 240 Hz. D7 goes 3.25 and 4.80 cm below
ground. O6's ankle moves 25.6 and 25.4 cm in one tick. Of the
[shirt observations](pace-angles.csv) with agreement and support, 23 are
check frames. Their median error is 14.7° at 120 Hz and 14.6° at 240 Hz,
with a 37.8° maximum. O6 misses a fitting frame by about 33°. A good ground
track is insufficient for a legal plant or correct body orientation.

## Can the motor fit the raw velocities?

[Check the sprint budget](../play/check-sprints.js) only on a flat, unimpeded
ordinary sprint using the game's starting attributes. It excludes hard
plants, jumps, impacts, recoveries and anchored movement. It tests this
motor's capability. A failure alone cannot identify a tracking fault or put a
limit on a human player.

The largest semi-axis of the full-stamina ground acceleration ellipse is
12.29 m/s². The speed cap can reduce speed to at least the old speed minus
3 m/s² times the tick duration. In the squared change in velocity, reducing
the new speed decreases the angular term. The squared radial change can
increase by at most the square of that extra braking increment. Combining
these gives a conservative rate of 12.65 m/s². The final snap to rest can
add up to 0.02 m/s. If there are several stops, bound the intervals up to the
first zero and from the last zero separately. Only the first needs that
allowance.

This also bounds the difference of two average velocities observed one or
two sample periods apart. Half the excess is a lower bound on the worse
velocity error. Allow up to 0.20 m/s per component for rounding four
positions to centimetres, including the shared endpoint with double weight.

* Across the 20 second-quarter files, [147,216 eligible comparisons](sprint-counts.csv)
  exclude possession except possibly at the last sample. [2,826](sprint-limits.csv)
  require more than 0.5 m/s error on an ordinary sprint, covering 2,052
  distinct clip, runner and start combinations. 1,603 combinations survive
  the rounding allowance. These overlapping windows are not independent.
* O9, clip 2, samples 147–148 and 149–150, changes from (6.5, −3.1) to
  (4.3, 1.1) m/s in 0.2 s. Even with rounding, the error bound is 0.961 m/s.
* [After the tag changes to possession](sprint-air.csv), exposures 441, 444 and
  447 still show both shoes above ground. The second difference implies a
  change of (−0.9, 1.7) m/s. With no impact and no air steering in the replay
  wrapper, at least one interval must miss by 0.828 m/s after rounding.
  This is a conditional comparison. A pelvis landmark need not coincide
  with the physical centre of mass.

## Reproduce

From a [development checkout](../SETUP.md), run the following after the
coverage rehearsal. Keep the IPC dependencies in their own environment.

```powershell
.venv/Scripts/python.exe pace_orders.py
node play/pace.js
node play/check-sprints.js
foreach ($group in 'pace','jump','sky') {
  foreach ($rate in 120,240) {
    .venvs/ipc/Scripts/python.exe sweep_pass.py --group $group --hz $rate
  }
}
node play/check-turf.js
node --test play/sprints.test.js play/sweeps.test.js
npm.cmd run build
```

See the [120 Hz](sweep-pace-2-4-120-surface-players.csv) and
[240 Hz](sweep-pace-2-4-240-surface-players.csv) athlete results. The
[review](../play/reviewed-strides.js) checks the replay against hashes of
the moving geometry at each tick. Any change to the play requires a new
surface review.
