# Starting a replay in motion

Run `node play/slice.js 2_3 247 269` to print Q2 clip 3, frames 247 through
269 inclusive. Replace either frame number to select any 10 Hz window,
including a single frame. The command runs the motor from frame zero and
selects the output window. An overlapping slice of the same replay must
have identical player states. This is a command-line diagnostic. The
existing Play viewer retains its comparison scenarios.

Each frame has 14 rows. The field coordinates x and y are in metres.
UFATrack vx and vy are source estimates in m/s. The motor's horizontal
x and z components appear as simVx and simVy. Velocity error is the
length of the vector difference, so reversing direction counts even at
equal speed. Missing or nonfinite components block a slice. The schema
check covered 5,728 frames across 20 clips (80,192 player samples).
Completeness cannot establish measurement accuracy. Some vector lengths
exceed 12 m/s. Frame zero has no preceding sample for comparison.

The engine starts at rest at the replay origin. It has no supported
moving-state constructor. No tracked velocity is injected. Motion,
support, stamina and contact history continue through the selected start.
The recorded and simulated vectors can differ substantially. A slice
with a mismatch cannot establish what would happen from the recorded
state. Tracking data stay outside player policies.

## Checking movement against positions

The default slice script, `history`, divides each interval between holder
tags into half-second orders, with any shorter remainder first. Each
order uses the existing approach request from the recorded displacement.
The motor receives only that active order. This is offline reconstruction.
An order can span the chosen slice boundary and use positions beyond it.
Append `continuous` or `split` to the command for the longer orders.

At each interior frame, positionVx and positionVy give displacement from
the preceding sample to the following one divided by 0.2 seconds.
sourceDifference compares that estimate to UFATrack velocity. motionError
compares it to the motor. These checks stay blank at clip edges. The two
recorded estimates share the same tracking source and differ by 0.295 m/s
on average. Neither independently establishes instantaneous velocity.

Across [five development clips](slice-windows.csv), each of the 18,914
interior player samples gets equal weight, including flagged tracks.

| Script | Error vs vx, vy (m/s) | Error vs displacement (m/s) | Position error (m) |
|---|---:|---:|---:|
| Continuous | 1.854 | 1.945 | 2.764 |
| Split | 1.378 | 1.490 | 1.817 |
| History | 0.661 | 0.833 | 1.026 |

History improves all three measures on each clip. Use it to inspect
motion. Clips 1–3 still flag contact and the denser script supplies more
information. These results cannot establish autonomous performance.

## Previous possession experiment

Run `node play/check-slices.js` to reproduce [all 1,176 player vectors](slice-vectors.csv)
and [84 reception trials](slices.csv) with Node 24.19.0 and disc fork
`5a1853074076aaf2768f99a95d404efb41d3d00c`, default seed `0x10c05eed`.
Use the [speed comparison](lead-speed.csv) with the longest stable pivot,
full-window run order and direct sprint with arrival braking. All 20
restart controls reproduce the prior entry, boundary error, path p95
and spacing. Four begin at frame zero and have no preceding possession.

For the other 16, start the challenger at the preceding holder change
and keep the same motor through the next change. This limits drift to one
prior possession. The CLI uses the entire preceding clip. Continuous uses
one offline mock run order along each player's displacement to the next
holder change or clip end. Split adds a separate order for the final
1.5 s of intervals at least 2 s long. The comparison uses identical
commands after the handover. A holder tag sets the pivot constraint.
These scripts do not simulate a legal transfer or autonomous decisions.

| Mean over 16 | Restart | Continuous | Split |
|---|---:|---:|---:|
| Team velocity error at handover (m/s) | 3.523 | 2.665 | 1.768 |
| Team position error at handover (m) | 0 | 1.001 | 1.129 |
| Receiver velocity error at handover (m/s) | 3.129 | 2.998 | 2.286 |
| Receiver position error 1.8 s before transfer (m) | 0.961 | 2.410 | 2.343 |
| Receiver path p95 (m) | 2.181 | 3.047 | 3.053 |
| Defender gap error at transfer (m) | 0.967 | 1.056 | 1.018 |
| Target entries (count) | 16 | 15 | 15 |
| Contact flags (count) | 12 | 14 | 11 |
| Tracking flags (count) | 5 | 7 | 7 |

The restart places everyone at the recorded positions by construction.
Flags include the preceding interval when simulated. No support shifts
occur. Only three split runs clear both screens. **Reject both challengers**
on position, spacing and entries. The stationary control remains a
baseline only. Withhold tactical conclusions.

History over the preceding possession reduces team velocity error at
handover to 1.001 m/s and position error to 1.112 m. Restricting history
to the last 1.5 s (recent) gives 0.991 m/s and 1.116 m. Both retain
15 entries. Mean path p95 is 3.055 m and 2.663 m respectively, and gap
error is 1.017 m and 0.972 m. Neither beats the restart on those outcomes.
Four history runs and two recent runs clear both screens.

## Regression cases

* Clip 3 O6, frames 192–287. At frame 247 the source gives
  (−4.35, 4.13) m/s. Split gives (−3.30, 1.64) m/s and cuts boundary
  error from 3.64 to 2.07 m. Entry moves from 1.8 to 1.6 s against
  1.7 s recorded. Gap error rises from 1.47 to 1.85 m. The single
  order reaches at 1.7 s but flags contact. History gives (−4.38, 3.21)
  m/s and reduces boundary error to 1.16 m. Entry is 0.2 s early.
* Clip 5 O6, frames 0–71. The preceding holder is O6. At frame 37
  history leaves O6 stationary, 4.75 m off, while the tracked
  vector has magnitude 4.80 m/s. The source disc coordinates coincide
  with O6 through frame 36 and are 18.05 m from O6 at frame 37.
  All moving variants lose the entry. A timestamp for
  the next holder does not establish when the thrower released the disc.
  See the [release check](#clip-5-release) for the effect of ending the pivot during flight.

## Clip 5 release

**Holding O6 until O10's reception costs the return entry.** Test the
first pass in Q2 clip 5 with the [right camera, file 4](https://drive.google.com/file/d/10B1JIlg9EV_ThdbAhfw4s9tQOIQeK-_m/view).
The 22.76 s stream appears to cover tracks 4 and 5 together. Treat the
alignment as provisional. Frame numbers count decoded frames from zero
at 30000/1001 fps (FFmpeg 8.1.1). The left view misses the thrower.

* Around frames 212–228 a dark-shirted player bends to pick up the disc.
  A white marker faces the thrower. The disc leaves around frames 263–266.
* The dark receiver reaches overhead under pressure around frames 326–339
  and turns back for the return. This is consistent with tracking frame 37
  about 3.7 s after pickup. The return reaches the group around frames
  420–440, consistent with the next change at tracking frame 71.
* Subtracting the visible flight interval from 3.7 s suggests a release
  around 1.4 s into track 5. Sweep tracking frames 11–18 to cover the
  timing uncertainty. These are hypotheses, with no fitted frame selected.

Run `node play/check-slices.js` for the [paired results](slice-release.csv).
To inspect a single hypothesis at the handover use
`node play/slice.js 2_5 37 37 history 14`. The optional final argument
requests release during the initial possession. The motor must have a
legal established pivot. The script releases that constraint and gives
the thrower a movement order through the next scheduled change. The
other 13 keep their orders. Their states through frame 38 match the
control. The next holder tag anchors O10. No velocity is injected.

| O6 measure | Anchored to frame 37 | Release frames 11–18 |
|---|---:|---:|
| Velocity error at frame 37 (m/s) | 4.80 | 0.32–0.45 |
| Position error at frame 37 (m) | 4.75 | 0.47–0.65 |
| Path p95 over the return approach (m) | 6.65 | 1.21–1.32 |
| Defender gap error at frame 71 (m) | 2.62 | 0.29–0.30 |
| First target entry after frame 53 | Miss | 1.6 s |

Recorded entry is 1.7 s. No case flags tracking, contact or support
shifts. This experiment tests pivot timing only. It cannot verify the
flight, catch legality or a universal release offset. The other clips
and the default diagnostic retain the holder-tag control.
