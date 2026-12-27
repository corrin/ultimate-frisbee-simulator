# Pick a session

**18 independent experiments. Six optional combinations.** Pick any green item by ID. No need to finish a row, follow the letters or install a training stack first. The [recorded replay](README.md) is the starting point. The [interactive map](Milestones.html) works locally after cloning. Select a card to copy a session brief.

If you want to **watch something**, try S1. To **teach an agent**, try A1. To **test a surprising tactic**, try B1. To **work on physics**, try D1 or M1.

An arrow means the experiment produces an input for the named combination. Only the combination needs all three inputs. The combinations each cover one comparison using existing outputs. None requires a full match simulation.

```mermaid
flowchart LR
    M1["M1 · Braking and cuts"] --> M4["M4 · A tired defender"]
    M2["M2 · Repeated sprints"] --> M4
    M3["M3 · Jump and reach"] --> M4
    D1["D1 · Disc flight"] --> D4["D4 · A gust at release"]
    D2["D2 · Moving gust"] --> D4
    D3["D3 · Release errors"] --> D4
    P1["P1 · Looking away"] --> P4["P4 · The blind cut"]
    P2["P2 · Hearing a call"] --> P4
    P3["P3 · Fading memory"] --> P4
    A1["A1 · Learn to look"] --> A4["A4 · Scout the cutter"]
    A2["A2 · Predict a cut"] --> A4
    A3["A3 · Hidden information"] --> A4
    B1["B1 · Invite a pass"] --> B4["B4 · Is the trap worth it?"]
    B2["B2 · Catch window"] --> B4
    B3["B3 · The reset option"] --> B4
    S1["S1 · Choose a camera"] --> S4["S4 · Review a decision"]
    S2["S2 · Fork a replay"] --> S4
    S3["S3 · A stall decision"] --> S4
    classDef single fill:#d9f6e9,color:#103c33,stroke:#389376
    classDef combo fill:#e3eaff,color:#182e63,stroke:#6e87bd
    class M1,M2,M3,D1,D2,D3,P1,P2,P3,A1,A2,A3,B1,B2,B3,S1,S2,S3 single
    class M4,D4,P4,A4,B4,S4 combo
```

## How to finish a session

Ask for one ID, for example “Do P2 from MILESTONES.md, then park it.” Reuse an existing library or recording where possible. Keep the first version to one drill, clip or comparison. Leave a runnable example, a repeatable check, a short result and the largest remaining uncertainty. If a model loses to its baseline, record the result and stop. A negative result counts.

Use synthetic inputs wherever a dependency would otherwise hold up a session. Label assumptions, keep units in metres and seconds, and save the seed or clip and frame so the example can be replayed. The outputs below are proposed deliverables. None has been completed yet.

## Movement

| ID | Pick | Build in one session | Stop when |
|---|---|---|---|
| M1 | Braking and cuts | Freeze a defender before a turn. Overlay constant velocity and a traction-limited reach region at 0.5 and 1 second. | On held-out clips report position error, region area and how often the actual location falls inside. Use no future samples for prediction. |
| M2 | Repeated sprints | Give two synthetic athletes different acceleration and recovery profiles. Run the same shuttle drill with short and long rests. | Plot sprint times and recovery. Turning fatigue off removes the rest effect. Label the coefficients as assumptions. |
| M3 | Jump and reach | Animate one standing reach, running jump and landing from a side view with a scripted target. | Report earliest touch height and recovery time. A target beyond reach and a second jump before landing both fail. |
| M4 | A tired defender | Combine M1, M2 and M3 for a single high pass with a prescribed crossing time. | Show the earliest touch for a fresh and a fatigued defender and which movement constraint determined the margin. |

## Disc and weather

| ID | Pick | Build in one session | Stop when |
|---|---|---|---|
| D1 | Disc flight | Run a flat and a banked 175 g throw with an existing flight solver. Export time, position and orientation. | Plot both flights and quantify arrival and landing changes when the integration step is halved. This checks numerical stability only. |
| D2 | Moving gust | Animate a synthetic crosswind front over a pitch and sample it at three stationary flags and one moving probe. | Arrival order and lag agree with the prescribed front speed. A zero-gust case reproduces steady air. |
| D3 | Release errors | Sample complete release states for a balanced throw and a rushed pivot, preserving correlations between speed, angle and spin. | Show the two distributions and reproduce them by seed. Zero variation returns the chosen release exactly. |
| D4 | A gust at release | Feed D3 releases into D1 through D2. Compare one target in steady wind and a moving gust with identical release samples. | Plot the distribution of height and lateral error at the target plane. Count throws that never reach it. |

## Perception

| ID | Pick | Build in one session | Stop when |
|---|---|---|---|
| P1 | Looking away | In one tracked clip, replay two scripted head turns from the same position using the existing sight filter. | Show when a cutter vanishes and reappears, including occlusion and delay. A hidden cut cannot change the visible input. |
| P2 | Hearing a call | Place a caller, teammate and opponent on a synthetic pitch. Model distance, masking, delay and uncertain direction. | Both listeners can hear a clear call after the appropriate delay. Masked or silent calls reveal no location or identity. |
| P3 | Fading memory | Feed a short synthetic track with missing observations into a per-player position estimator. | Plot the estimate and uncertainty through the gap. Changing the unseen path leaves the estimate unchanged until the next observation. |
| P4 | The blind cut | Combine P1, P2 and P3 on one cut behind a defender. Replay it with a warning, silence and a misleading call. | Show belief and true position separately. The three estimates diverge only after a perceptible cue. |

## Learning

| ID | Pick | Build in one session | Stop when |
|---|---|---|---|
| A1 | Learn to look | Train a small agent to turn its head left or right to reacquire a moving target in a synthetic drill. Use delayed local observations. | Compare time to reacquire and misses against a fixed scan on unseen seeds under the same turn limit. Save a policy and one replay. |
| A2 | Predict a cut | Fit a lightweight predictor of a visible cutter’s next displacement from past observations in the existing clips. | Compare one-second error against constant velocity on entirely held-out possessions. Report sample size and misses. |
| A3 | Hidden information | Extend the replay isolation test with a stateful probe. Vary a hidden cut, player update order and private intent. | Identical sensory histories and seeds give identical actions and memory. An exposed cue changes the probe after its delay. |
| A4 | Scout the cutter | Add A2 predictions to A1’s scan policy and run the A3 checks on both variants. | Report reacquisition time and misses on paired trials. Reject results if either policy uses hidden state. |

## Deceptive defence

| ID | Pick | Build in one session | Stop when |
|---|---|---|---|
| B1 | Invite a pass | Stage a thrower, two targets and a defender. Vary how late the defender closes an offered lane. Use a simple chooser with delayed cues. | Plot take-up against closing time. Two openings that look identical until commitment produce the same choice. The chooser is a hypothesis about humans. |
| B2 | Catch window | Send a scripted disc path past a receiver and defender with prescribed reach windows. Vary only arrival time. | Distinguish a block, clean catch, uncontested miss and ambiguous tie. Record the timing margin for each. |
| B3 | The reset option | Score a small table of hypothetical outcomes for the invited throw, reset and wait options. Vary the cost of conceding the reset. | Find where a defence that forces more misses still loses overall. Include every opportunity in the denominator. |
| B4 | Is the trap worth it? | Join B1 choices, B2 outcomes and B3 values. Compare tight coverage, a genuine opening and a late recovery. | Show choice rate, failure given choice and net value against two different thrower assumptions. Identify where the ranking reverses. |

## Replay and rules

| ID | Pick | Build in one session | Stop when |
|---|---|---|---|
| S1 | Choose a camera | Parameterise the 3D renderer for a second player in Q2 sequence 10. Export matching five-second clips from both perspectives. | Both clips start on the same frame and follow the chosen tracks. Label reconstructed gaze and keep editorial cameras out of agent inputs. |
| S2 | Fork a replay | Freeze one recorded sequence. Compare continuing straight with one scripted cut for the next second while other tracks remain recorded. | The two paths match through the branch frame. Replaying the same inputs is deterministic and the original clip stays intact. |
| S3 | A stall decision | Pick a ruleset and implement a small event test for a legal stall count, release and possession change. Cite the rule and use synthetic event times. | Show just-before and just-after examples plus a contested case. Keep uncertain calls explicit. The UFA feed lacks release timestamps. |
| S4 | Review a decision | Use S1 to show S2’s two branches with S3’s synthetic stall events overlaid. | Export the same moment in both branches and label recorded motion, scripted motion and rule outcome separately. |

## What counts as evidence

The map is for choosing work. A passing software test alone cannot establish tactical value. The [research direction](DIRECTION.md) describes the later checks against independent throws, unfamiliar opponents and real players. The [framework memo](reports/Ultimate%20simulator%20framework%20selection.md) lists candidate libraries. Use only the ones needed for the selected experiment.
