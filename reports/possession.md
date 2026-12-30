# M24 | The Q2 transfer

**All release-dependent conclusions are withheld.** The [grip angle check](handoff.md) disqualifies the command-angle launch. The historical comparisons below describe the [earlier set of checks](https://github.com/corrin/ultimate-frisbee-simulator/tree/06b677f1a0e830cabdf1a6f330685064f5e3cce4/reports). Treat counts called undisputed there as raw diagnostics. Every released lane trial in the current possession tables is pending. Movement and visual comparisons before the throw remain useful.

## Support through a cut

**Keep the hand-release champion and use the repaired motor.** Compare [the previous reports](https://github.com/corrin/ultimate-frisbee-simulator/tree/62bb1cf/reports) against [the combined fork](https://github.com/corrin/disc/commit/5a1853074076aaf2768f99a95d404efb41d3d00c). [PR 71](https://github.com/gsiener/disc/pull/71) keeps an already loaded outside foot at its terrain point when a hard cut starts. The same point drives the hard-plant event. [PR 67](https://github.com/gsiener/disc/pull/67) supplies the same separation logic in both runs.

| Same-foot shifts at cut onset | Before | Candidate |
|---|---:|---:|
| D10 solo at tick 296 | 0.407 m | 0 m |
| [Receiver braking](roster.csv), direct / turning runs flagged out of 22 each | 18 / 21 | 0 / 0 |
| [Team braking](stops-roster.csv), same routes | 0 / 13 | 0 / 0 |
| [Moving start](approach-possession.csv), runs flagged out of 19 | 19 | 0 |
| [U9](../M03.md), lane / combined starts flagged out of 92 each | 24 / 24 | 0 / 0 |

Across the 44 receiver-braking runs all 33 entry times, 11 misses, gaps and contact flags agree with the previous engine. In the [hand-release replay](lane-possession.csv) all 57 raw match counts and path scores agree. For inferred pace the number of pending draws falls from 1,648 to 480 of 4,864 and matches after exclusions rise from 1,925 to 1,930. Only the opening is recorded. These extra comparisons measure sensitivity to the orders.

This check covers the motor's hard-plant coordinates. Sliding during collision resolution, rendered shoe movement, force and reach remain separate questions. U9 still misses the path on all 92 starts. The strategy verdict remains withheld.

### Engine checks

Run `node tools/test-<suite>.ts` from each disc checkout with Node 24.19.0 and Three.js 0.186.1 on Windows x64. The control at 1fba482 differs from upstream f514a47 only in the Windows path handling of the separate import checker. The combined fork is 5a18530.

| Suite | Control passed | Fork passed | Remaining failures on both |
|---|---:|---:|---|
| locomotion | 81/81 | 84/84 | None. The fork adds three checks. |
| move | 36/37 | 36/37 | Minimum centre distance 0.558 m against a requirement above 0.60 m |
| ai | 67/70 | 67/70 | Two unnecessary dive checks and 74.2% completions over 360 throws against a 75% lower bound |
| camera | 69/71 | 69/71 | Attacking lead room 94.369% and marker framing 98.763% |

The move check samples 300 seconds per seed (20260729, 11, 777) at 10 Hz. Its failure blocks relying on hard contact resolution. The AI check uses the engine's own policy. It does not validate the scripted lane.

## O3 and D10

[Replay the regression](../play/moving-contact.test.js) with `node --test play/moving-contact.test.js`. Use Q2 sequence 10, frame 120, the [lead-in](../examples/lead-in.json), [lane orders](../examples/lane.json), 120 Hz and the default motor seed `0x10c05eed`. Only the initial lineup supplies positions to the motor. The solo comparison measures the distance between two independent runs. The pair runs together with no disc or thrower.

| Centre distance at frame 146 | Independent runs | Pair | Full team |
|---|---:|---:|---:|
| Moving start | 0.598 m | 0.697 m | 0.697 m |
| Moving start and team stops | 1.245 m | 1.245 m | 1.245 m |

The recording shows 2.625 m at frame 146 and a minimum of 1.568 m across frames 120–148 at 10 Hz. The pair and full team both report impact at tick 314 (14.617 s), with centres 0.6374 m apart inside the combined 0.64 m radius. The other twelve players are unnecessary for this failure. Keep all 256 opening draws under review.

For both solo comparisons the gap first undershoots the recording by more than 0.5 m at frame 131, by 0.823 m. At frame 146 the individual position errors are 0.472 m for O3 and 2.539 m for D10. Team stops avoid contact and reduce those errors to 0.412 m and 1.785 m. The early discrepancy predates D10's hard plant. The inferred orders, starting motion and motor remain possible causes. Tracking between samples is unknown.

## Receiver approach and turn

**Keep the original orders as the control.** In [Play](../Play.html), start with O7's hand release and compare **O2 turns** with **O2 and D1 turn**. O2 alone tracks the recording more closely but collides with D1. Turning both improves both paths over the original orders and preserves the opening catch count. The recorded gap is 2.746 m. Neither runner clears the 0.5 m path screen in the paired turn.

The [solo replay](../play/moving-contact.test.js) starts O2 at frame 120 with the same jog as the moving start. The upstream classifier also selects jog. Position error exceeds 0.5 m at frame 133, before traffic changes O2's position at tick 201 (13.675 s). Removing all other players changes the direct path by less than 2 mm through frame 148. The solo p95 is 1.150 m. This isolates a mismatch in the requested route or its execution.

Use the [existing inferred turns](../examples/bend-orders.json) for just O2 or both O2 and D1. Each switches to the original destination at +0.6 s. The moving comparison uses a one-second lead-in, D10's inferred jog and team braking. Each row holds the throw and 256 catch seeds constant within its start.

| Opening orders | O2 p95 | D1 p95 | Final gap | First contact | O2 after checks |
|---|---:|---:|---:|---:|---:|
| Original | 0.951 m | 1.671 m | 2.769 m | None | 239 |
| O2 turns | 0.487 m | 2.179 m | 2.518 m | +0.792 s | 0 |
| Both turn | 0.797 m | 1.309 m | 2.770 m | None | 239 |
| Moving, original | 1.147 m | 1.685 m | 2.874 m | None | 240 |
| Moving, O2 turns | 0.563 m | 2.282 m | 2.392 m | +0.708 s | 0 |
| Moving, both turn | 0.974 m | 1.411 m | 2.888 m | None | 240 |

In the moving replay the isolated pair reproduces contact at tick 205. The recorded pair stays at least 1.513 m apart at 10 Hz. All 256 draws are disputed when only O2 turns. [All 114 scenarios](cutter-possession.csv) include reversed registration and retry checks. The 18 switches per model test sensitivity to D1's orders. Only the opening has a recorded outcome.

### Receiver timing across clips

[Cross the receiver gait and turn](cutter-lead.csv) on the same 19 receptions as the defensive lead-in comparison. Other players either run directly or follow their own inferred bends, giving 38 runs. Keep team braking and inferred defensive pace. Infer only the receiver's first second of gait offline. The gait changes in 26 runs and a bend is available in 24. Entry is the first 10 Hz sample within 0.82 m of the recorded reception point. Timing error covers entries only.

| Receiver request | Mean receiver p95 | Mean gap error | Entries | Mean absolute timing error |
|---|---:|---:|---:|---:|
| Run then direct | 2.119 m | 0.416 m | 30 | 0.393 s |
| Run then bend | 2.007 m | 0.553 m | 28 | 0.207 s |
| Inferred gait then direct | 1.987 m | 0.409 m | 30 | 0.447 s |
| Inferred gait then bend | 1.839 m | 0.551 m | 28 | 0.218 s |

Each configuration has 28 contact warnings. Both lost entries are clip 1 frame 113 with initial contact. Only eight runs across five receptions clear all four contact, tracking and support screens. Each retains five entries. In that subset the gait change worsens mean timing error from 0.26 to 0.32 s. In clip 3 frame 174 with direct routes, O7's jog reduces p95 from 2.058 to 0.620 m but enters at 1.1 s against 1.4 s observed and 1.5 s under the run request.

Reproduce with the [replay commands](../play/README.md) on disc 5a18530, Node 24.19.0 and Three.js 0.186.1. The motor seed is 0x10c05eed. The first catch seed is 394065380. Both sets of orders use these recordings for reconstruction. No tactical ranking follows.

## Defensive approach speed

At frame 131, when the solo gap first falls more than 0.5 m short, D10 travels at 5.56 m/s against 3.34 m/s recorded. The direction of travel differs by 1.62°. [Twenty overlapping half-second windows](d10-approach.csv) end at frames 125–144 before the original plant. Speed is displacement divided by 0.5 s. Heading is the displacement angle from positive field x toward positive y, in degrees. These are measurements on one approach.

Use the [engine classifier](../play/pace-orders.js) on each defender's median 10 Hz speed from frames 120–130. Only D10's first request changes, from run to jog. From frame 130 the commands are identical. This is an offline reconstruction. The engine receives neither observed velocities nor a trajectory to follow.

| D10 lead-in and braking | Mean absolute speed error | Mean heading error | Position error at frame 144 |
|---|---:|---:|---:|
| Run, receiver stops | 1.65 m/s | 4.99° | 2.75 m |
| Jog, receiver stops | 0.98 m/s | 4.96° | 1.42 m |
| Run, team stops | 1.57 m/s | 4.99° | 2.32 m |
| Jog, team stops | 0.97 m/s | 4.96° | 1.36 m |

With receiver braking, the jog delays O3/D10 contact from +1.617 s to +1.708 s. The [first draw](../play/moving-contact.test.js) with seed 394065380 resolves on the contact tick. All 256 opening draws remain disputed, including the 240 raw matches.

**Keep the scripted champion.** With team braking, both [moving starts](lead-possession.csv) give 240 undisputed opening matches out of 256. Adding the jog lowers mean player p95 from 1.965 to 1.891 m. O2's p95 stays at 1.147 m against the stationary champion's 0.951 m. The defender gap remains 2.874 m against 2.746 m recorded and 2.769 m for the champion. Across the opening and 18 alternative cues, both team braking runs exclude 2,560 of 4,864 draws and retain 2,160 matches. Only the opening has a recorded outcome.

### Other receptions

[Repeat on the full roster](lead-roster.csv) from rest one second before scoring. The control asks every runner to run along the observed lead-in displacement toward twice that displacement from the start. The challenger changes only defenders' gait labels. Both use the same stationary pivot and the same 1.8 s of direct or turning orders. Clip 2 frame 25 lacks history. Clip 3 frame 192 and clip 5 frame 90 lack a stable pivot. That leaves 19 receptions and two routes each. Six runs have tracking warnings.

| Lead-in and braking | Mean defender p95 | Mean team p95 | Mean absolute transfer gap error | Runs with contact |
|---|---:|---:|---:|---:|
| Run, receiver stops | 2.166 m | 2.139 m | 0.521 m | 33/38 |
| Inferred, receiver stops | 1.955 m | 2.031 m | 0.565 m | 32/38 |
| Run, team stops | 1.898 m | 1.921 m | 0.431 m | 30/38 |
| Inferred, team stops | 1.747 m | 1.843 m | 0.424 m | 28/38 |

All four have the same 29 entries and nine misses, with three changes in entry time and zero support shifts. The gap uses the defender nearest at recorded transfer. Only five routes across three receptions clear contact and tracking screens under every configuration. On those five, inferring gait changes mean gap error from 0.750 to 0.841 m with receiver stops and 0.685 to 0.650 m with team stops. Clip 3 frame 174 isolates the risk. With turns and receiver stops, defender paths improve but the gap error grows from 0.119 to 0.778 m.

Reproduce with `node play/check-lead.js` and `npm run possession -- lead` on disc 5a18530, Node 24.19.0 and Three.js 0.186.1. The upstream disc head f514a47 is an ancestor of the fork. Cutting Lab's upstream head matches f7a2c19. No engine patch is required for this comparison.

## Moving starts and stopping at targets

In [Play](../Play.html), choose **Team stops at targets** to see all four comparisons. Team braking uses the upstream TeamAI stop request for every runner with the same receive preset as O2. The moving start uses the recorded 12.0 s lineup and [one extra order per runner](../examples/lead-in.json). O7 stays anchored. The motor produces the velocities at 13.0 s.

The [opening and 18 alternatives](approach-possession.csv) share the 13.0 to 14.8 s scoring window, throw command, 256 catch seeds and roster reversal checks. Starting a second earlier moves O7's grip origin about 0.19 m because the pivot starts in a different recorded location.

| Opening | Mean player p95 | O2 p95 | D1 p95 | Defender gap | O2 after checks |
|---|---:|---:|---:|---:|---:|
| Scripted champion | 2.181 m | 0.951 m | 1.671 m | 2.769 m | 239/256 |
| Moving start | 2.002 m | 1.150 m | 1.757 m | 2.784 m | 0/256 |
| Team stops | 2.156 m | 0.951 m | 1.571 m | 2.877 m | 239/256 |
| Moving start and team stops | 1.965 m | 1.147 m | 1.685 m | 2.874 m | 240/256 |

The moving start alone gives 240 raw O2 matches, all disputed. At +1.467 s D10 cuts on the loaded right foot. O3 and D10 make contact at +1.617 s. A [solo run](../play/contest.test.js) reproduces the shift after 296 ticks with one unchanged target on disc eddbffef. [Upstream issue 69](https://github.com/gsiener/disc/issues/69) reproduces it on main f514a47. The combination avoids shifted support in all 19 scenarios but contact still excludes ten. Registration reversal changes no native rulings.

**Broader comparison.** For 22 additional approaches from rest, compare [receiver-only braking](roster.csv) with [team braking](stops-roster.csv). These motion-only trials use the same inferred targets. All 44 receiver entry times or misses agree. Mean absolute gap error at transfer falls from 0.640 to 0.574 m on direct routes and 0.728 to 0.659 m with turns. Neither approach shows a shifted support point. Contact flags fall from 15 to 14 and 17 to 16. Each route group includes two flagged tracking windows.

Keep team braking available for comparison. The recorded opening gap is 2.746 m, so the champion still matches separation more closely. The moving start worsens O2's path. The missed O6 entry on clip 1 frame 113 and the broader stopping-distance error remain unresolved. The stop preset applied to intermediate bends is a hypothesis about intent.

Run `npm run possession -- approach`, `node play/check-roster.js`, `node play/check-roster.js stops`, `npm test` and `npm run build` with the [pinned dependencies](../play/README.md#run-or-rebuild).

## Braking at bends

**Archived on eddbffef.** Reject the final-destination-only stop request. [Team stops](stops-roster.csv) and [the challenger](finish-roster.csv) agree on all 22 direct approaches. On the 22 turning approaches the same inferred targets and turn times go to both motors. The challenger uses the native run intent for the first leg and TeamAI's stop request for the final one. The first aim is beyond the bend, so neither request guarantees a stop at the bend itself.

| Turning routes | Stop requests throughout | Final destination only |
|---|---:|---:|
| Mean absolute gap error at transfer | 0.659 m | 0.909 m |
| Receiver entries | 16 | 15 |
| Runs with shifted support | 13 | 15 |
| Runs with contact | 16 | 16 |

O2 reaches the area at +1.4 s on clip 1 frame 209 with team stops and misses it with the challenger. Both runs have contact. O6 still misses on clip 1 frame 113 and the simulated gap increases from 0.890 to 1.544 m against 0.640 m recorded. These are movement diagnostics only. Reproduce with `node play/check-roster.js finish` at [the experiment commit](https://github.com/corrin/ultimate-frisbee-simulator/commit/1b29e350debb1d14300d13c1c983bd40df9cd5c7).

## Hand-release comparison

**Keep the hand-release champion.** All three variants miss the path target. On the recorded opening the inferred pace gains one match while its separation error rises from 0.023 m to 0.295 m. Defender heading improves neither measure. See the [57 comparisons](lane-possession.csv) and [replay](../Play.html).

| Opening | Mean player p95 | O2 gap (recorded 2.746 m) | O2 by 14.8 s |
|---|---:|---:|---:|
| Champion | 2.181 m | 2.769 m | 239/256 |
| Defender heading | 2.197 m | 2.827 m | 239/256 |
| Inferred pace | 2.166 m | 2.452 m | 240/256 |

Run `npm run possession`, `node play/check-contest.js`, `npm run control` and `npm run build` with the [pinned dependencies](../play/README.md#run-or-rebuild). Every model uses O7's animated grip, identical throw instructions and 256 shared seeds for the opening and 18 D1 alternatives. All 19 champion rows reproduce the [grip baseline](grip-possession.csv). Reversing the roster changes no native ruling. Only the opening has a recorded outcome.

**Retry timing.** At the +0.5 s D1 switch the champion has 97 draws with multiple attempts. Keeping the first roll, movement and flight fixed, [60 Hz changes eight rulings and 30 Hz changes 35](grip-contest.csv) relative to 120 Hz. Contact already excludes all 256. With inferred pace, 14 rulings change without earlier player contact. [Seed 274050053](../play/contest.test.js) gives a block at +1.617 s and a completion at +1.750 s. The first flagged contact is at +2.408 s. The slower checks are sensitivity tests. They cannot tell us which outcome is real.

Pending includes the union of changed outcomes or holders across retry rates in either registration, contact or a shifted foot through the ruling, calls, missing rulings and registration sensitivity. The table excludes pending draws from the last column. Passing those checks does not establish possession or validate a strategy.

**Control remains unmeasured.** The [control check](grip-control.csv) agrees across 120 and 240 Hz and both registration orders on the opening. The disc stays within O2's reach for 50 ms but falls short of 150 ms. The longer interval yields a brief touch. A geometric reach cannot tell us when the hands secure the disc.

## Sight and recovery from the grip

**Keep the scripted champion.** The overhead view, bodycam disc and vision checks use the simulator's held disc point from Animator.discAnchor. The camera for policy observations still assumes a fixed look along +x. It does not reproduce measured gaze. O2 receives only two visibility flags after the assumed 0.2 s delay. A visible disc can still be held.

[Run the visibility checks](grip-sight.csv) with `npm run sight`. At 120 and 240 Hz the round body screens let O2 see the disc at the start and respond at +0.2 s. The box screens delay each event by 0.1 s. Moving O3 into the throwing lane does not hide the initial grip. Placing O3 halfway between the starting centres of O2 and O7 hides it under both shapes. The response moves to +0.3 s with round screens and +0.5 s with boxes. These are synthetic controls. The [delayed-throw test](../play/sight.test.js) checks that changing a future release cannot change earlier observations.

[Run the recovery comparison](grip-recovery.csv) with `npm run recovery`. With round screens O2's immediate response increases the opening match count from 239 to 240 of 256, but worsens O2's path p95 from 0.951 to 2.390 m and the gap from 2.769 to 4.971 m against 2.746 m recorded. Both registration orders agree. A count under pending means the ruling needs review for a call, contact, shifted support, missing resolution or retry sensitivity. Matched is raw.

D1 responds to O2's jersey reversal only in the synthetic turn. Both roster orders give capture at +0.8 s, delivery at +1.0 s and the subsequent plant at +1.333 s. The disc crosses x = 47 m at +1.700 s. D1 arrives at +2.275 s. Both scripts already miss the pass and all turn trials require review. D1's policy observes the jersey, so the result cannot establish whether D1 saw the release.

## Cutting on visible flight

In [Play](../Play.html), choose **O2 cuts on visible flight (experiment)** and scrub past 14.50 s. The displayed cue time is when O2 first sees the change. The cut time is when the assumed 0.2 s delivery delay ends. The camera for observations still looks along +x regardless of spectator controls.

**Keep the scripted cut.** Run `npm run visible-flight` to reproduce [126 rows](visible-flight.csv) using the [pinned engines](../play/README.md#run-or-rebuild). The comparison includes the combined cue from the held-disc controls below. It keeps the same O2 sprint target for every visual response. The scripted baseline has no additional sprint. The table shows round screens and the 256 paired catch draws on the original pass. Recorded separation is 2.746 m.

| Cut cue | Response after clip start | O2 path p95 | Nearest defender | O2 by 14.80 s |
|---|---:|---:|---:|---:|
| Script | None added | 0.951 m | 2.769 m | 239/256 |
| Disc visible | 0.2 s | 2.390 m | 4.971 m | 240/256 |
| Wrist separation | No response | 0.951 m | 2.769 m | 239/256 |
| Disc growing relative to jersey, alone or with increasing wrist gap | 1.5 s | 0.951 m | 3.306 m | 239/256 |

Three.js projects the disc centre, two rim points, wrist and jersey edges after line-of-sight checks. O2 receives only apparent ratios or absence. One mock decision requires the wrist gap to grow beyond one apparent disc diameter. The other requires the disc diameter to grow beyond half the apparent jersey width. Both require adjacent visible samples. These are hypotheses for this passage. Neither threshold nor the jersey and wrist proxies have been validated against human vision.

The mock handler starts an upstream backhand windup at +0.4 s and cancels it at +0.7 s through Animator's charge events. Only due gestures reach the rig. O2 receives no script or release event. Neither holding nor faking triggers the size response. Delaying the throw from +1.2 to +1.6 s moves the response from +1.5 to +1.9 s with or without the fake. A midpoint screen still permits the response. With O3 in the lane the first seeded catch occurs before O2 responds. All paired registration orders agree. Controls use one catch seed per throw and no catches for the four-second holds. Only the opening has a recorded target.

The size cue improves spacing over immediate pursuit but misses the 0.5 m gap tolerance. A cut command and the ability to spot a throw are separate hypotheses. These results cannot establish what the recorded cutter saw or intended.

## Held-disc controls

**Do not promote either growth cue.** [Run the checks](held-approaches.csv) with `npm run held-approaches` and `npm run visible-flight`. The combined decision keeps the same size threshold and also requires increasing wrist separation in the same two observations. It preserves the opening response at +1.5 s and the delayed response at +1.9 s. It still triggers without a release.

We reuse 22 recorded reception windows, two route choices (direct and turn) and two screen shapes. In each counterfactual the thrower holds the disc throughout. The recording supplies starts and sparse orders. The motor generates the positions. Decisions are logged without steering the players so each cue sees the same movement. The test checks every sampled full-team position against the existing approach replay. The last two 10 Hz samples are too late for delivery inside the 1.8 s window.

| Decision | Full team, usable / 88 | False cuts | Pair only, usable / 88 | False cuts |
|---|---:|---:|---:|---:|
| Wrist separation | 37 | 0 | 40 | 0 |
| Apparent size | 32 | 4 | 40 | 6 |
| Both growing | 32 | 2 | 40 | 2 |

Usable means at least two consecutive observations of all required landmarks. The fixed +x camera sees the disc centre at least once in only 42 of the 88 full-team runs. A missing view supplies no evidence of correct recognition. The wrist-only decision also misses the original throw. Repeated routes and screen shapes share starts, so these counts cannot estimate human error rates.

[Minimal regressions](../play/visible-flight.test.js) use the pinned disc engine with no catch draws. On Q2 clip 1, reception frame 350, O3 approaching O9 causes the size response at +0.7 s in the isolated direct run. The combined check suppresses it. On clip 5, frame 71, O6 turning towards O10 causes both growth responses at +1.7 s. The apparent ratio rises from 0.4976 to 0.5006 with the disc still held. Both failures survive removal of the other twelve players, with no contact or shifted support. The combined check used these cases during development.

## Archived body-centre comparisons

**Release warning.** Body-centre possession results are invalid for strategy. See the [hand release comparison](flight.md#hand-release).

Open [Play](../Play.html), select Inferred and scrub 13.00 to 14.80 s. Recorded tags and the synthetic holder share the playback clock. Switch to Cover to see a contested attempt. Export includes the seeded resolution separately from first reach. The animation tracks the approach through first reach. Subsequent movement is open loop.

**Contact review.** The lane checks every player pair along the straight segments between consecutive motor samples using Three.js Line3. This covers grounded body discs only. The flag time is the end of the interval. It cannot resolve fouls or prevent a collision. Existing contact counts reproduced across all 19 cues for the champion, heading and [pace](cut-pace.md) inputs.

The replay withholds a disputed holder. In the table, pendingReview includes contact or a shifted support foot through the ruling in either roster order, calls, missing rulings and order sensitivity. The undisputedMatches column filters these from raw O2 matches. At the +0.5 s switch the champion has two raw O2 matches and the heading challenger one. Both have zero after review. The opening retains 248 for each. All rows still fail the movement check.

**Observed.** Clip 10 starts with O7 and identifies O2 at 14.80 s, nearest opponent 2.746 m away. The tags cannot establish the order of intervening touches. Flight between holders is unverified.

**Synthetic.** Run `npm run possession -- legacy` with the [lane commands](../examples/lane.json) and pinned disc checkout from [the builder](../play/build.js). The inferred intent at +1.2 s uses the simulated pivot. Only the initial frame enters execution. GameSystem tries catches through landing, independently of the geometric first-reach marker. The [paired results](possession.csv) use relative seconds, metres, 256 shared catch seeds and reversed registration. Outcome, holder and resolutionTime show the first seed (394065380). Matched counts O2 possession by +1.8 s without a call. Contact gives the first review time through resolution for any draw. Changed counts order-dependent resolutions. Review includes path failures.

| Defence on the original play | Mean of 14 path p95s | O2 gap | First reach | O2 by transfer |
|---|---:|---:|---|---:|
| Settled champion | 2.181 m | 2.769 m | O2 +1.742 s | 248/256 |
| Lab heading challenger | 2.197 m | 2.827 m | O2 +1.742 s | 248/256 |

**Unresolved.** Both miss a recorded position by over 0.5 m at +0.1 s. Both switch from D1 first at the +0.5 s cover cue to O2 first at +0.6 s. Both cues involve contact before the catch. Keep the champion. The heading change does not improve the original transfer or separation. These are repeated random draws on one passage, with no independent validation of catch probabilities, human turning or release mechanics. Withhold tactical rankings.

## M27 | Mock throw commitment

Run `node --test play/contest.test.js` and `npm run possession -- legacy`. In this stationary-pivot drill the inferred throw at 14.20 s is attempted once. The lane requires upstream availability and a [grounded pivot that stays at its established spot](pivot.md). At initialisation the same throw fails before the first supported pivot. O7 retains possession with zero flight samples and zero catch draws. Changing aim and delaying the request by 0.2 s leaves the 12 preceding frames identical.

All 38 model and cue combinations reproduced M24. The first seed transfers to O2 about 0.058 s before the recorded tag on the original play. Eight draws per model miss that holder. Actual release time is unknown. The check covers stationary support only. It cannot establish arm range, wind-up time or legality under a mark. A travel here blocks the attempt without modelling a foul resolution.

## M28 | Matched defences

Run `npm run possession -- legacy`. The same 14 starters and O7 intent face D1's inferred route (O2 has 2.77 m separation in the champion), immediate lane defence and three delayed recoveries. Cue times in seconds are relative to 13.00. Every row below has 256 assigned attempts and zero failed releases per model. This repeats one deterministic release with 256 catch draws. It cannot measure willingness to throw.

| D1 decision | First reach | Champion O2 / miss / unresolved | Heading O2 / miss / unresolved | Contact flags per model |
|---|---|---:|---:|---:|
| Opening | O2 | 248 / 8 / 0 | 248 / 8 / 0 | 0 |
| Tight +0.0 | D1 | 2 / 254 / 0 | 1 / 255 / 0 | 256 |
| Recover +0.5 | D1 | 2 / 254 / 0 | 1 / 255 / 0 | 256 |
| Recover +0.6 | O2 | 248 / 0 / 8 | 248 / 8 / 0 | 256 |
| Recover +1.1 | O2 | 248 / 8 / 0 | 248 / 8 / 0 | 0 |

Miss includes interceptions, blocks and drops. Calls count as unresolved. Contact overlaps those columns and excludes the play from clean wins. In the CSV, pendingReview covers calls, unresolved results, contact, shifted plants and registration sensitivity. The separate review column includes reconstruction failures.

## M30 | Recovered play verdict

**Withhold a tactical verdict.** Open the [13.50 s recovery](../Play.html#recovery) at the transfer and advance the switch to 13.60 s. Both engines flip first reach in one recorded frame. Both flag contact before resolution. The champion also reports a shifted plant on the earlier recovery. A different contact ruling could remove the apparent interception.

The first sampled path failures at 13.10 s are O4, D6, D13 and O14. Their errors alone do not establish that D1 could recover. The same starting assumptions apply to everyone, and a one-frame change reverses the apparent winner. The original holder match therefore cannot validate the recovery margin. Keep the champion, with no training or tactic ranking from these trials. A measured release, contact and player trajectories around the switch would test the margin. Replay the forks again with perception-driven reactions.

## M12, M25 and M29 | Seeing the throw

Archived [whole-play comparison](sight.csv) uses the same seeds and clip as M24. Times are relative seconds. The script champion has no reactive adjustment. The challenger gives O2 a private plan to cut upfield once on seeing the disc. Three.js 0.186.1 casts rays from assumed eye height (upstream stature less 12 cm) along a fixed look back toward +x with a 120 degree square view. Two jersey edges and the disc centre are sampled at 10 Hz. Only visible cue booleans reach the decision after two samples (0.2 s, assumed). No release event enters it. The held disc at hip centre is inside the thrower's body proxy, so this fixture cannot model a visible held disc or a pump fake.

**Synthetic controls.** In the recorded setup the first visible disc sample at +1.3 s prompts a cut at +1.5 s. Champion and challenger both reproduce O2 possession in 248/256 draws. The first completion moves from +1.742 s to +1.717 s. No promotion on one inferred throw.

In the screen fixture move O3 to (49.5, 25.25) m and leave him stationary. At +1.3 s the running cutter can see a jersey edge but the round screen hides the disc. Moving O3 aside restores the disc. At fixed player positions varying the hidden throw leaves both action histories identical through delivery of the last identical sample.

**Failure exposed by possession.** The screened disc becomes visible at +1.4 s. O3 catches the first draw at +1.475 s, before the cue could arrive at +1.6 s. Zero of 256 draws reach that response before resolution. No O2 transfer. The CSV excludes post-resolution actions. Replacing cylinders with boxes at the same width and halving the physics step independently both hide the marginal jersey edge. Neither reverses the disc timing or holder result. Exact gaze, screen silhouette and visual delay remain unmeasured. The teammate also changes the catch contest, so comparing screen present versus absent cannot isolate visual effects.

## M26 | Reactive recovery and repeated verdict

Archived [results in seconds and metres](recovery.csv) compare the scheduled champion with a visual challenger in both registration orders. The opening and turn let D1 respond to a reversal of O2's visible jersey across his own fixed view. This assumes jersey recognition and can mistake relative movement for a cut. D1 receives only the projected horizontal coordinate or absence, two samples late. The motor waits for the next upstream footstep. Opposite cuts behind a screen produce identical observations and no response. O2 retains a separate visual queue and private cut plan.

**Synthetic turn.** Add [0.6, 2, 47, 18, "sprint"] to the lane. Capture +0.8, delivery +1.0, first subsequent plant +1.333. At the first sample where the disc passes x = 47 m (+1.758), D1 is at x = 44.70 m versus 43.97 m for the champion. He reaches the plane at +2.275. Both miss all 256 transfers. Reversing registration preserves the result. A miss without the recovery gives no evidence of defensive success.

**Repeated M30 verdict.** Numeric cues keep the assigned defence and let O2 react. The 0.5 and 0.6 s forks still give 2 and 248 O2 matches respectively, both with contact. The opening gives 248 matches for both models. No promotion. Timing columns refer to the first seed through resolution. Empty crossings mean the trial ended before the plane was reached. The screen and reaction tests exercise the decision boundary, without validating human vision or the disputed contact.

## M17 to M19 | Release and mark

Run `npm run hands` and `node --test play/hands.test.js`. [Synthetic trials](hands.csv) use the M15 level throw at power 0.5, the same O2 aim and both steps. Move D8 to (52.4, 26.09) facing O7. O7 faces downfield toward decreasing x. Upstream Animator.discAnchor supplies the actual carry grip at release. Only that grip is supported. The rig's half shoulder width, upper arm, forearm, hand and disc radius bound horizontal reach from the torso. A request at (60, 1, 26) in Three.js coordinates fails before flight.

**Offsets.** Right and left grips on the same (53.45, 26.09) pivot put the disc at field y = 25.429 and 26.685 m. With the delayed mark, the right-hand flight crosses O2's x plane at +1.556 s, 1.407 m high. The left-hand flight enters D8's [release review](release-mark.md) at +1.225 s at both rates. Discard the apparent O2 catch for that flight. These two handedness fixtures cannot establish the ability to switch hands or release from an arbitrary offset.

**Mark.** D8 initiates the upstream marking pose at +1.10 or +1.15 s. Three.js intersects the relative wrist segment with the disc bounding sphere (0.1365 m). The earlier right-hand case enters the contact volume at +1.21296 s and +1.21297 s at half step. The later one misses at both rates. A separate between-sample crossing test also rejects a path 1 mm above the volume. Closest is the nearest sampled centre distance. Both wrist and body review stop the trial before any draw or crossing is recorded.

**View.** O2 can see the two right-hand releases. Placing stationary O3 at (49.5, 25) hides the later one without wrist contact. O3 then catches the first draw. No tactical claim. A bounding-sphere touch is a review flag, not proof of a hand hitting the thin disc. The animated wrist and carry pose have no measured release or deflection validation.

## M20 to M23 | Who controls the disc?

Every player gets one motor step per world tick. An omitted request means idle. A duplicate or unknown player invalidates the orders before any step. In the [single-player case](../play/control.test.js), O2 jumps from (45, 24). After 40 idle ticks the hip is 1.497 m high. Withhold orders for two seconds. O2 must land. A scheduler that steps only players with orders leaves the receiver suspended. Use the same gravity and commitment checks for sparse orders and attempted reversals.

The archived [control comparison](control.csv) uses relative seconds, 120 and 240 Hz, both registration orders and the first M24 seed for the GameSystem champion. The challenger grades uninterrupted standing-reach eligibility on the free flight, with no catch assigned. It keeps multiple or competing reaches before control unresolved. A first defensive reach is a possible block. The control intervals are sensitivity cases. Staying in reach does not measure grip.

**M20.** During the lane cut O2 requests a jump at +1.2 s. Locomotion supplies the gather, retained horizontal motion, takeoff at +1.333 and landing after the last airborne sample at +2.108. A second jump request toward the opposite corner and then a stop yield one airborne interval with decreasing vertical velocity and constant horizontal velocity. At 120 Hz the counterfactual free flight gives O2 a centre reach at +1.708 and 50 ms control at +1.758, compared with +1.742 and +1.792 on the ground. The hand test gives +1.650 and +1.700. A disputed contact at +0.650 blocks all four jump times. The jump has no measured advantage.

**Airborne steering.** In disc 5a18530, `Locomotion.stepAir` accepts a horizontal thrust of 0.7 m/s² from any direction control during a jump. Even an idle target can supply a direction. In [the lane](../examples/lane.json), jump towards (46.5, 25.5) at +1.2 s, ask to jump towards (43, 20) at +1.4 s, then stop with that target at +1.55 s. Without a ground constraint the horizontal velocity changes from (1.929, 2.648) to (1.690, 2.268) m/s while in flight at 120 Hz. Exclude that path. The [world](../play/disc.js) sends an empty movement request while the athlete is airborne. The upstream motor handles takeoff, flight, contact and landing. The [regression](../play/control.test.js) also isolates O2, runs towards x = 55, jumps after 1 s and requests x = 35 on the next tick. Only a grounded player can initiate the reversal.

Run `node --test play/control.test.js`, `node play/check-control.js --centre` and `node play/check-control.js`. With Node 24.19.0 the full lane has zero horizontal velocity change over 94 airborne samples at 120 Hz and 189 at 240 Hz for the repeated jump. The [centre](control.csv) and [hand](grip-control.csv) comparisons each cover 72 cases including both registration orders and seed 394065380. With [the gather correction](gather.md) in disc `1a1ab8d`, the twelve jumping cases in each table reach 16.7 ms earlier at the centre and 25 ms earlier at the hand. The classifications stay the same. All twelve remain blocked at +0.650. This synthetic constraint says nothing about this receiver’s measured jump height or possession.

**M21 and M22.** At 50 ms all four combinations of step and order agree. The opening gives O2 control. At 150 ms it is a brief touch. Move D1 to (50, 25.8) m and hold position for a possible block before O2. Aim toward (44, 14) m for an untouched miss. At the +0.6 recovery O2 reaches at +1.667 but D1 contests before control at +1.700. The first champion draw gives a completion. Withhold that result. Keep both models as diagnostics until control is measured.

**M23.** [WFDF 2025-2028, rule 12.5](https://rules.wfdf.sport/wp-content/uploads/2025/03/WFDF-Rules-of-Ultimate-2025-2028-Pocket-Format.pdf) requires players taking a position to avoid initiating contact. Three.js Line3 checks closest separation along relative D1/O2 motion between ticks against the two motor radii. Report the end of the first flagged interval. Projected overlap or upstream impacts through the result exclude a clean holder. This is a review trigger without assigning responsibility. At 120 Hz tight and late recoveries flag at +0.975 and +1.217. The separated opening passes. A synthetic through-run with separated endpoints also flags. This planar check cannot judge vertical clearance or contact outside the monitored pair between ticks.
