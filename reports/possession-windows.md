# Can five passes be replayed without resetting the players?

The [release check](handoff.md) blocks every one of 144 requests
at each of two disc angles. Per angle, 80 fail at the [carry switch](carry.md),
32 on an interrupted step and 32 because the [hand penetrates the disc](grip.md).
These are counts of the first reason returned. One request can have
several faults.

**All fourteen players keep their motor states.** A smaller slice
reproduces the same positions and velocities when run from the same
origin. Recorded tags supply the pivot sequence for comparison. They
cannot award a catch. Each later attempt assumes an external possession
change. No combined pass, catch or tactical result qualifies.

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
with the [local fork](carry.md) at `1a1ab8d64c84db19d4bf86b8ff1811dc5e9e2529`.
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

Run [half-second orders](slices.md) from rest at the start of each
recording. The sprint comparison keeps the speed requests and changes
the movement mode. An unsuccessful release keeps the holder anchored
until the next external tag. In particular, issuing the central orders
leaves the same paths as the tags alone.

The [16 interrupted steps](interrupted-steps.csv) move an airborne
foot target back to its old plant by 2.70–2.79 cm. That number alone
does not establish impossible motion. The [same transition](release-mark.md)
can shift the foot by more than half a metre. There were no hard shifts
reported by the motor. The [carry log](carry-transitions.csv) includes
81 disc jumps of 18.1–31.6 cm even when there is no release request
or a different fault already blocks it.

| Clip and schedule | Mean position error (m) | Mean velocity error (m/s) | Mean receiver error at tags (m) | Mean gap error (m) | First contact (s) |
|---|---:|---:|---:|---:|---:|
| 5 tags or central | 1.613 | 0.930 | 3.207 | 1.317 | 2.475 |
| 5 central sprint | 1.633 | 1.026 | 3.083 | 1.178 | 2.583 |
| 5 moving approach and sprint | 1.157 | 0.832 | 2.626 | 1.319 | 1.992 |
| 2 tags or central | 0.829 | 0.665 | 1.154 | 0.941 | 0 |
| 2 central sprint | 0.821 | 0.660 | 1.152 | 0.939 | 0 |
| 2 moving approach and sprint | 0.884 | 0.711 | 1.147 | 0.836 | −0.5 |

[All runs](possession-windows.csv) score spacing against the same
nearest recorded defender at each tag. Clip 2 starts with 5/9 overlap
at rest or 5/10 overlap in the approach and contains tracking flags.
In all [nine opening and return combinations](return-contact.csv) on
clip 5, D8 and O14 meet at 2.475 s. The opening grip disqualifies O6
and the carry switch disqualifies O10. [Isolating O6 and O10](../play/slice.test.js)
gives no collision through frame 71.

## Flight and power requests

The [command](possession-flights.csv) and [held angle](possession-handoff.csv)
tables each include 144 requests with repeated controls. Both ask a
right-handed handler to aim at the recorded site rounded to 0.5 m.
The deterministic body seed is 340 plus the player ID. The offline
order specifies a forehand or backhand. No speed or spin was measured
at the instant of release.

The [80 power probes](pass-power.csv) use both throw types on the
ten central attempts with approach and sprint. Each tests the AI
request and powers of 12%, 50% and 100%. Across all powers there are
40 carry failures, 24 interrupted steps and 16 grip failures. There
is no supported initial flight state. Compare the [airborne fits](throw-orders.md)
and [O10's arm trial](return-throw.md) separately.

## Opening motion

Run `node play/check-openings.js` for the [five development clips](openings.csv)
with scripted pivots. Use `node play/slice.js 2_5 21 37 sprint 14 approach`
for a moving slice and replace 14 with a dash for tags only. The
unrecorded half-second is an approach hypothesis. Prepare each runner
under the motor and preserve the opening displacement, velocity error
and any contact from −0.5 s. No motor velocity is overwritten.

The approach on clip 5 reduces the mean opening velocity error from
1.594 to 0.039 m/s. The first receiver is already moving at about
2.81 m/s in the reference. Starting everyone at rest leaves O10
4.50 m from the recorded site at frame 37. A better opening alone
cannot resolve the formation or supply the missing release.
