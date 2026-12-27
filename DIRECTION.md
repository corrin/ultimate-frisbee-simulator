# Discovering strategies that work on grass

**Question.** Can AI teams discover a tactic that an unfamiliar human team can execute against opponents who are trying to beat it?

The long-term experiment is autonomous seven-a-side Ultimate. A person can follow a camera, review a possession or set up an experiment. The athletes make their own decisions. We want surprising solutions, including ones that change which options an opponent believes are available.

## What we know today

The parked replay reproduces player tracks and throw endpoints. It gives us a way to inspect evidence, test isolation of observations and catch data errors. It cannot tell us what caused a player to turn or whether a different decision would have worked. The eye-level video uses future frames to aim its camera. Keep its estimates out of training inputs.

## Constraints on every experiment

- **Private knowledge.** Fourteen players can share trained weights. Each needs a separate perception history and memory. An athlete can see, hear and feel their own movement, miss a cue, forget or anticipate. No team-wide position feed, hidden opponent targets, exact future wind, silent team channel or spectator camera. Keep a central critic isolated from actors at execution.
- **Physical commitment.** Account for momentum, traction, plant and recovery time, fatigue, jumps, reach, catch control and safe landing. Validate coupled actions such as braking while reaching. Exceptional movement needs evidence. Record the effects of contact and enforce legal space independently of reward.
- **Throwing under pressure.** Use measured joint variation in release timing, angle, velocity and spin. Account for pivot, mark and stance. Model gusts as a shared field varying over space and time. Players get local cues. Test whether a crosswind farther downfield changes risk in a way the thrower can reasonably anticipate.
- **Open tactics.** Let athletes choose movement, attention, communication, fakes and throw intent. Standard stacks and forces are useful opponents. Avoid a strategy menu or bonuses for making a particular play. Test new strategies against human-like decisions, varied skill levels and opponents trained to counter them.
- **Reuse first.** Keep MuJoCo for world state and PettingZoo Parallel for simultaneous decisions. Evaluate third-party aerodynamic models against measured throws. Benchmark 6 and 14 athletes headless before choosing training infrastructure. The [framework memo](reports/Ultimate%20simulator%20framework%20selection.md) distinguishes candidate libraries from integrated dependencies.

## Choose a question when resuming

The [session map](MILESTONES.md) has independent entry points for movement, flight, perception, learning, tactics and replay. The examples below illustrate checks for movement and perception. Pick whichever question interests you.

1. Pick a defender and freeze a possession before a cut. Give the predictor only the observed prefix. Predict reachable positions at 0.5 and 1 second using constant velocity, then compare a braking and turning model against that baseline.
2. Hold out whole possessions. Record prediction error in metres and coverage of the predicted region by starting speed and turn angle. Use a second match before claiming transfer. Sampled coordinates alone cannot establish traction, gaze or intent.
3. Pair two worlds with identical sensory evidence. Change an unseen cut in one. Test for identical inputs, memory and actions until a delayed cue arrives. Expose the cut or add an audible call as a positive control. Check masks, ordering, normalisation and rewards for leaks.

## First tactical test

Can a defender invite a pass that looks open but forces an awkward release? Use a thrower, a mark, two cutters and two defenders. Compare tight coverage, a genuine opening and an opening followed by late recovery. Give the thrower a credible alternative.

Measure whether people choose the pass in free play. In a separate assigned-target trial, measure how the mark changes their ability to execute it. Validate flight time, lateral error and height at interception opportunities using independent footage. The replay's holder changes cannot verify disc flight. A forced miss without a touch matters as much as an interception.

Count every opportunity, including ignored bait and easy resets. Test whether the defence benefits over whole points, then test again after opponents adapt. Withhold any recommendation that vanishes under plausible movement or perception errors, depends on privileged information, reverses when the time step changes or cannot be replicated in held-out human play.

The [research report](reports/Physics%20for%20Ultimate%20strategy%20discovery.md) records supporting evidence and open questions. Choose the target competition and ruleset before training. The UFA match is a replay fixture, and its field dimensions and rules should stay explicit.
