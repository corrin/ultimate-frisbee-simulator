# M04 to M06 | Ground contact during a cut

Use the M01 environment with both MoCapAct bundles, MuJoCo 2.2.2 and dm_control 1.0.7. Run `.venv/cut/Scripts/python.exe ground_cut.py` and `.venv/cut/Scripts/python.exe d5_phase.py`. Seed 0 and 30 ms control. The [square](../examples/square.json), [D5](../examples/cut.json) and [late D5](../examples/d5-turn.json) orders are external. Each trial imports one CMU 2020 state via DeepMind's reference pose tools and rotates the whole state to the initial direction. Only the scorer sees the full track.

## M04 | Shared ground forces

[Force and cue results](traction.csv). A Composer hook takes a copy before each physics step. MuJoCo steps the copy with the same controls and supplies contact forces through mj_contactForce. Check foot and toe contacts against the [configured friction cone](https://mujoco.readthedocs.io/en/stable/computation/index.html#friction-cones). For the elliptic cone used here, the norm of friction components divided by their coefficients must not exceed normal force. Reject excess above 0.000001 N. Contact counts include solver contacts with zero load. Only positive load counts as support.

With CMU_143_42 frame 68, neither policy violates the bound. Rotating the U9 drill by 90 degrees changes the path by at most 0.000000037 m after aligning the axes. General falls at 1.71 s and locomotion at 2.10 s. Friction consistency does not establish a successful cut.

## M05 | Change the cue at the plant

Move the second U9 aim one control step either side of +1.20 s. Pre-cue position, velocity and foot force logs match through the last shared step, including the forces used for summed normal impulse. At +1.17 s general has no loaded foot. At +1.20 and +1.23 it loads the left foot. Locomotion loads the left toes at all three cues. Only the +1.23 locomotion trial produces negative x velocity before falling, first at +1.960 s. It falls at +5.46 s. These times give an observed sign change, without establishing a human limit. Changing the cue would invalidate the locked M03 test.

## M06 | Reversal stress

[All 24 trials](d5-phase.csv) include both policies and both 5 and 2.5 ms steps. The full passage uses the first three supported speed matches from CMU_047_01 (34, 37, 38) in WALK_TINY. No run reaches the last cue. Separately start at frame 162, retaining the active aim and the 16.8 s reversal. The position is (44.24, 30.76) m and trailing half-second velocity is (−1.3, 1.5) m/s. Use the three supported RUN_JUMP_TINY samples found within 0.10 m/s and 10 mm ground overlap, CMU_075_01/77, 03/30 and 11/43. These span different clips.

Reject a fall, absent reversal, excess friction impulse above 0.000001 Ns or disagreement above 0.000001 m/s between the next observed planar velocity and the separate MuJoCo step. Peak discrepancies were below 3e-15 Ns and 3e-12 m/s. These checks test execution consistency only.

D5's recorded displacement projected along (3, −5) changes from negative to positive between samples ending at 16.7 and 16.8 s. The one simulated sign change after the cue is at 16.93 s for locomotion with CMU_075_01 at half step. It falls at elapsed 1.68 s and the regular step does not reproduce the reversal. Every trial falls. No feasible reversal time established. The [worst trace](d5-worst.json) misses by 4.169 m before termination. Errors compare available 10 Hz samples and omit time after falls. No controller promotion.
