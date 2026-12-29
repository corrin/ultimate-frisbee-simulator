# M04 to M06 | Ground contact during a cut

Use the M01 environment with both MoCapAct bundles, MuJoCo 2.2.2 and dm_control 1.0.7. Run `.venvs/cut/Scripts/python.exe ground_cut.py` and `.venvs/cut/Scripts/python.exe d5_phase.py`. Seed 0 and 30 ms control. The [square](../examples/square.json), [D5](../examples/cut.json) and [late D5](../examples/d5-turn.json) orders are external. Each trial imports one CMU 2020 state via DeepMind's reference pose tools and rotates the whole state to the initial direction. Only the scorer sees the full track.

## M04 | Shared ground forces

[Force and cue results](traction.csv). A Composer hook takes a copy before each physics step. MuJoCo steps the copy with the same controls and supplies contact forces through mj_contactForce. Check foot and toe contacts against the [configured friction cone](https://mujoco.readthedocs.io/en/stable/computation/index.html#friction-cones). For the elliptic cone used here, the norm of friction components divided by their coefficients must not exceed normal force. Reject excess above 0.000001 N. Contact counts include solver contacts with zero load. Only positive load counts as support.

With CMU_143_42 frame 68, neither policy violates the bound. The field coordinates in the traces include the sign change between UFATrack y and MuJoCo y. Rotating the U9 drill by 90 degrees changes the path by less than 1e-12 m after aligning the axes. General falls at 1.08 s and locomotion at 1.14 s. Friction consistency does not establish a successful cut.

## M05 | Change the cue at the plant

Move the second U9 aim one control step either side of +1.20 s. Pre-cue position, velocity and foot force logs match through termination. Both models fall before the earliest cue. Empty support fields denote an unreached command. All estimates of U9's support at the cue from the [mirrored trial](https://github.com/corrin/ultimate-frisbee-simulator/blob/cf40fe705b20c00179039f17aede1807879af1dc/reports/ground.md) are invalid.

The [late D5 sweep](d5-cues.csv) uses the first late phase from M06, CMU_075_01/77. Keep both targets and change only the second cue by ±30 ms. Compare every pre-cue substep against the corresponding unshifted run and sum the shared normal impulse. Each comparison matches until the first command difference. The contact set at the cue depends on control and step size. At +0.63 s locomotion loads only right toes with 5 ms physics and both sets of toes at 2.5 ms.

| D5 bundle and physics step | +0.57 s cue | +0.60 s cue | +0.63 s cue |
|---|---:|---:|---:|
| Locomotion, 5 ms | 0.785 | 0.730 | 0.690 |
| Locomotion, 2.5 ms | 0.7375 | 0.710 | 0.680 |
| General, 5 ms | 1.315 | 1.325 | 1.250 |
| General, 2.5 ms | — | — | — |

Entries are elapsed seconds to the first negative-to-positive change in the projected velocity test below. Every run falls. A later cue can coincide with an earlier sign change. These are observations in failed simulations, unsuitable for estimating human reaction, feasible reversal time or tactics.

## M06 | Reversal stress

[All 24 trials](d5-phase.csv) include both policies and both 5 and 2.5 ms steps. The full passage uses the first three supported speed matches from CMU_047_01 (34, 37, 38) in WALK_TINY. No run reaches the last cue. Separately start at frame 162, retaining the active aim and the 16.8 s reversal. The position is (44.24, 30.76) m and trailing half-second velocity is (−1.3, 1.5) m/s. Use the three supported RUN_JUMP_TINY samples found within 0.10 m/s and 10 mm ground overlap, CMU_075_01/77, 03/30 and 11/43. These span different clips.

Reject a fall, absent reversal, excess friction impulse above 0.000001 Ns or disagreement above 0.000001 m/s between the next observed planar velocity and the separate MuJoCo step. Peak discrepancies were below 3e-16 Ns and 4e-12 m/s. These checks test execution consistency only.

D5's recorded displacement projected along (3, −5) changes from negative to positive between samples ending at 16.7 and 16.8 s. In the first late phase, locomotion changes sign at 16.93 and 16.91 s at the two step sizes. Five of twelve late trials register a sign change. Every trial falls. No feasible reversal time is established. The [worst trace](d5-worst.json) misses by 5.862 m before termination. Errors compare available 10 Hz samples and omit time after falls. No controller promotion.
