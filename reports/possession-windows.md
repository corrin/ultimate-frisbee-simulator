# Can five passes be replayed without resetting the players?

The [release check](handoff.md) compares 144 requests at each of two plate angles. An interrupted step blocks 32 requests per angle. None of the remaining flights meets the combined receiver and time check.

**Player continuity passes. Physical possession fails.** The same 14
motor states run through the entire clip. Smaller slices reproduce the
same positions and velocities exactly. Recorded tags supply the pivot
sequence for reconstruction. They cannot award a simulated catch.
Once a pass fails, all later throws are conditional diagnostics.

## Goal and decision

Reproduce a full possession from sparse decisions and supported initial
motion. Require the disc to reach the intended player at the recorded
time within the tracking resolution, resolve the catch under the rules,
and preserve legal movement, spacing and contact throughout. Repeat on
another possession before promoting a change. Reject a result that needs
a forced catch, a state reset or privileged observations. Keep reviewing
and testing challengers while the result remains unresolved.

## Evidence and reproduction

Run `node play/check-possession-windows.js` and `npm test` on Node 24.19.0
with the clean disc fork at `5a1853074076aaf2768f99a95d404efb41d3d00c`.
The [timing inputs](../examples/possession-windows.json) cover all 154
frames of clip 5 and frames 0–184 of clip 2. The latter excludes the
subsequent long pass and turnover. Both are development samples from one
game. [Source and tracking caveats](ufa.md) apply.

The [camera checks](pass-clock.md) register each clip separately.
The throw and arrival brackets use zero-based decoded frames. The
schedule rounds a separation estimate to the nearest 10 Hz sample
and varies it by one sample each way. Keep the source holder tags for
the scripted pivots and for comparison. A tag may lag first contact.
The camera does not resolve a secure grip.

| Camera | Throw frames | Arrival frames | Tracking tag | Candidate release frames |
|---|---:|---:|---:|---|
| [4, clip 5](https://drive.google.com/file/d/10B1JIlg9EV_ThdbAhfw4s9tQOIQeK-_m/view) | 263–265 | 330–335 | 37 | 13, 14, 15 |
| 4 | 408–411 | 428–431 | 71 | 62, 63, 64 |
| 4 | 462–465 | 485–488 | 90 | 79, 80, 81 |
| 4 | 571–575 | 599–602 | 127 | 116, 117, 118 |
| 4 | 616–620 | 627–631 | 137 | 131, 132, 133 |
| [2, clip 2](https://drive.google.com/file/d/1N6kGO6e_keU5xXKMHF6MioA3kMM7rshT/view) | 45–49 | 62–66 | 25 | 18, 19, 20 |
| 2 | 220–224 | 248–251 | 86 | 76, 77, 78 |
| 2 | 352–355 | 362–365 | 125 | 120, 121, 122 |
| 2 | 399–403 | 438–441 | 150 | 136, 137, 138 |
| 2 | 504–508 | 538–544 | 184 | 171, 172, 173 |

## Player motion

Run the [half-second orders](slices.md) from rest at the start of each
recording. At each release check the thrower's own established pivot,
then free only that player. Preserve the other orders. The next tag
sets a fresh pivot constraint. The sprint sensitivity uses identical
speed requests with sprint mode. No hard plant shifts were detected.
In [16 later attempts](interrupted-steps.csv) an airborne foot returned
to its old plant as the player began running. The displacement of the
animation target is 11–23 mm in one step. That distance alone cannot
establish impossible motion. The same [support transition](release-mark.md)
can move a foot over half a metre. Withhold the affected releases until
the transition is supported. The motor continues from the blocked attempt
with that holder anchored until a new holder tag.

| Clip and schedule | Mean position error (m) | Mean velocity error (m/s) | Mean receiver error at tags (m) | Mean gap error (m) | First contact (s) |
|---|---:|---:|---:|---:|---:|
| 5 tags only | 1.610 | 0.929 | 3.195 | 1.370 | None |
| 5 central | 1.379 | 0.850 | 1.569 | 0.592 | 6.600 |
| 5 central sprint | 1.253 | 0.862 | 1.986 | 0.493 | 6.858 |
| 2 tags only | 0.817 | 0.651 | 1.270 | 0.792 | 0 |
| 2 central | 0.775 | 0.641 | 1.057 | 0.731 | 0 |
| 2 central sprint | 0.766 | 0.635 | 1.055 | 0.729 | 0 |

[All runs](possession-windows.csv) score spacing against the same
nearest recorded defender at each tag. Clip 2 starts with 5/9 overlap
and contains tracking flags. On clip 5 the central run flags 6/10 at
6.600 s, while sprint flags 5/11. In [nine first-pass and return
combinations](return-contact.csv), only a return release at 62 avoids
contact through frame 71. The isolated return result in [the release check](slices.md#clip-5-release)
uses different orders after frame 37 and cannot certify this sequence.

## Flight checks

[144 flight probes](possession-flights.csv) include repeated controls.
Hold the same synthetic right-handed handler profile across attempts
(default overall, seed 0x10c05eed). Use Animator's live grip with lane
rig seed 340 + player ID. Aim at the recorded site rounded to 0.5 m,
an offline mock decision. Use the fork's AI release speed and power
mapping, solveRelease, DiscRuntime and still air. Test forehand and
backhand independently. The first [release obstruction](release-mark.md),
standing reach or ground contact ends each probe, with unresolved
flights censored at the tag. No arm
swing, wind, launch orientation or spin was measured from the footage.

The wrapper reproduces the direct engine's release position, velocity,
orientation and spin, and its position and velocity at every 1/120 s
step. Halving the step changes position by less than 0.244 mm over these
flights. This checks integration. See [flight evidence](flight.md)
for the separate limits on physical accuracy.

At the central clip 5 opening release the backhand launches at 19.24 m/s.
At frame 21 it passes 0.51 m horizontally from the recorded O10 at a
height of 1.16 m, 1.6 s before the tag. The minimum horizontal gap to
the simulated O10 is 4.91 m at 10 Hz. O10 starts at rest despite a
tracked speed of 2.81 m/s and trails the recorded site by 4.34 m at
frame 37. Neither throw type reaches O10 by that tag. A trajectory
crossing a runner's path early cannot validate the pass. None of the
tested schedules supports a tactical ranking.


## Opening motion

Run `node play/check-openings.js` for [five complete development
clips](openings.csv) with scripted pivots. Use
`node play/slice.js 2_5 21 37 sprint 14 approach` for a moving slice.
Pass a dash for a tag-only schedule. Rest remains the comparison default.

The unrecorded half-second is a hypothesis. Project each off-disc
player backwards along their opening velocity and request a run through
their opening position. The approach variant uses one rehearsal of those
orders to estimate the displacement during acceleration. Choose the
starting positions before creating the team, then let the upstream motor
run uninterrupted. Score contact from -0.5 s. Keep the pivot anchored.
No velocity is imposed on the motor. Frame-zero errors measure how
closely it can reproduce its inputs. The later centred position differences
provide a separate check on motion within the same tracks.

Mean opening velocity error falls in all five clips. Clips 1 and 2
have contact at -0.5 s. Clip 3 shows slightly worse interior motion
error and earlier contact. Clip 4 stays clear but has nearly unchanged
interior errors. Clip 5 gains a 5/11 contact even with tag-only pivots.
Do not promote a universal moving start.

With central releases on clip 5, the approach reduces mean opening
velocity error from 1.594 to 0.039 m/s. O10 begins within 1 mm and
0.001 m/s of the supplied state. His position error at frame 37 falls
from 4.34 to 3.00 m and to 1.66 m with sprint. Across the five tags,
approach plus sprint gives mean receiver error of 1.570 m and gap
error of 0.544 m. Contact at 6.933 s blocks the return. On clip 2 the
same variant has 1.059 m receiver error versus 1.057 m from rest and
opens with a 5/10 overlap. Neither recording passes.

[Camera observations](camera-flight.md) show an overhead attempt and a
discontinuity in simulated disc orientation at release. All flight and
reach results below remain diagnostic.

## Power and timing

[80 probes](pass-power.csv) compare the AI request with 12%, 50% and
100% power for both throw types on the same ten central attempts with
approach and sprint. Three attempts require step review at every power,
leaving 56 flights. The release solver can adjust speed. These are
alternative decisions with fixed model parameters. The AI controls
repeat rows of the main comparison. A zero offset on a censored row
means the probe expired.

O10 comes within standing reach of the low-power backhand 1.33 s early,
11.04 m from the recorded site. The other seven probes miss the intended
receiver by the tag. No common setting recovers both possessions. A
standing reach alone cannot award a legal catch. The observed throw
state, the arm motion and the reason for the timing mismatch remain
unknown. Keep all downstream tactics unranked.
