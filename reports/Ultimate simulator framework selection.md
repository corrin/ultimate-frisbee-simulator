# Ultimate simulator framework selection

**Every tactical decision depends only on the player's sight, hearing and private memory.** Body feedback belongs inside the motor controller. PettingZoo separates observations by player. Our application must enforce and test what each observation contains under [the repository rules](../AGENTS.md).

## What to adopt

| Component | Decision | What the project gets |
|---|---|---|
| [MuJoCo](https://github.com/google-deepmind/mujoco) | Import now · Apache 2.0 | Rigid-body dynamics, articulated bodies, contact and Windows x64 binaries. Begin with measured limits on motion. Add joints where reach or foot placement changes the outcome. |
| [MoCapAct](https://github.com/microsoft/MoCapAct) and [dm_control](https://github.com/google-deepmind/dm_control) | Single defender benchmark | [D5 misses the turn](../M01.md). Test approach and braking before using this controller for tactics. Check the 2020 body, actuator order and observation inputs before attempting team integration. |
| [PettingZoo](https://github.com/Farama-Foundation/PettingZoo) | Import now · MIT | Its Parallel API accepts one set of simultaneous actions and returns observations and outcomes for each player. Keep this interface thin enough to replace for high-throughput training. |
| [FrisPy](https://github.com/tmcclintock/FrisPy) | Import for offline comparisons · MIT | A [175 g Ultra-Star definition](https://github.com/tmcclintock/FrisPy/blob/master/frispy/disc.py) and [parameterised aerodynamic model](https://github.com/tmcclintock/FrisPy/blob/master/frispy/model.py). Test whether the force and moment calculations can be reused independently of its trajectory solver. |
| [BenchMARL](https://github.com/facebookresearch/BenchMARL) | Add after environment tests · MIT | PettingZoo support, experiment tooling and [MAPPO](https://arxiv.org/abs/2103.01955) as a cooperative baseline within each team. Budget for team grouping, custom environment registration and opponent selection. |
| [DeepMind soccer](https://github.com/google-deepmind/dm_control/blob/main/dm_control/locomotion/soccer/__init__.py) and [OpenSim](https://github.com/opensim-org/opensim-core) | Reference tools · Apache 2.0 for both codebases | Inspect configurable teams, contact and humanoids in soccer. Use OpenSim to examine disputed movements. Check contributed model terms separately. |

## Fourteen private perspectives

Give each player a private sensor stream, **one of 14 independent recurrent memory states**. Players may share trained weights. Prohibit cross-player attention, shared live memory and silent team messages. Keep ground truth in the simulator, spectator replay and an isolated training critic. No critic features or state may feed back into the actors during play.

**Sight.** Head direction, gaze, distance and occlusion determine what appears. Deliver delayed, imperfect relative bearings, ranges, motion and visible body cues. A defender turning away loses sight of a cut. Their last estimate ages and its uncertainty grows until they look back or hear a cue.

**Hearing.** Deliver audible calls and movement sounds from either team, subject to direction, delay, masking and intelligibility. Hidden intentions, effort and world telemetry must stay outside tactical observations.

**Leakage tests.** Replay paired worlds with identical sensory histories and random seeds. Change an unseen cut, a silent opponent's target or a distant gust. Until perceptible evidence differs, require identical actor inputs, memory and actions. Check action masks, reward feedback, entity IDs and ordering, and normalisation statistics for hidden information. As a positive control, expose the cut or make a call audible. Verify that the correct player receives the changed cue after the expected delay and that a scripted probe responds.

## One world clock, many player clocks

**Proposed disc integration.** MuJoCo should own the live disc state. At each physics step, read the disc pose, velocity and spin. Translate them into the aerodynamic model's coordinate system and units. Return forces and moments to MuJoCo, which advances the disc with the other bodies and resolves contact. Verify body axes, spin signs and torque conventions against standalone trajectories. Never write a second solver's predicted position back into the live scene. If FrisPy's equations cannot be separated cleanly, retain it as an offline comparison and evaluate another published force model. Its defaults still need testing against measured throws.

Advance the world at a fixed step selected by convergence tests. Sample each private stream before applying any player's new commands. Give players individual decision cadences and commitment times. Between decisions the previous motor intent continues. Queue commands until their execution time, then apply all due commands together.

## What remains ours

Keep custom code focused on Ultimate commands, marking and throwing decisions, [WFDF rule enforcement](https://rules.wfdf.sport/wp-content/uploads/2025/03/WFDF-Rules-of-Ultimate-2025-2028-Pocket-Format.pdf), dangerous play, picks and comparisons with recorded passages. Use published implementations for athlete dynamics, fatigue, perception, training and rendering. Block any conclusion that depends on an unverified capability.

[Google Research Football](https://github.com/google-research/football) is useful for match experiments, but its [global observations](https://github.com/google-research/football/blob/master/gfootball/doc/observation.md) would undermine deception research. Borrow [RoboCup's sensory separation](https://rcsoccersim.readthedocs.io/en/latest/soccerserver.html) conceptually. Its server is LGPL 3.0. Keep [Unity ML-Agents](https://github.com/Unity-Technologies/ml-agents/blob/develop/LICENSE.md) as the alternative if existing Unity work measurably reduces integration effort. The toolkit is Apache 2.0 and the [editor has separate terms](https://unity.com/legal/editor-terms-of-service/software).

## What would change the choice

Before committing to scale, benchmark six and fourteen athletes with rendering disabled. Record simulated seconds per wall second, memory and cost per million joint decisions. Halve the physics step and check for missed catches, unstable contact and reversed tactical outcomes. Verify that swapping player update order or changing invisible intentions leaves decisions unchanged. Pin dependency versions and check their licences and interoperability together.

If the CPU misses the training budget, profile the Python adapter and physics separately. Consider [MJX](https://mujoco.readthedocs.io/en/stable/mjx.html) for large batches only after confirming equivalent contact outcomes. [JAX](https://docs.jax.dev/en/latest/installation.html) supports native Windows CPU and lists experimental NVIDIA support under WSL2. Benchmark Linux for GPU training. A faster backend earns adoption only if it preserves the physical and informational constraints that make tactics transferable.
