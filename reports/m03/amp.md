# U9 falls before the second aim

**Failed development check.** In Newton the published MimicKit location controller loses the runner at 1.167 s. The second command is due at 1.200 s. On an equal-distance straight control the same controller falls at 2.200 s. These runs disqualify this integration for testing the turn, including dependent estimates of recovery and legal space.

| Check | [Two aims](amp-location.json) | [Straight control](amp-straight.json) |
|---|---:|---:|
| First aim in metres | 55.00, 30.00 | 57.42, 24.08 |
| Control ticks to failure, 30 Hz | 35 | 66 |
| Ground force on | Left shin | Pelvis and right thigh |
| Pelvis height at failure | 0.308 m | 0.076 m |

At frame 129 the simulated runner is at (54.46, 25.43) versus the recorded (55.24, 29.13) m. The 3.78 m difference is the largest of the 12 simultaneous samples, every third control tick, starting at frame 118. The first speed window ends after the fall. There is no approach speed, exit speed, signed turn, peak timing or full-path score. The control keeps the initial heading for the same 5.06 m aim distance. It has no recorded counterpart.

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
uv venv .venv/mimickit --python 3.12
$python = (Resolve-Path .venv/mimickit/Scripts/python.exe).Path
$kit = (Resolve-Path upstream/MimicKit).Path
uv pip install --python $python -r "$kit/requirements.txt" 'newton[sim]==1.6.1' scipy picklescan
$list = "$kit/data/datasets/dataset_humanoid_locomotion.yaml"
$files = @('models/amp_location_humanoid_model.pt','logs/amp_location_humanoid_log.txt') + @(
  Get-Content $list | Select-String 'file: "data/([^"]+)"' | ForEach-Object { $_.Matches[0].Groups[1].Value }
)
uvx --from huggingface-hub hf download blanchon/MimicKit_Data @files --repo-type dataset --revision 3ab706e7fd951478745ea78e71435d5721de12c3 --local-dir upstream/MimicKit_Data
$data = (Resolve-Path upstream/MimicKit_Data).Path
.venv/mimickit/Scripts/picklescan.exe -p $data --strict --exclude-dir '\.cache'
$probe = ".venv/mimickit/probe"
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
& $python square_amp.py --straight
.venv/Scripts/python.exe -m pytest -q test_square_amp.py
```
