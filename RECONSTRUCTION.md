# Reconstruct a play from decisions

**Success means watching the simulation reproduce a recorded play from a short list of plausible decisions.** Compare the two runs at the same times. A convincing animation that misses the real cut, separation or catch fails that comparison.

## First case · Q2 sequence 10, defender 05

[Three candidate decisions](examples/cut.json) cover 56 samples from frames 135–190 of [the recording](data/2_10.csv). The clock is clip time in seconds. Coordinates use the replay's field axes in metres. Initialise once at frame 135. Estimate initial velocity from the displacement since frame 130 divided by 0.5 s.

| Recorded observation | Candidate interpretation |
|---|---|
| At 13.5 s the defender is at (47.61, 32.94). At 15.0 s they reach (46.31, 29.74). | Cut toward (46, 30). |
| The path bends left, passes (44.24, 30.76) at 16.2 s and turns near (44.62, 31.92) at 16.8 s. | Redirect toward (45, 32) at 15.0 s. |
| By 19.0 s the defender reaches (47.98, 27.16). | Cut back toward (48, 27) at 16.8 s. |

These are hand-inferred, rounded aims. The track cannot establish intent, gaze or the instant a decision was made. The player may have committed earlier. The [D5 runner](d5_cut.py) produced the [first benchmark](M01.md). Keep that baseline intact for the [approach and braking comparison](M02.md).

## Where the work happens

1. **Infer decisions offline.** Inspect changes of direction, speed, marking and possession in a development clip. Write one event per apparent change of purpose. Store ambiguities alongside the example. Prefer a sustained instruction such as covering an area over a chain of waypoints. No training corpus is required.
2. **Run without the recording.** The scenario loader supplies initial conditions and releases only due events. At 15.0 s D5 gets a new aim. The controller works out how to brake, turn and accelerate from the state actually reached. The target is neither an arrival deadline nor a position assignment. Continue until superseded or settled. No future events, replay corrections or recorded velocities after initialisation.
3. **Keep one interface.** A future policy can issue the same intents. For area defence the controller chooses how to cover the specified space from local observations. For a throw it selects a feasible release toward an aim. The simulated disc may miss. Physics and contact determine the outcome. No file entry may prescribe who catches it.
4. **Compare outside the engine.** Overlay generated and recorded paths with a shared clock and identity mapping. Keep discrepancies visible through the end. Never realign time, restart at each turn or snap to a catch.

## Score each attempt

- Log clip, frame range, command file, command count per player, source sample count, settings and engine version. Freeze the command budget before scoring. The first case gets three intents and one initial state. No per-frame targets, splines or residual corrections.
- At 10 Hz report median, 95th percentile and worst XY error in metres, with the worst frame. Report errors between turns separately from the rounded target frames. Compare speed, turn timing and stopping distance using the same estimator on both tracks. Show a constant-velocity reference from the same initial state. Beating it is only a sanity check.
- For multiple players add nearest-defender separation, order of arrival and possession changes. Report individual failures alongside team summaries. A matching endpoint with the wrong race winner fails the interaction check. The recorded disc between holders is interpolated. Check holder transitions where identifiable and leave flight shape, spin and exact release time unverified without independent evidence.
- Before grading, set numerical tolerances from tracking uncertainty and the size of the play feature that must be distinguished. Record the thresholds and rationale before running the comparison. If the measurement cannot resolve the feature, mark it unresolved. A working scorer earns a delivery tick even when reconstruction fails. Keep that failure visible in the result.
- Hold clips 16–20 out of engine tuning. Freeze the inference procedure, controller, scoring and command budget before applying them there. Inferring commands from a held-out recording tests reconstruction given those commands. It cannot demonstrate prediction or independent decision-making. Preserve a separate prefix-only test for forecasting.

## When a replay diverges

Find the first divergence. Inspect the inferred decision, controller response, physical limit and recording quality separately. Change one factor and keep the before/after scores. If a match requires extra commands, report the increased budget as a separate experiment. Never count a denser script as improved physics.
