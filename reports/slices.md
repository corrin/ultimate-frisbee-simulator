# Starting a replay in motion

Open [Play](../Play.html#motion) and select **Choose a slice**. Choose any
of the 20 sequences and two inclusive frame numbers. A single frame
shows the opening vectors. Use **Positions through start** for an
independent start or **Continue from frame zero** to retain the earlier
run. The latter includes contact before the visible interval. In clips
2 and 5 the continuous option can show five conditional throws from the
[grip angle](handoff.md). Each stops at first reach, ground or the next
tag. A later throw assumes a new mock possession. It cannot certify the
preceding catch.

[Position starts](player-history.md) require one earlier frame. The
[five- and seven-sample comparison](stride-clock.md) and the export
starts below are retrospective. Their input velocities generally
include two later positions. Compare the request with the actual
motor velocity and the separate check from neighbouring positions.

`node play/slice.js 2_3 247 269` prints the continuous version. Append
`history - stride slice` to prepare the team at 247, or `history - rest clip`
to reproduce the stationary opening at frame zero. Overlapping windows
of one continuous simulation have identical states. Independently
prepared ones can differ because they use fresh starting conditions.

Each frame has 14 rows. The field coordinates x and y are in metres.
UFATrack vx and vy are source estimates in m/s. The motor's horizontal
x and z components appear as simVx and simVy. Velocity error is the
length of the vector difference, so reversing direction counts even at
equal speed. Missing or nonfinite components block a slice. The schema
check covered 5,728 frames across 20 clips (80,192 player samples).
Completeness cannot establish measurement accuracy. Some vector lengths
exceed 12 m/s. Frame zero has no preceding sample for comparison.

## Preparing each runner

Use `node play/check-slice-starts.js` with Node 24.19.0 and the
[disc checkout](../play/README.md). The question is whether the motor
can reach the opening position and velocity, including the tagged
holder, without distorting the first half-second of the play. Keep any
unreached speed, displaced start, contact and support shift in the results.

The stride option gives each player a 1.5 s straight approach at their
requested speed and direction through upstream Locomotion.stepIntent.
The motor supplies acceleration, speed limits, foot state and stamina.
A separate calibration run measures the distance covered so the runner
can be created the corresponding distance behind the opening position.
No root or joint state is overwritten. The players enter the shared
field at the selected frame. The first holder enters the motor's pivot
grace period. Preparation cannot reconstruct a previous collision, the
actual support leg or an already established pivot. From the first shared
sample, contact checks and collision response include all players.

The [development comparison](slice-starts.csv) covers 1,336 overlapping
windows in clips 1–5, each with 14 players, using the same half-second
orders. Errors are mean magnitudes of vector differences. The continuous
row starts only once per clip and accumulates drift across many orders.
It is a history control, not a restart. Overlaps preclude independent
sample counts.

| Start | Initial velocity (m/s) | Initial position (m) | Position after 0.5 s (m) | Velocity after 0.5 s (m/s) |
|---|---:|---:|---:|---:|
| Rest | 3.140 | 0 | 0.839 | 0.871 |
| 0.5 s team run with stationary holder | 0.649 | 0.049 | 0.280 | 0.541 |
| 0.5 s team sprint request | 0.535 | 0.052 | 0.270 | 0.539 |
| 1.5 s team sprint request | 0.044 | 0.110 | 0.245 | 0.537 |
| Individual stride preparation | 0.015 | < 10⁻⁹ | 0.183 | 0.519 |
| Continuous from frame zero | 0.649 | 0.975 | 1.002 | 0.655 |

**Retain both independent and continuous views.** Stride preparation
reduces both half-second errors on all five clips. It still has 570 windows
with flagged contact in simulated time. In 151 windows a start differs
by over 0.5 m/s for at least one player. This display threshold has no
biomechanical significance. The [largest error](opening-misses.csv) is
O5 in clip 2 at frame 252. The track requests 12.036 m/s and this motor
achieves 7.514 m/s. Run `node play/slice.js 2_2 252 252 history - stride slice`.
Neither a tracking error nor a human speed limit follows from this gap alone.

## Camera check at the recording boundary

The [dataset authors](https://arxiv.org/pdf/2603.06585#page=30) describe
manual identity checks and bounding-box positions. Their correspondence
checks supply no independent absolute error bound. Test O10 against the
[right camera](camera-flight.md), using the bright cap in the dark jersey
pairing. The identification, frame 222 origin, cap height and alignment
are assumptions. The source and camera evidence share the same game footage.

Run `python camera_entry.py` for the [pixel rates](camera-entry.csv).
Fit a horizontal rate to [manual observations](../examples/clip5-entry.json)
at the native camera times. Compare constant velocity projected through
the fixed and radial cameras at assumed heights of 1.4, 1.7 and 2.0 m.
Compare the source vector, adjacent positions and a seven-sample linear
[SciPy Savitzky–Golay derivative](https://docs.scipy.org/doc/scipy/reference/generated/scipy.signal.savgol_filter.html).
At frame zero all three estimates use later samples offline.

| Frame interval | Cap (px/s) | Source | Adjacent positions | Seven samples |
|---|---:|---:|---:|---:|
| 210–222, into the start | 132.9 | 33.8 | 48.6–48.7 | 94.1–94.2 |
| 210–234, across the start | 132.0 | 34.3 | 49.8 | 98.0–98.1 |
| 237–255, around tracking frame 8 | 145.2 | 147.6–148.0 | 147.5–147.9 | 146.8–147.2 |

The stationary-edge assumption is suspect. All three opening estimates
understate visible horizontal motion. The running control comes close.
The two-dimensional velocity and body height are underdetermined by
the horizontal image rate. Keep the original values, flag clip 5's
opening and withhold decisions that require a verified start.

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
  timing uncertainty. This independent sensitivity check spans the
  [camera-based release window](pass-clock.md) of frames 13–15.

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
