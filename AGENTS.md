# Repository-wide rule

Write custom code only for Ultimate Frisbee-specific behaviour. Use existing
software packages for everything else. This rule applies throughout the
repository, including experiments, demos, tests and tools.

- Use maintained packages or published implementations for biomechanics,
  locomotion, fatigue, recovery, physics, motion tracking, data import,
  rendering and training. Use their existing models, configuration, commands
  and tests.
- Keep project code focused on Ultimate decisions, rules, scenarios and
  comparisons against recorded play. Pass those inputs through existing
  package interfaces. Keep external implementations separate and unmodified.
- If a package falls short, look for an existing alternative. Report any
  remaining gap and ask before writing a general-purpose implementation.
  Do not simulate a missing capability with a hardcoded result.

## Simulator correctness

- Each player's decision policy receives exactly their own visual observations,
  audible observations and private memory. This is an allowlist. Memory may
  retain the player's own past decisions and perceptions. No world state,
  telemetry, hidden IDs, shared memory, silent messages, scoring signals,
  future script events or privileged training features may enter it.
- Body feedback stays inside the motor controller. An external replay script
  supplies mock decisions only. It cannot serve as a sensory input or prove
  that an autonomous player could make the same decision.

- Treat physically impossible actions and privileged information reaching a
  player as simulator bugs, including when a dependency causes them. Enforce
  constraints in the world and observation interfaces. Rewards and cooperative
  policies cannot enforce them.
- Separate high-level intent from execution. A player may attempt an impossible
  throw or turn. The simulation must resolve the physical consequences without
  granting the requested outcome. Keep future instructions and scoring data
  outside execution.
- Save the smallest failing play, seed, inputs and versions as a regression case.
  Block the affected milestone and invalidate dependent measurements, training
  runs and tactical rankings. Repair or replace the responsible component, rerun
  the check and repeat affected evaluations before relying on them.
- Unknown physical limits require measurement. Record unresolved cases separately
  and withhold conclusions that depend on them. A mismatch with an inferred
  decision alone does not identify the cause.
- Before choosing a tool, identify the behaviour it must reproduce, the evidence
  that could disqualify it and which Ultimate results depend on it. Apply this
  to the entire project, including training and evaluation.
