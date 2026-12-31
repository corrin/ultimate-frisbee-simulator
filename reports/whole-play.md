# Can all fourteen players and the disc stay on the recorded play?

**No complete possession passes.** [Run the physics review](../Play.html#physics).
Choose a throw and a clock. Click a runner and use **Next shirt view** when
available. Change **Running orders** to compare the two simulations at the
same tick. Below the shared run, open the individual
throw to try another release or save its order. The [acceptance plan](../WHOLE-PLAY.md)
uses a provisional 10 cm maximum for each player and the disc. A gap, doubtful
contact, unverified delivery or missing velocity can block a result even if
every observed centre is close.

The [grip check](grip.md) finds a hand inside the disc in all 28 stationary tests.
The [carry trial](carry.md) also blocks all 120 O12 approaches. A [conditional
return throw](return-throw.md) can fit the observed pass and still miss the
launch velocity the grip produces. The [wrist comparison](wrist-window.md)
separates hand pose from the uncertainty in the disc mark.

### O12 to O9 from the earlier release

[Open the two-handed rim trial](../Play.html#pincers). The field-line
fit at 240 Hz puts O9 within 7.2 cm of the horizontal hip estimate at
the last paired sighting. O9 still misses the roster track by as much
as 1.73 m. The other 13 horizontal tracks stay within 9.9 cm of their
respective references. The [earlier arm motion](../Play.html#hands)
crosses the hands and moves an ankle 30.1 cm in one step. The [takeoff
check](catches.md#running-jump) removes that discontinuity on this run.
Footing, release and possession remain unverified. See [the measured
gaps and camera uncertainty](reception.md).

Compare the [running orders](sprints.md) from the same earlier opening.
The ground tracks fit, but the runner misses the pass. The trials below
retain their original clocks, releases and interaction rules.

**Disc coverage.** The [disc and shadow comparison](sun-flight.md)
rechecks these team orders with additional exposures and a second estimate
of depth. Each misses 10 cm before contact. Orange diamonds show this
check separately. On O12's pass the first miss is at the opening tick.
Keep the original comparisons below as diagnostics.

## How far can each run get?

These are the last scored ticks with [turn cues](facing.md) at 120 and 240 Hz. The two error
columns cover the 120 Hz prefix. The first includes interpolated track
samples. The second compares displacement vectors across the same original
100 ms intervals, divided by 0.1 s. Keeping the positions close can conceal
a large velocity error.

| Clip and pass | Through at 120 / 240 Hz (s) | Largest player miss | Largest 100 ms velocity error | First interaction under review |
|---|---:|---:|---:|---|
| 5 · 1 | 0.808 / 0.946 | O10 · 9.5 cm | 0.95 m/s | D8 and O14 |
| 2 · 4 | 1.067 / 1.071 | O9 · 9.9 cm | 0.67 m/s | D3 and O5 |
| 5 · 2 | 0.608 / 0.608 | D8 · 9.6 cm | 1.07 m/s | O6's reach |
| 5 · 4 | 0.933 / 0.938 | D2 · 43.0 cm | 2.86 m/s | O6's reach |

[Stops and coverage](facing-play.csv) · [All initial velocities](facing-players.csv)
· [Original line-ups](facing-lineups.csv) · [Every tick](facing-clock.csv)
· [Disc exposures](facing-exposures.csv) · [Throw orders and flight checks](throw-orders.md)

Using only the team reference for clip 5 pass 2, all 14 simulated centres
and the disc fit the provisional position budget through 0.608 s at both
clocks. The disc and shadow check reaches 32.0 cm during this interval.
The team reference has 12 paired disc
observations and 3 additional sightlines. A sightline gives only a lower
bound on the distance. There are six complete team observations before
the first contact check, and the first is 33.37 ms after release. D8's
first measured interval already misses by 1.07 m/s. Its largest velocity
change is almost entirely [along the camera’s depth axis](track-depth.md).

Both returns to O6 reach the fingers at both rates. At 0.617 s on pass 2
the rim meets the right little finger. The moving-surface review already
warns at 0.6125 s at 240 Hz. At 0.942 s on pass 4 the rim meets the left
thumb. Switching directly to the stock throwing grip would displace the
disc by 21.1 and 17.5–17.7 cm respectively, and turn the plate by about
74° and 85°. [Inspect the grip at each touch](registered-grips.csv).
Neither trial establishes possession. In the other two plays, a pair
away from the disc needs review before the reception.

The track itself can disagree with the film. On clip 2 at exposure 402,
D1's [estimated hips](player-sightlines.csv) miss the track by at least
3.10 m across the camera ray, even with multiple lenses, two pose estimates,
seven clock offsets and unrestricted hip height. [Reassigning the entire
lineup](assignment-sightlines.csv) still leaves at least three misses above
10 cm. A small track error here cannot certify the actual positions.

The [D1 comparison](chase.md) uses the times that three runners leave
and return to the other camera. At 120 Hz, the median distance between
D1's simulated hips and seven more photographed sightlines falls from
4.50 m to 5.3 cm. Depth and the timing of the crossings remain uncertain.
The D3 and O5 collision still blocks this play.

## What was given to the coach

The external script can inspect all of these development recordings.
SciPy fits the approach, directions and pace of each cut using the stock
motor. Starting speed is requested through a run-up. No observed root
velocity, position corrections or fitted waypoints are assigned to the live
body. A script can call for a turn or a catch. The engine has to execute it.
Resuming a slice replays its approach and prefix, preserving the stride,
velocity, disc orientation and angular velocity. Velocities in the player
table refer to the opening of the flight.

1. [Individual fits](whole-play-fits.json) start with [UFATrack](https://github.com/open-starlab/UFATrack)
   player tracks and disc observations recovered from the original cameras.
   The published disc coordinates between possession tags are interpolations.
   The [first shared run](whole-play.csv) keeps the 14 sets of orders together.
2. [Vary approach length](whole-run-ins.csv) for the close pairs and
   [try reaches](whole-reach.csv) with the native poses. The selected O6
   attempts begin the reach 0.15 s before the arrival estimate.
   [Compare the shared outcome](cued-play.csv).
3. Use [release windows](../examples/pass-cameras.json) on the camera
   clock. The original line-up trails release by one video exposure on
   2 · 4 and 5 · 2. Apply the same offset to all 14 original tracks and
   [refit their commands](registered-cuts.json). Test the same commands
   at both physics rates. Run the chosen throw from the estimated release
   position with no mid-flight corrections. Keep all scoring and future
   orders outside the player observation interface.
4. [Compare the registered run](registered-play.csv) with a second set of
   orders using [visible shirt directions](facing.md). Select a reach
   from the [timed trials](registered-grip-options.csv). Both returns use
   a reach 0.15 s before the centre of the arrival bracket, without a
   whole-body turn. Neither receiving runner has a new turn cue.
5. Stop the shared score before a surface warning, body intersection,
   support failure, disc touch or landing. The live mesh checks and
   [continuous contact review](facing-contact.csv) use different
   methods. A conservative warning can occur before a sampled intersection.
   Continue a separate free flight for the throw comparison alone.

All measurements refer to these specific model versions and input choices.
Neither error budget is established as field measurement precision.
