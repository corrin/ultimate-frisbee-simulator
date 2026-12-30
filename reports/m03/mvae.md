# U9 reaches the vicinity of the target late

**Kinematic comparison, failed.** Electronic Arts' position controller reaches the end of the trial 0.81 m from the aim and 1.17 m from U9. At frame 153, two seconds earlier, the error is 6.67 m. The controller cannot reproduce the play.

![U9 path, command change and error by time](mvae-square.svg)

| Trial | Approach / exit (m/s) | Signed turn | Peak x frame | Median / p95 error (m) |
|---|---:|---:|---:|---:|
| Recording | 2.48 / 2.67 | +105.13° | 131 | — |
| [Seed 0](mvae.json) | 3.35 / 2.95 | −72.34° | 148 | 2.29 / 6.55 |
| [Mirrored control](mvae-mirror.json) | 2.34 / 2.53 | −64.83° | 122 | 2.03 / 4.92 |

The second command reaches the motor at tick 36. At that instant the primary run is 2.24 m away from the recorded player. Both speeds in the mirrored control happen to pass the speed thresholds. Its geometry and timing fail and its turn is reflected about the incoming heading. Keep it out of the comparison for the recorded side.

## Why test this controller

The [Motion VAE paper](https://arxiv.org/abs/2103.14274) includes turns, running and stopping in the motion data, evaluates a position task and discusses sensitivity to the distribution of turns. The [published TargetEnv](https://github.com/electronicarts/character-motion-vaes/blob/3417d5b7a897d0cb222218d3bb320e76e8119274/environments/mocap_envs.py) accepts current target coordinates directly. Test whether those two inputs suffice for the recorded redirection. Reject for any [frozen trajectory miss](../../M03.md#frozen-development-check). Even a good match cannot prove a legal plant. The model generates poses and PyBullet displays them. It supplies no measured ground forces.

Use the [upstream actor](https://github.com/electronicarts/character-motion-vaes/blob/3417d5b7a897d0cb222218d3bb320e76e8119274/vae_motion/play_controller.py), one motion step per 30 Hz tick. Start with the native, seeded target task. Before scoring, take the first tick whose preceding one-tick root displacement gives speed within 0.10 m/s of the requested magnitude and whose lower toe lies between −1 and +3 cm. These limits use the overlap screen and the package's low-foot threshold. The latter is a height proxy. Require space for all 165 control steps in the episode.

Seed 0 enters at tick 143. Its lower toe is 2.95 cm above the ground. The vector is (2.972, −0.908) m/s in field coordinates. The [field transform](../../square_frame.py) maps the camera-side axis into the package's z-up rendering frame. Keep all controller history and reissue only the active target via the location API because the default environment chooses a random successor within two feet. The actor sees its motion condition and relative aim. No future target, reward or recorded path enters the actor.

Only 6 of 166 primary states have a toe within 3 cm of the ground. The package's height-weighted slide measure peaks at 4.89 mm per step. The environment records toe offsets without the renderer's rotation, so this value cannot verify a planted world-space foot.

## Sensitivity and reproduction

The [32 seeds](mvae-entries.csv) use the same first-eligible rule. Seed 31 has no eligible start. Of the 31 complete paths, 13 meet the turning-angle tolerance, 18 meet the timing tolerance and none meet either position tolerance. The smallest median error is 1.24 m and the smallest p95 is 2.34 m. The [simultaneous positions](mvae-starts.csv) keep every run. Seeds test dependence on the simulated approach. They are not independent recorded athletes.

Use Python 3.11.9, the repository's pinned requirements and the separate M01 grading environment. The two JSON traces record package versions and SHA-256 digests for both weights and the opening pose. On Windows PyBullet needs the Visual C++ build tools. The upstream suite passed all 105 tests. Those cover the supplied implementation and do not validate U9.

```powershell
git clone https://github.com/electronicarts/character-motion-vaes.git upstream/character-motion-vaes
git -C upstream/character-motion-vaes checkout --detach 3417d5b7a897d0cb222218d3bb320e76e8119274
uv venv .venvs/mvae --python 3.11
$python = (Resolve-Path .venvs/mvae/Scripts/python.exe).Path
uv pip install --python $python -r upstream/character-motion-vaes/requirements.txt scipy pytest
Push-Location upstream/character-motion-vaes
& $python -m pytest -q tests
Pop-Location
& $python square_mvae.py
.venvs/cut/Scripts/python.exe square_lane.py
.venv/Scripts/python.exe -m pytest -q test_cut_frames.py
```
