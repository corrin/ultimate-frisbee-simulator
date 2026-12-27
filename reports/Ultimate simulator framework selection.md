# Ultimate simulator framework selection

**Each AI must play from its own perspective.** A player can act on what they see, hear, feel in their own body and remember. Choose Python, CPU MuJoCo and PettingZoo Parallel for headless simulation. PettingZoo carries separate observations and actions for each player. **Our application must enforce the information boundary.** Make that the first acceptance test for every training framework.

## What to adopt

| Component | Decision | What the project gets |
|---|---|---|
| [MuJoCo](https://github.com/google-deepmind/mujoco) | Import now · Apache 2.0 | Rigid-body dynamics, articulated bodies, contact and Windows x64 binaries. Begin with measured limits on motion. Add joints where reach or foot placement changes the outcome. |
| [PettingZoo](https://github.com/Farama-Foundation/PettingZoo) | Import now · MIT | Its Parallel API accepts one set of simultaneous actions and returns observations and outcomes for each player. Keep this interface thin enough to replace for high-throughput training. |
| [FrisPy](https://github.com/tmcclintock/FrisPy) | Import for offline comparisons · MIT | A [175 g Ultra-Star definition](https://github.com/tmcclintock/FrisPy/blob/master/frispy/disc.py) and [parameterised aerodynamic model](https://github.com/tmcclintock/FrisPy/blob/master/frispy/model.py). Test whether the force and moment calculations can be reused independently of its trajectory solver. |
| [BenchMARL](https://github.com/facebookresearch/BenchMARL) | Add after environment tests · MIT | PettingZoo support, experiment tooling and [MAPPO](https://arxiv.org/abs/2103.01955) as a cooperative baseline within each team. Budget for team grouping, custom environment registration and opponent selection. |
| [DeepMind soccer](https://github.com/google-deepmind/dm_control/blob/main/dm_control/locomotion/soccer/__init__.py) and [OpenSim](https://github.com/opensim-org/opensim-core) | Reference tools · Apache 2.0 for both codebases | Inspect configurable teams, contact and humanoids in soccer. Use OpenSim to examine disputed movements. Check contributed model terms separately. |

## Fourteen private perspectives

Give each player a private sensor stream, a local clock and **one of 14 independent recurrent memory states**. Players may share trained weights. Prohibit cross-player attention, shared live memory and silent team messages. Keep ground truth in the simulator, spectator replay and an isolated training critic. No critic features or state may feed back into the actors during play.

**Sight.** Head direction, gaze, distance and occlusion determine what appears. Deliver delayed, imperfect relative bearings, ranges, motion and visible body cues. A defender turning away loses sight of a cut. Their last estimate ages and its uncertainty grows until they look back or hear a cue.

**Hearing and body sense.** Deliver audible calls and movement sounds from teammates and opponents alike, with uncertain direction, delay, masking and limited intelligibility. Only the player's own stance, balance, effort and movement are directly sensed. Estimate wind through local sensations and visible cues. Hidden intentions, exact opponent fatigue and a perfect wind map remain private to the world.

**Leakage tests.** Replay paired worlds with identical sensory histories and random seeds. Change an unseen cut, a silent opponent's target or a distant gust. Until perceptible evidence differs, require identical actor inputs, memory and actions. Check action masks, reward feedback, entity IDs and ordering, and normalisation statistics for hidden information. As a positive control, expose the cut or make a call audible. Verify that the correct player receives the changed cue after the expected delay and that a scripted probe responds.

## One world clock, many player clocks

**MuJoCo owns the live disc state.** At each physics step, read the disc pose, velocity and spin. Translate them into the aerodynamic model's coordinate system and units. Return forces and moments to MuJoCo, which advances the disc with the other bodies and resolves contact. Verify body axes, spin signs and torque conventions against standalone trajectories. Never write a second solver's predicted position back into the live scene. If FrisPy's equations cannot be separated cleanly, retain it as an offline comparison and implement only the load calculation. Its defaults still need testing against measured throws.

Advance the world at a fixed step selected by convergence tests. Sample each private stream before applying any player's new commands. Give players individual decision cadences and commitment times. Between decisions the previous motor intent continues. Queue commands until their execution time, then apply all due commands together.

## What remains ours

The core custom work is the connection between intent and human capability. It includes braking and turning under traction limits, fatigue, throw execution error, catching and landing, perception and communication. The project also owns [WFDF rule enforcement](https://rules.wfdf.sport/wp-content/uploads/2025/03/WFDF-Rules-of-Ultimate-2025-2028-Pocket-Format.pdf), particularly dangerous play and picks, plus calibration, opponent populations and replay logging. Keep these behind small interfaces with explicit units and timestamps. Let policies choose movement and release intent without naming formations.

[Google Research Football](https://github.com/google-research/football) is useful for match experiments, but its [global observations](https://github.com/google-research/football/blob/master/gfootball/doc/observation.md) would undermine deception research. Borrow [RoboCup's sensory separation](https://rcsoccersim.readthedocs.io/en/latest/soccerserver.html) conceptually. Its server is LGPL 3.0. Keep [Unity ML-Agents](https://github.com/Unity-Technologies/ml-agents/blob/develop/LICENSE.md) as the alternative if existing Unity work measurably reduces integration effort. The toolkit is Apache 2.0 and the [editor has separate terms](https://unity.com/legal/editor-terms-of-service/software).

## What would change the choice

Before committing to scale, benchmark six and fourteen athletes with rendering disabled. Record simulated seconds per wall second, memory and cost per million joint decisions. Halve the physics step and check for missed catches, unstable contact and reversed tactical outcomes. Verify that swapping player update order or changing invisible intentions leaves decisions unchanged. Pin dependency versions and check their licences and interoperability together.

If the CPU misses the training budget, profile the Python adapter and physics separately. Consider [MJX](https://mujoco.readthedocs.io/en/stable/mjx.html) for large batches only after confirming equivalent contact outcomes. [JAX](https://docs.jax.dev/en/latest/installation.html) supports native Windows CPU and lists experimental NVIDIA support under WSL2. Benchmark Linux for GPU training. A faster backend earns adoption only if it preserves the physical and informational constraints that make tactics transferable.
