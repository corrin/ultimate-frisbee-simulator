# Simulator checkout

[Play.html](Play.html) runs offline by itself. For development, use Git, Node 24, Python 3.12 through [uv](https://docs.astral.sh/uv/) and Chrome. These commands run in PowerShell.

## First checkout

The current simulator uses two local disc branches for the running gather
and a combined Windows checkout. [The gather trial](reports/gather.md)
explains the changes. A GitHub-only checkout lacks these commits. The
standalone Play.html needs no Git branches or submodules.

On the development machine the submodules already exist. To restore a
fresh copy, clone the simulator revision without recursive checkout.
Put the verified `disc-simulator.bundle` in its `artifacts` directory.
These commands assume a new working tree. Leave existing local changes
in place and use a separate worktree for comparisons.

```powershell
$bundle = (Resolve-Path artifacts/disc-simulator.bundle).Path
git submodule init upstream/disc
git clone --no-checkout --branch fix/contact-and-cut https://github.com/corrin/disc.git upstream/disc
git submodule absorbgitdirs upstream/disc
git -C upstream/disc bundle verify $bundle
git -C upstream/disc fetch $bundle refs/heads/fix/simulator-windows:refs/heads/fix/simulator-windows refs/heads/fix/simulator-gather:refs/heads/fix/simulator-gather refs/heads/fix/gather-distance:refs/heads/fix/gather-distance
git submodule update --init
git submodule status
```

For an existing clone with the commits available, check for local work with
`git status` in the simulator and each engine first. On a clean checkout use
`git submodule update --init`. [The submodule list](.gitmodules) names each
fork and integration branch. Git records the tested commits alongside the
simulator. The update procedure below compares upstream changes separately.

Two read-only data sources supply the tracking examples and an independent lab throw. The sparse checkouts omit the rest of each collection. Run each clone only when its directory is absent.

```powershell
git clone --filter=blob:none --no-checkout https://github.com/shunsuke-iwashita/VTCS.git upstream/VTCS
git -C upstream/VTCS sparse-checkout set --no-cone '/README*' '/LICENSE*' '/data/input/UltimateTrack/'
git -C upstream/VTCS checkout --detach 0ce5552a757ec12eab2a7dfdc58b2a47d5a6e121

git clone --filter=blob:none --no-checkout https://github.com/woroko/UTAFrisbee.git upstream/UTAFrisbee
git -C upstream/UTAFrisbee sparse-checkout set --no-cone '/README*' '/LICENSE*' '/Assets/FrisbeeAssets/HyvaHeitto.csv'
git -C upstream/UTAFrisbee checkout --detach 3b5ea0a9b27f43a9d49da8951b2140e2470e9a4f
```

## Install and test

```powershell
uv venv --python 3.12 .venv
uv pip install --python .venv/Scripts/python.exe -r requirements.txt -r video-requirements.txt
uv pip check --python .venv/Scripts/python.exe
npm ci
.venv/Scripts/python.exe replay.py --fetch
.venv/Scripts/python.exe -m pytest -q -ra
npm test
npm run build
```

The replay verifies the downloaded [UFA feed](README.md#browser-replay) and generates `Ultimate.html`. Keep a verified `data/events.json` for offline reruns with `replay.py`. Video rendering also needs FFmpeg and desktop OpenGL. Some controller checks require the separate [MoCapAct](M01.md) and [Meta Motivo](README.md#historical-controller-benchmarks) installations. Use `.venvs/motivo/Scripts/python.exe -m unittest test_motivo_cut` for the latter.

## O9 camera comparison

Run the [two-camera reconstruction](reports/reception.md#reproduce-the-comparison) before refreshing wrist positions. With the saved camera and pose tables, `python wrist_window.py` and `python -m pytest -q test_wrist_window.py` need no recordings. Rebuild with `npm.cmd run build`. To compare the original images with the simulated play run `python field_view.py --local` and open `artifacts/Review.html#angles`. The standard build contains no original footage. Keep the fork’s own test dependencies in its [separate worktree](reports/gather.md).

## Where files belong

| Location | Contents |
|---|---|
| `.venv/`, `.venvs/<experiment>/` | Disposable environments. Some historical controllers need incompatible versions of MuJoCo, Torch and Python. |
| `upstream/` | Git checkouts of the engines, research code and reference repositories. Edit a library on a branch of its own fork. |
| `data/reference/`, `data/weights/` | Local recordings and downloaded model inputs. Keep original licences and verify the digests in the corresponding reports. |
| `artifacts/` | Local experiment inputs and generated working files, including the [MimicKit trial](reports/m03/amp.md). |
| `examples/`, `reports/` | Versioned Ultimate inputs, regressions, measurements and explanations. |
| A sibling directory | Additional simulator and engine worktrees, private research and logs. |

Before replacing an existing environment, check `git worktree list`, `git -C upstream/disc worktree list` and its contents. Move any worktrees with `git worktree move` from their owning repository. Preserve other inputs and edits separately. Once the environment contains only disposable files, recreate it at its final path and rerun the installation and tests above. Never put model weights, Git checkouts or test results inside an interpreter directory.

## Checking for engine updates

The fork is `origin`. For a fresh clone add the authors as `upstream` once. Existing checkouts can inspect their remotes with `git -C upstream/disc remote -v`, for example.

```powershell
git -C upstream/disc remote add upstream https://github.com/gsiener/disc.git
git -C upstream/ultimate-sim remote add upstream https://github.com/jay-web-apps/ultimate-sim.git
git -C upstream/FrisPy remote add upstream https://github.com/tmcclintock/FrisPy.git
git -C upstream/tdisc remote add upstream https://github.com/TDisc/FrisPy.git
```

Check the engine histories before each comparison. The right-hand count shows commits on the authors' branch that the tested version lacks.

```powershell
git submodule foreach 'git fetch origin && git fetch upstream'
git -C upstream/disc rev-list --left-right --count HEAD...upstream/main
git -C upstream/ultimate-sim rev-list --left-right --count HEAD...upstream/main
git -C upstream/FrisPy rev-list --left-right --count HEAD...upstream/main
git -C upstream/tdisc rev-list --left-right --count HEAD...upstream/develop
```

Keep a clean control. Test incoming work in a [separate checkout](https://git-scm.com/docs/git-worktree) with the required fork patches. Use a branch in the engine repository for any candidate changes. Commit the candidate submodule reference on a simulator comparison branch and repeat the [recorded-play checks](play/README.md). A build checks the motion engine against the simulator commit. A checkout change alone cannot certify old results for a new engine.

[Original FrisPy](https://github.com/corrin/FrisPy/tree/main) and [TDisc](https://github.com/corrin/FrisPy/tree/develop) share a fork network and the package name `frispy`. The two checkouts use different branches and run in separate Python processes. Keep both for the [flight comparisons](reports/flight.md).

## Optional MyoSuite controllers

Use the [MyoSuite](https://github.com/corrin/myosuite) and [myo_sim](https://github.com/corrin/myo_sim) forks as editable source checkouts outside all environments. These two optional repositories have independent release histories. The commits below reproduce the [directional cut comparison](reports/m03/directional.md). Check `git fetch upstream` in each checkout for new releases and test them on separate branches.

```powershell
git clone --filter=blob:none https://github.com/corrin/myosuite.git upstream/myosuite
git -C upstream/myosuite remote add upstream https://github.com/MyoHub/myosuite.git
git -C upstream/myosuite switch --detach bb27f80848d117f7b0f94e7b4adfc93fa721a02f
git clone --filter=blob:none https://github.com/corrin/myo_sim.git upstream/myo_sim
git -C upstream/myo_sim remote add upstream https://github.com/MyoHub/myo_sim.git
git -C upstream/myo_sim switch --detach 47a8413aa583fa4e2b2555b99acfa0e6d110f4c2
$env:HF_HOME = Join-Path $PWD 'data/weights/huggingface'
```

The muscle tracking and directional policy packages resolve different MuJoCo and PyTorch versions. Install only the environment needed for a given experiment.

```powershell
uv venv --python 3.12 .venvs/myo
uv pip install --python .venvs/myo/Scripts/python.exe --torch-backend cpu -e upstream/myo_sim -e "upstream/myosuite[onnx,musclemimic]" pytest torch onnx onnxscript
uv pip check --python .venvs/myo/Scripts/python.exe

uv venv --python 3.12 .venvs/directional
uv pip install --python .venvs/directional/Scripts/python.exe --torch-backend cpu -e upstream/myo_sim -e "upstream/myosuite[onnx,mjlab]" -e upstream/myosuite/training/supermimic -e upstream/myosuite/training/chasetag_teacher pytest onnxscript huggingface_hub
uv pip check --python .venvs/directional/Scripts/python.exe
```

The environment variable applies to the current PowerShell session. Keep downloaded models in the ignored weights directory. Each evaluation must check the model and record its revision before running a play.
