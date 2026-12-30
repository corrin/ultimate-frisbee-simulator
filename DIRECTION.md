# Discovering strategies that work on grass

**Question.** Can AI teams discover a tactic that an unfamiliar human team can execute against opponents who are trying to beat it?

The long-term experiment is autonomous seven-a-side Ultimate. A person can follow a camera, review a possession or set up an experiment. The athletes make their own decisions. We want surprising solutions, including ones that change which options an opponent believes are available.

## What we know today

The [shared physics test](reports/whole-play.md) suspends tactical
comparisons. One [fitted release](reports/throw-orders.md) drives
each flight. A mock coach can see the recording. No participant
receives the comparison, future instructions or privileged observations.
[Turn cues](reports/facing.md) reduce the number of reversals on the
separate film views from 15 to 5 out of 70. The [camera-depth comparison](reports/track-depth.md)
shows why the published tracks need independent position checks.

The parked replay reproduces player tracks and throw endpoints. It gives us a way to inspect evidence, test isolation of observations and catch data errors. It cannot tell us what caused a player to turn or whether a different decision would have worked. The eye-level video uses future frames to aim its camera. Keep its estimates out of training inputs.

## Constraints on every experiment

- **Private knowledge.** Each decision depends only on what that player sees, hears and remembers. Fourteen players may share trained weights. They keep fourteen independent memories. Speech reaches teammates and opponents through the same hearing model. Internal joint feedback stays in the motor controller. No world state, team-wide position feed, hidden opponent targets, exact fatigue values, future wind, silent team channel or spectator camera. Keep a central critic isolated from actors at execution.
- **Physical commitment.** Account for momentum, traction, plant and recovery time, fatigue, jumps, reach, catch control and safe landing. Validate coupled actions such as braking while reaching. Exceptional movement needs evidence. Record the effects of contact and enforce legal space independently of reward.
- **Throwing under pressure.** Use measured joint variation in release timing, angle, velocity and spin. Account for pivot, mark and stance. Model gusts as a shared field varying over space and time. Players get local cues. Test whether a crosswind farther downfield changes risk in a way the thrower can reasonably anticipate.
- **Open tactics.** Let athletes choose movement, attention, communication, fakes and throw intent. Standard stacks and forces are useful opponents. Avoid a strategy menu or bonuses for making a particular play. Test new strategies against human-like decisions, varied skill levels and opponents trained to counter them.
- **Reuse first.** Keep MuJoCo for world state and PettingZoo Parallel for simultaneous decisions. Evaluate third-party aerodynamic models against measured throws. Benchmark 6 and 14 athletes headless before choosing training infrastructure. The [framework memo](reports/Ultimate%20simulator%20framework%20selection.md) distinguishes candidate libraries from integrated dependencies.

## Model the human interaction that decides the play

Every athlete needs a private eye-level view, including cutters away from the disc. A cutter can see the thrower’s torso while a teammate hides the release hand. A defender can see the cutter but miss a change in disc position. Test each cue separately from the viewer’s eye position and facing, with a field of view, intervening bodies and a delivery delay. Looking back while running must be possible. Movement direction alone cannot establish gaze.

Decide how much detail to simulate when working on a particular play. Movement, sightlines and contact can each need different levels of detail for the same person. Leave those choices open across roles. For example, a raised hand can obscure a release without touching the disc. Test visibility and contact separately against the same physical situation. If plausible ways of modelling the hand lead to different decisions, record what evidence would distinguish them and leave the conclusion open.

Keep scripted intent and reactive behaviour distinct. A scheduled cut can proceed while the disc is hidden. A correction attributed to seeing the release must wait for that observation. Holding intent and other cues fixed, changing an unseen release must leave the cutter’s observations and actions identical until a visible difference reaches them. Test a clear sightline as the positive control. Inferred poses, gaze and timing remain assumptions unless measured independently.

## Current priority

Follow the [whole-play physics plan](WHOLE-PLAY.md). Give an external coach
the entire recording, run every player and the disc together, and test the
largest error throughout the play. The [milestone checklist](MILESTONES.md)
records earlier experiments. Defer the [sparse command test](RECONSTRUCTION.md)
and the following decision tests until the physical comparison holds.

1. Infer a few instructions from the recording offline. Let the engine run with no access to future decisions or recorded paths. Score positions and interactions on the original clock.
2. Freeze the extraction method and model before scoring held-out clips. A target inferred using later frames cannot be used to claim prediction. Use a second match before claiming transfer.
3. Pair two worlds with identical sensory evidence. Change an unseen cut in one. Test for identical inputs, memory and actions until a delayed cue arrives. Expose the cut or add an audible call as a positive control. Check masks, ordering, normalisation and rewards for leaks.

## First tactical test

Can a defender invite a pass that looks open but forces an awkward release? Use a thrower, a mark, two cutters and two defenders. Compare tight coverage, a genuine opening and an opening followed by late recovery. Give the thrower a credible alternative.

Measure whether people choose the pass in free play. In a separate assigned-target trial, measure how the mark changes their ability to execute it. Validate flight time, lateral error and height at interception opportunities using independent footage. The replay's holder changes cannot verify disc flight. A forced miss without a touch matters as much as an interception.

Count every opportunity, including ignored bait and easy resets. Test whether the defence benefits over whole points, then test again after opponents adapt. Withhold any recommendation that vanishes under plausible movement or perception errors, depends on privileged information, reverses when the time step changes or cannot be replicated in held-out human play.

The [research report](reports/Physics%20for%20Ultimate%20strategy%20discovery.md) records supporting evidence and open questions. Choose the target competition and ruleset before training. The UFA match is a replay fixture, and its field dimensions and rules should stay explicit.
