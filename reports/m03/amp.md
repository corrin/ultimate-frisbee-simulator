# U9 changes aim but loses support

**Failed development check.** At the second command the simulated runner is 3.49 m from U9. Newton reports a fall at 1.967 s. On an equal-distance straight control the same controller falls at 2.200 s. Keep this integration out of recovery and legal space estimates.

| Check | [Two aims](amp-location.json) | [Mirrored control](amp-mirror.json) | [Straight control](amp-straight.json) |
|---|---:|---:|---:|
| First field aim in metres | 55.00, 30.00 | 55.00, 30.00 | 57.42, 24.08 |
| Control ticks to failure, 30 Hz | 59 | 35 | 66 |
| Ground force on | Left forearm and right shin | Left shin | Pelvis and right thigh |
| Pelvis height at failure | 0.301 m | 0.308 m | 0.076 m |

In UFATrack axes, x increases to the right and y toward the camera. [Register U9](../../square_frame.py) by turning the field so its upward vector (0, 0, −1) maps to the engine's (0, 0, +1) and the incoming vector aligns with native travel. Registration based solely on horizontal heading reverses the turn. The mirrored control retains that error for regression and fails before the command at 1.200 s. It cannot grade the recorded turn.

At frame 129 the registered path has its worst simultaneous miss of 3.51 m. At frame 130 the runner is at (55.14, 25.76) m versus (55.29, 29.24) m. The approach speed is 2.11 m/s versus 2.48 m/s recorded. Score 20 pre-contact samples at every third control step from frame 118. The exit window is incomplete. Withhold the signed turn, peak timing and full-path score. The straight control keeps the initial heading for the same 5.06 m aim distance and has no recorded counterpart.

## What was tested

[AMP](https://xbpeng.github.io/projects/AMP/) uses a motion prior and separate task rewards. [MimicKit](https://arxiv.org/abs/2510.13794) publishes a [location task](https://github.com/xbpeng/MimicKit/blob/f4f3203cea51336572c70b9b126fcf899878858a/data/envs/amp_location_humanoid_env.yaml) with random motion starts, local target displacement, a 1 m/s objective and 5–10 s target intervals. It can represent both [U9 commands](../../examples/square.json). That leaves the moving entry and fast redirection unverified. Apply the [frozen screens](../../M03.md#frozen-development-check) before using any result. The scorer alone reads the field recording.

Use the first native seed-0 reset among up to 5,000 whose planar speed is within 0.10 m/s of the locked start. Require at least one foot touching, no other ground contact and at most 10 mm overlap. Recheck the velocity of the pelvis frame origin via Newton's conversion to MuJoCo. It too must match within 0.10 m/s after aligning the field to the native velocity. The solver can report separated pairs inside its collision margin. Count only signed distances at or below zero. The conversion and forward contact check use a separate MuJoCo data object. No world velocity, joint or height adjustment enters the runner.

Of 118 speed matches through reset 2,580, 38 touch the ground and 10 meet the support and overlap tests. Only the last also meets the origin velocity check. The complete right-foot start comes from `humanoid_sie_run_forward07.pkl`, 2.575567 s, with 5.29 mm deepest overlap. In field axes Newton reports (2.903, −0.887) m/s and the converted origin moves at (2.881, −0.924) m/s. Their errors are 0.024 and 0.044 m/s. Keep the [disputed benchmark vector](../../M03.md#does-the-initial-velocity-explain-the-missed-turn) for comparability.

The [driver](../../square_amp.py) passes the current aim to the task observation, with no reward, future target, clock or track in the actor input. It uses the published test action and 240 Hz physics. The trace records geometry at control ticks and the engine's sampled ground forces in native axes. The force at the preceding solver step and the signed distance at the end of a tick can disagree. The impact terminates the trace even if the shin has separated. These samples cannot certify continuous contact between ticks. Repeating the cut in a separate process reproduced the JSON byte for byte.

## Transfer limits

MimicKit's [example arguments](https://github.com/xbpeng/MimicKit/blob/f4f3203cea51336572c70b9b126fcf899878858a/args/amp_location_humanoid_args.txt) select Isaac Gym. The [mirrored training log](https://huggingface.co/datasets/blanchon/MimicKit_Data/blob/3ab706e7fd951478745ea78e71435d5721de12c3/logs/amp_location_humanoid_log.txt) reports mean test length 598.06 steps at iteration 17,100. The upstream seed-0 test command below averaged 93.33 steps and 40.06 return over 12 ordinary episodes in Newton. This difference warrants caution about simulator, configuration and weight compatibility. The mirror does not establish which code revision trained the weights. No conclusion about human ability or the original trainer follows.

An excluded smoke test used the archive's older `assets/humanoid.xml` (SHA-256 beginning `e280c2e1`) and reported 67 steps. That file adds a second floor to Newton's plane. Use the tracked MimicKit character instead. The driver checks the model file, dataset list and number of static ground geometries before grading. With the tracked character the first ordinary episode ends at 52 steps.

## Reproduce on Windows

Tested with CPython 3.12.14 on CPU. The traces record package versions and SHA-256 digests for the checkpoint, body, motion list and selected clip. Use [MimicKit](https://github.com/xbpeng/MimicKit) and the [public data mirror](https://huggingface.co/datasets/blanchon/MimicKit_Data/tree/3ab706e7fd951478745ea78e71435d5721de12c3) outside version control. The official data link returned HTTP 401. Motion files contain Python pickles. Only use sources you trust. A static scan cannot guarantee safety.

```powershell
git clone https://github.com/xbpeng/MimicKit.git upstream/MimicKit
git -C upstream/MimicKit checkout --detach f4f3203cea51336572c70b9b126fcf899878858a
uv venv .venvs/mimickit --python 3.12
$python = (Resolve-Path .venvs/mimickit/Scripts/python.exe).Path
$kit = (Resolve-Path upstream/MimicKit).Path
uv pip install --python $python -r "$kit/requirements.txt" 'newton[sim]==1.6.1' scipy picklescan
$list = "$kit/data/datasets/dataset_humanoid_locomotion.yaml"
$files = @('models/amp_location_humanoid_model.pt','logs/amp_location_humanoid_log.txt') + @(
  Get-Content $list | Select-String 'file: "data/([^"]+)"' | ForEach-Object { $_.Matches[0].Groups[1].Value }
)
uvx --from huggingface-hub hf download blanchon/MimicKit_Data @files --repo-type dataset --revision 3ab706e7fd951478745ea78e71435d5721de12c3 --local-dir upstream/MimicKit_Data
$data = (Resolve-Path upstream/MimicKit_Data).Path
.venvs/mimickit/Scripts/picklescan.exe -p $data --strict --exclude-dir '\.cache'
$probe = "artifacts/mimickit"
New-Item -ItemType Directory -Force "$probe/data/assets/humanoid","$probe/data/datasets" | Out-Null
Copy-Item "$kit/data/assets/humanoid/humanoid.xml" "$probe/data/assets/humanoid/"
Copy-Item $list "$probe/data/datasets/"
Copy-Item -Recurse -Force "$data/motions" "$probe/data/"
$env:TORCH_FORCE_WEIGHTS_ONLY_LOAD = '1'
$env:TORCH_COMPILE_DISABLE = '1'
$env:OMP_NUM_THREADS = '1'
$env:MKL_NUM_THREADS = '1'
$env:WANDB_MODE = 'disabled'
$env:PYGLET_HEADLESS = 'true'
Push-Location $probe
& $python "$kit/mimickit/run.py" --mode test --num_envs 1 --devices cpu --visualize false --engine_config "$kit/data/engines/newton_engine.yaml" --env_config "$kit/data/envs/amp_location_humanoid_env.yaml" --agent_config "$kit/data/agents/amp_task_humanoid_agent.yaml" --model_file "$data/models/amp_location_humanoid_model.pt" --test_episodes 12 --rand_seed 0
Pop-Location
& $python square_amp.py
& $python square_amp.py --mirror
& $python square_amp.py --straight
.venv/Scripts/python.exe -m pytest -q test_square_amp.py
```
