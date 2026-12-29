# How much ground do receivers lose at the start?

**Keep the current motor. Test carrying movement through the change of thrower.**
In clip 3 O6 travels 2.71 m in the half-second before the replay starts,
then the simulated player begins at rest. In clip 5 O6 travels 2.24 m
before the restart. O10 starts at frame zero. We cannot establish O10's
initial speed from earlier frames.

## Team approaches

Use the [speed comparison](pairs.md#run-and-sprint-limits) at each of the
20 longest stable pivots with the full-window order. All 40 endpoint
errors reproduce within 1e-8 m. The three cases below pass the earlier
tracking and contact screens. The wider set includes disputed runs.

Progress is displacement along the straight line from recorded start to
approach end. Lag is recorded minus simulated progress in metres. Cruise
is the first 10 Hz sample at or above 95% of the lower of requested speed
and fresh mode cap. The last column gives lag at the boundary 1.8 s before
transfer. The [traces](acceleration.csv) also give Euclidean error.

| Clip, runner, start frame | Mode | Recorded / simulated at 0.5 s (m) | Lag at 1 s | Cruise time | Lag at cruise | End lag |
|---|---|---:|---:|---:|---:|---:|
| 3 O6 247 | Run | 3.35 / 0.99 | 3.29 | 1.1 s | 3.34 | 3.64 |
| 3 O6 247 | Sprint | 3.35 / 0.99 | 3.29 | 1.2 s | 3.37 | 3.49 |
| 5 O10 0 | Run | 3.49 / 1.00 | 3.93 | 1.1 s | 4.04 | 4.83 |
| 5 O10 0 | Sprint | 3.49 / 1.00 | 3.93 | 1.4 s | 4.24 | 4.38 |
| 5 O6 37 | Either | 2.44 / 0.99 | 1.73 | 0.8 s | 1.68 | 1.97 |

About 97% of the final sprint lag is present by cruise for clip 3 O6
and clip 5 O10. This measures when the gap opens. The inferred order,
initial motion and motor response all affect its size. None of the 16
approaches with half a second of history meet the 0.20 m near-rest screen.
Four start at frame zero.

## Off-disc departures

Scan both teams in the [audited UFATrack clips](ufa.md). Require all five
preceding samples within the stated radius of the current position, then
the first failure of that condition one tick later. Require at least 4 m
net displacement over the next 2 s. Exclude possession, overlapping fast
or edge flags for that player and steps over 1.2 m in the 2.5 s window.
Keep the earliest non-overlapping windows per player per clip. Counts
vary with position noise and the threshold. These are candidates from one
game, with no independent confirmation of foot contact or effort.

| Radius | Clips 1–5 | Separate clip 10 |
|---|---:|---:|
| 0.10 m | 5 | 4 |
| 0.20 m | 30 | 9 |
| 0.30 m | 61 | 15 |

At 0.20 m replay each departure alone from rest with a single sprint
order aimed twice the observed displacement ahead. Compare the usual
mean speed request with a full 8.7 m/s request over the first second.
These offline reconstructions give no track to the motor. No training
or parameter fitting is involved.

| Median progress at 0.5 s / 1 s (m) | Recorded | Mean speed request | Full sprint |
|---|---:|---:|---:|
| Clips 1–5 | 0.72 / 1.99 | 0.93 / 2.35 | 0.99 / 3.54 |
| Clip 10 | 0.92 / 2.34 | 0.91 / 2.29 | 0.99 / 3.54 |

Full sprint trails 8 of 30 development departures at 0.5 s and 3 at
1 s. Only clip 4 player 4 at frame 7 exceeds 6.786 m/s along the
approach in the final half-second (7.09 m/s). Inspect clip 4 player 6
at frame 42 separately before relying on the fastest early bursts.
That track advances 2.53 m in 0.5 s despite the quiet history.

All 30 mean-speed runs finish short (median 0.49 m). The order requests
the average needed over two seconds, so time spent accelerating below
that speed leaves a deficit. Increasing acceleration across the board
would worsen many early overshoots. The evidence cannot validate maximal
sprint acceleration or support tactical rankings.

## Reproduce

Run `node play/check-acceleration.js` with Node 24.19.0 and disc fork
`5a1853074076aaf2768f99a95d404efb41d3d00c`, default seed `0x10c05eed`.
Inputs include [tracking flags](ufa-flags.csv) and [paired trials](lead-speed.csv).
The CSV uses clip-local IDs, zero-based start frames, lead in ticks,
history in metres (blank without five earlier frames), time in seconds
and speeds in m/s. For departures, full=true selects the one-second probe.
