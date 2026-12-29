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

## Previous possession experiment

Run `node play/check-slices.js` to reproduce [all 728 player vectors](slice-vectors.csv)
and [52 reception trials](slices.csv) with Node 24.19.0 and disc fork
`5a1853074076aaf2768f99a95d404efb41d3d00c`, default seed `0x10c05eed`.
Use the [speed comparison](lead-speed.csv) with the longest stable pivot,
full-window run order and direct sprint with arrival braking. All 20
restart controls reproduce the prior entry, boundary error, path p95
and spacing. Four begin at frame zero and have no preceding possession.

For the other 16, start the challenger at the preceding holder change
and keep the same motor through the next change. This limits drift to one
prior possession. The CLI uses the entire preceding clip. Both use an
offline mock run order along each player's displacement to the next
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

## Regression cases

* Clip 3 O6, frames 192–287. At frame 247 the source gives
  (−4.35, 4.13) m/s. Split gives (−3.30, 1.64) m/s and cuts boundary
  error from 3.64 to 2.07 m. Entry moves from 1.8 to 1.6 s against
  1.7 s recorded. Gap error rises from 1.47 to 1.85 m. The single
  order reaches at 1.7 s but flags contact.
* Clip 5 O6, frames 0–71. The preceding holder is O6. At frame 37
  both challengers leave O6 stationary, 4.75 m off, while the tracked
  vector has magnitude 4.80 m/s. Both lose the entry. A timestamp for
  the next holder does not establish when the thrower released the disc.
  Resolve that interval before using this pivot assumption again.
