# What limits a cutter's change of direction?

![Matched cut speeds and repeated sprint times](turns.svg)

**Keep tactical rankings blocked.** The engine often turns and accelerates too quickly on fresh legs. It also recovers fully between repeated shuttle sprints where the published group slowed. These are separate failures.

## Test fixed before scoring

Use the twelve DFL development windows in [the previous experiment](lane.md). Keep the existing 0.50 m/s entry and 15 degree signed turn tolerances. Report every attempt. For an isolation drill, issue two run orders through the upstream direction interface. Start stationary three seconds before the bend. Request the observed approach speed rounded to 0.5 m/s. At the bend, change direction by the observed signed angle rounded to 5 degrees and release the pace request. The motor owns acceleration, foot state, braking and speed limits. No state resets. Neither angle nor pace is a prediction.

Score the original 0.5 s entry and exit windows. Compare speeds every tenth using centred 0.2 s displacements. Use 0.5 m/s as the exit error screen. Report timing only if the 25% and 75% crossings are distinguishable at 10 Hz and the speed stays at least 1 m/s across them. This diagnostic screen avoids inferring heading from less than 20 cm displacement. It is not a measured sensor limit. Repeat with a cue 0.3 s earlier, and separately with the same requested pace on exit. Keep the original clock in every case. Report failures to achieve the turn separately from excessive exit speed.

## Fresh cuts

After scoring football, apply the identical drill to all 27 indexed development cuts from the one Ultimate game. [Every attempt](matched.csv) · [Speed profiles](turn-profiles.csv) · [Data sources and splits](../CUTS.md).

| Source and request | Matched | Exit too fast | Exit too slow | Mean exit error (m/s) | Faster turn among timed pairs |
|---|---:|---:|---:|---:|---:|
| Ultimate, run | 23/27 | 13 | 5 | +0.93 | 9/12 |
| Ultimate, earlier cue | 25/27 | 24 | 0 | +2.32 | 8/14 |
| Ultimate, maintain pace | 24/27 | 2 | 11 | −0.54 | 10/13 |
| Football, run | 11/12 | 11 | 0 | +2.14 | 8/8 |
| Football, earlier cue | 12/12 | 12 | 0 | +3.31 | 9/9 |
| Football, maintain pace | 11/12 | 6 | 0 | +0.50 | 7/7 |

Errors use matched attempts only. Each variant has its own matched subset. In Ultimate the mean run exit error is +1.92 m/s on six diagonals, +1.28 on seven squares and +0.09 on ten reversals. A blanket speed reduction risks making other cuts worse. The early cue and pace variants show why an assumed command matters. The recorded bend is a geometric anchor. It cannot tell us the player's actual decision time, intended effort or foot placement. The matched set conditions on the achieved angle, so the misses remain relevant.

## Recovery

The [synthetic repeat test](repeats.csv) issues two 2 s sprint directions, brakes for one or ten seconds and repeats twelve times on one continuous athlete per condition. With one second rest the 90° exit displacement drops from 13.04 to 11.22 m, while the 150° case changes from 7.13 to 6.92 m. With ten seconds each starts at full stamina. These are game outcomes only.

For a separate check use [Table 2 of the repeated-sprint study in female football players](https://pmc.ncbi.nlm.nih.gov/articles/PMC7706679/). The protocol uses six 20 m out-and-back sprints with 20 seconds passive rest. The group mean rises from 7.31 to 8.11 s. The [simulated times](shuttle.csv) are 6.95 s throughout. The upstream motor ends each run at 87.39 stamina and recovers to 100 before the next start. The one-second sensitivity case ends at 7.325 s on sprint six.

The simulated athlete receives the reversal at the 20 m crossing and overshoots by 2.10 m. The return ends at the starting line. Braking is included in rest. Gates are relative to each stationary start. The athlete is never repositioned. This approximates the protocol without anticipatory foot placement, a photocell start or participant-specific attributes. The test rules out relying on the default recovery curve here. It does not set a universal target time or establish which physiological mechanism is missing.

## Reproduce

Use the [engine](../play/README.md), [DFL development export](../CUTS.md) and [plot environment](lane.md). Run from the repository root with Node 24.

```powershell
node play/matched.js
node play/repeats.js
.venvs/load/Scripts/python.exe turn_report.py
npm test
```

The reports use the pinned upstream default athlete and seed. No reserved match is scored. All scripts and diagnostics remain outside the athlete's decision policy.
