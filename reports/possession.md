# M24 | The Q2 transfer

Open [Play](../Play.html), select Inferred and scrub 13.00 to 14.80 s. Recorded tags and the synthetic holder share the playback clock. Switch to Cover to see a contested attempt. Export includes the seeded resolution separately from first reach. The animation tracks the approach through first reach. Subsequent movement is open loop.

**Observed.** Clip 10 starts with O7 and identifies O2 at 14.80 s, nearest opponent 2.746 m away. The tags cannot establish the order of intervening touches. Flight between holders is unverified.

**Synthetic.** Run `npm run possession` with the [lane commands](../examples/lane.json) and pinned disc checkout from [the builder](../play/build.js). The inferred intent at +1.2 s uses the simulated pivot. Only the initial frame enters execution. GameSystem tries catches through landing, independently of the geometric first-reach marker. The [paired results](possession.csv) use relative seconds, metres, 256 shared catch seeds and reversed registration. Outcome, holder and resolutionTime show the first seed (394065380). Matched counts O2 possession by +1.8 s without a call. Contact gives the first review time through resolution for any draw. Changed counts order-dependent resolutions. Review includes path failures.

| Defence on the original play | Mean of 14 path p95s | O2 gap | First reach | O2 by transfer |
|---|---:|---:|---|---:|
| Settled champion | 2.181 m | 2.769 m | O2 +1.742 s | 248/256 |
| Lab heading challenger | 2.197 m | 2.827 m | O2 +1.742 s | 248/256 |

**Unresolved.** Both miss a recorded position by over 0.5 m at +0.1 s. Both switch from D1 first at the +0.5 s cover cue to O2 first at +0.6 s. Both cues involve contact before the catch. Keep the champion. The heading change does not improve the original transfer or separation. These are repeated random draws on one passage, with no independent validation of catch probabilities, human turning or release mechanics. Withhold tactical rankings.

## M27 | Mock throw commitment

Run `node --test play/contest.test.js` and `npm run possession`. In this stationary-pivot drill the inferred throw at 14.20 s is attempted once. The lane requires upstream availability, a grounded locked pivot and displacement within the pinned Rules travel tolerance. At initialisation the same throw fails before the first supported pivot. O7 retains possession with zero flight samples and zero catch draws. Changing aim and delaying the request by 0.2 s leaves the 12 preceding frames identical.

All 38 model and cue combinations reproduced M24. The first seed transfers to O2 about 0.058 s before the recorded tag on the original play. Eight draws per model miss that holder. Actual release time is unknown. The check covers stationary support only. It cannot establish arm range, wind-up time or legality under a mark. A travel here blocks the attempt without modelling a foul resolution.

## M28 | Matched defences

Run `npm run possession`. The same 14 starters and O7 intent face D1's inferred route (O2 has 2.77 m separation in the champion), immediate lane defence and three delayed recoveries. Cue times in seconds are relative to 13.00. Every row below has 256 assigned attempts and zero failed releases per model. This repeats one deterministic release with 256 catch draws. It cannot measure willingness to throw.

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
