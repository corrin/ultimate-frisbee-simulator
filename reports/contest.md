# Can first reach settle this pass?

Select **Arrival braking + passive defense** for the trials below. [O2 stopping at the target](lane.md#receiver-braking) has separate results.

**Unresolved.** The [offline replay](../Play.html) separates the recorded transfer, first physical reach, simulated possession and calls. O2 has possession in tracking at 14.8 s. No independent disc flight, hand contact, failed catch or ruling is labelled. All model outcomes below are synthetic. Keep tactical rankings blocked.

## Possession and calls

Use the original run orders, arrival braking and passive defense. D1 receives no bid, jump or catch instruction. The [catch adapter](../play/contest.js) reads 120 Hz motor poses, simulated disc positions and velocities and the motor's impact events. It continues the free flight through ground so a miss can leave the disc playable. Each trial consumes samples in order until resolution. Neither the observed receiver nor future motion goes into a player policy.

| D1 switch | First reach | O2 catch | D1 interception | Block | Drop | Foul | Strip |
|---|---|---:|---:|---:|---:|---:|---:|
| Original | O2 | 248 | 0 | 0 | 8 | 0 | 0 |
| 13.7 s | D1 | 2 | 155 | 99 | 0 | 0 | 0 |
| 13.8 s | D1 | 1 | 155 | 0 | 1 | 99 | 0 |
| 13.9 s | O2 | 248 | 0 | 0 | 0 | 0 | 8 |
| 14.0 s | O2 | 248 | 0 | 0 | 8 | 0 | 0 |

Each row uses the same 256 seeds. At 13.8 s the game's 99 receiving-foul calls return the disc to O7 for a check. Its interception branch bypasses the receiving-foul check. At 13.9 s the eight unsuccessful routine catches invoke the game's established-possession branch, yielding strips and a check with O2. That assumption has no independent confirmation. All eight [contact cases](curves.md#contact-review) stay under review even when the game reports an interception or completion.

The pinned [disc GameSystem](https://github.com/gsiener/disc/blob/f514a47a996b1b49c5244d908ab157a2890c1673/src/sim/Game.ts) supplies the unmodified private `tryCatch` method, contest scoring, rules and remedies. An isolated rules instance uses pull and reception events to establish O7 as holder before release. No pull trajectory is simulated. The adapter translates the 109.73 by 48.77 m tracking field into the game's centred axes without scaling. This comparison covers interior throws only. Catch slots assign O7 to a handler and D1 and O2 to cutters on opposite teams. The fixed stock roster uses seed `0x10c05eed`, fresh skill energy and default ratings. These identities, attributes and actions are assumptions. The lane motor retains its own stamina and body attributes. No autonomous team update runs.

## Retry timing

Use [all 18 switches and the original pass](contest.csv). For the five cases above, hold the first eligible draw, movement, contact, flight and random sequence fixed. After the first draw, ask the same upstream function every one, two or four physics steps. This changes catch polling alone. Count a change in outcome category or holder relative to 120 Hz for each seed.

At 13.8 s, 96 of 256 trials take multiple draws, with up to nine per flight. At 60 Hz five outcomes change and at 30 Hz 34 change. At 13.7 s four and 33 change respectively. The other three cases take one draw each. Seed `274050053` at 13.8 s gives a contested foul after five draws at 120 Hz and an O2 completion at 30 Hz. The [individual trials](contest-trials.csv) use elapsed seconds from 13 s. Switching the display rate never changes these physics samples.

## Single attempt comparison

[Cutting Lab](https://github.com/jay-web-apps/ultimate-sim/blob/f7a2c193130e01f2bc6bd22e7f5e0e8cf28fcc8e/src/core/sim.js) provides `Sim.resolveDisc`, which tracks one attempt per player. The [adapter](../play/pair.js) supplies the same flight and the D1 and O2 tracks. Use external controls, standing players, no synthetic stack and stock attributes. This is a two-player comparison. Its reach, reaction and block rules differ from disc. It cannot adjudicate contact or interceptions. The packages use different random generators. Compare seeds only within each model.

At 120 Hz the 13.9 s case yields 214 blocks, 31 completions and 11 drops. The defender enters the package's 1.1 m reach shortly before the receiver enters 1 m. At 20 Hz the package tests eight substeps per update and can evaluate both players together. Five of six offsets yield zero blocks, 208 completions and 48 drops. Offset four reproduces the 120 Hz totals. Seed `394065380` reproduces the change from a D1 attempt to an O2 attempt. At 30 and 60 Hz every tested offset agrees with 120 Hz across all five fixtures. The [offset table](pair-contest.csv) uses offsets in 1/120 s units. These tests do not identify the real winner.

Run `npm run contests`, `npm test` and `npm run build` with [both checkouts](../play/README.md). The browser shows counts only for matching settings. Its Changed column compares each row with that model's 120 Hz result. The Cutting Lab range includes every tested offset.
