# Can sidestepping keep U9 on the square cut?

**No.** The runner stays on its feet, but the primary trial misses the turn by 46.5° and the final position by 11.03 m. Offering diagonal movement halves the rounding limit and increases the number of steps away from the aim. A request aligned with a direction does not guarantee a step in that direction. [Replay the attempts](../../Play.html#cut).

| U9 | Mean direction error in request | Steps away / 165 | In and out (m/s) | Turn | Peak frame | Median and p95 miss (m) |
|---|---:|---:|---:|---:|---:|---:|
| Recording | | | 2.48, 2.67 | 105.1° | 131 | |
| Weighted, 4 directions | 28.1° | 85 | 2.28, 2.59 | 58.6° | 144 | 5.94, 10.86 |
| Ordinary, 4 directions | 18.4° | 37 | 1.41, 1.20 | 58.7° | 143 | 4.34, 6.26 |
| Weighted, 8 directions | 11.3° | 134 | 2.91, 2.26 | 22.7° | 166 | 6.97, 13.76 |
| Ordinary, 8 directions | 10.3° | 28 | 1.41, 1.32 | 70.7° | 142 | 4.00, 5.35 |

On D5 the p95 misses are 10.64, 4.24, 8.10 and 4.15 m respectively. All eight cut attempts and 52 controls reach 165 actions. No loaded non-foot contact with the floor exceeds 0.1 N at the 450 Hz solver steps. The first supported state for U9 is row 23, with a right toe load of 101.9 N and 0.40 mm overlap. D5 starts at row 62 with 0.15 mm overlap at the right toe. The entry velocity errors are 0.038 and 0.069 m/s. Both preserve support on the first solver step. These starts do not establish the athletes’ actual postures.

* Four directions — [cuts](motivo-cuts.csv), [controls](motivo-controls.csv), [positions and requests](motivo-paths.csv).
* Eight directions — [cuts](motivo-diagonal-cuts.csv), [controls](motivo-diagonal-controls.csv), [positions and requests](motivo-diagonal-paths.csv).

## Decision before rollout

Use the [M03](../../M03.md#frozen-development-check) speed, turn, timing, support and path limits with the same two [commands](../../examples/square.json). The first target is already 78° off travel. This tests whether a motor with lateral actions can move toward the second target without losing the first bend. The [D5 cut](../../examples/cut.json) is an additional regression only.

[Meta Motivo](https://arxiv.org/html/2504.11054v1) infers behaviour from rewards without training on these tracks. The [HumEnv tasks](https://github.com/facebookresearch/humenv/blob/0548761a19b783c6a3548a14a8c4ea1ca35e94af/humenv/rewards.py) specify the speed of the chest subtree and direction relative to the chest. This differs from pelvic motion and from reaching a field point. Test the package's four high-stance directions at 2 and 4 m/s and standing. Use the [largest released model](https://huggingface.co/facebook/metamotivo-M-1), its own 500,000 inference transitions and the authors' weighted reward inference. Compare ordinary reward inference with the identical transitions and motor states. Include straight controls from the native default pose.

Use the unmodified disc motor's jog and arrival request to the current aim, as in the steering trial. Match speed to the nearest of the published 0, 2 and 4 m/s requests and direction to the closest published chest-relative heading. Keep the actual and represented requests separately. Only the motor sees body feedback. Command 2 replaces command 1 at exactly 1.20 s. No extra aims, body rotation, state correction or pose fitting. Report this combination separately from policy checkpoints trained to reach a point. It cannot validate a target-reaching interface without the disc motor.

For each cut take the first complete native state in inference-buffer order with pelvic horizontal speed within 0.10 m/s of the fixture speed, a loaded foot or toe, at most 10 mm ground overlap, no other contact with the floor, and the package's high-stance conditions of upright chest ≥ 0.9 and head height ≥ 1.4 m. Use HumEnv’s supported reset with the full next pose, velocity and corresponding action. Map the field to the native velocity using [U9's axes](../../square_frame.py). Log the full initial state index, foot and speed. Compare signed turns and speeds using pelvis displacement. Stop at the first loaded non-foot floor contact. Withhold full-window scores after an incomplete run. Score only after recording every trial. No untested strategy claim follows from the development examples.

## Direction check

The four-direction trial completes every control and both cuts under both inference methods. The primary square cut gets the speeds within 0.20 m/s but turns only 58.6° and peaks at frame 144. On 85 of 165 requests velocity points away from the current aim. In the +90° control at 4 m/s the mean velocity across the requested direction is −3.81 m/s.

Test the same HumEnv interface with its optional angles −135°, −45°, 45° and 135° between the four benchmark headings, still at 2 and 4 m/s. Halve the largest angular rounding error from 45° to 22.5°. Keep every other setting, the weighted primary and the original M03 requirements. Repeat all controls, add the diagonals, and measure the discrepancy between desired and represented direction before the motor acts. Check how often the pelvis moves away from the current target. Do not infer successful steering from the rounding error alone.

## Direction and contact audit

On the first and last 128 inference transitions, use the chest's observed horizontal motion as a requested direction. Compare every cached reward to HumEnv's own calculation and the selected heading to the highest-reward angle at each speed. All 1,024 heading checks agree across both sets and speeds. This checks the sign and reference frame independently of the policy. The reward measures a chest subtree. The movement score uses the pelvis. In each trial MuJoCo takes the same action on a copy of the simulator state, one solver step at a time. Its final positions and velocities must match the unmodified HumEnv step exactly. Repeating both suites gave identical digests for all 60 movement traces and six CSV files.

## Reproduction

Use the [M-1 release](https://huggingface.co/facebook/metamotivo-M-1/tree/6c2166638c1764489e55ca25bf323bf951963a2c), [Meta Motivo](https://github.com/facebookresearch/metamotivo/tree/ff8dcc55cf58f766d365ab0be23a021a7e34d53d) 0.1.2 and [HumEnv](https://github.com/facebookresearch/humenv/tree/0548761a19b783c6a3548a14a8c4ea1ca35e94af) 0.2.0. The M-1 model has a CC BY-NC 4.0 licence. Keep the weights and relabelled buffer outside Git. Use MuJoCo 4.2.0, Torch 2.16.0 CPU, h5py 3.16.0, SciPy 1.18.1, NumPy 2.5.5 and the [disc checkout](../../play/README.md#run-or-rebuild) at 5a18530 with Node 24.19.0.

| Input | SHA-256 |
|---|---|
| model.safetensors | `de218e57f080c0996b6f4e0f036ca02007363591f333e84fb7e6e729a8301124` |
| data/buffer_inference_500000.hdf5 | `23b44eac69b8c7692c3e85f4cbe703fbe28ea0347822fe3f8c46a6c247107879` |

Run the first three lines in the M-1 environment and the fourth in the M01 grading environment. Repeat the last three with `--diagonals` on each. Use a fresh output directory for a different model or buffer. The scoring program opens the complete recording after the trials.

```sh
python -m unittest test_motivo_cut
python cut_prompts.py /path/to/M-1 /path/to/output --workers 4
python motivo_cut.py /path/to/M-1 /path/to/output
python motivo_score.py /path/to/output
```
