# Google Research Football on the Ultimate running tests

**Keep the passing lane unchanged.** The directly controlled runner stays in the lane and covers 40 m in a plausible time. Early acceleration and repeated sprints fail the [existing checks](engine.md). A tactic that tries to tire out a defender remains unverified.

![Early acceleration, six shuttle times and the game tiredness reading](grf.svg)

## What the runner did

* [Standing sprint](grf-splits.csv). The 10 m and 20 m times of 1.81 and 3.09 s beat the lower edge of the combined soccer sample's middle 80%. The 40 m time was 5.64 s against a median of 5.91 s. All three 10 m segments after the first fell inside their reference intervals. Lateral drift stayed below 5 cm.
* [Stopping at 20 m](grf-gates.csv). Releasing direction and sprint at the line produced a 2.46 m overshoot in 0.44 s from a final metre averaging 7.69 m/s. Ordinary running gave 1.22 m in 0.33 s from 5.00 m/s. Neither native command reached the study's 6.31 ± 0.48 m/s approach band. The matched stop remains untested. There was no artificial speed cap.
* [Repeated efforts](grf-shuttles.csv). All six runs were faster than the [recorded group mean minus one SD](https://pmc.ncbi.nlm.nih.gov/articles/PMC7706679/). The first and last group times were 7.31 and 8.11 s. Football took 6.84 and 6.77 s. The last turn overshot by 2.09 m versus 2.47 m on the first. A shorter path can affect the time, so the result does not establish that fatigue makes the runner faster.
* Tiredness after the sixth rest reached 0.202 on the game's scale. After every repetition, a one-second rest and a 20-second rest gave the same reading. The short-rest run took 6.81 s on the sixth effort. No human times were assumed for this sensitivity check.

## What the controls test

Use [Google Research Football 2.10.2](https://github.com/google-research/football/tree/v2.10.2) with its default player attributes. Run a deterministic off-ball central midfielder. Keep a stationary teammate by the ball, disable ball attraction and restrict control to the runner. Use native directional and sprint actions. No autonomous decisions or opponent pressure. The harness checks player identity, in-play status and possession every step. The engine receives no recording or future route.

The [game physics clock](https://github.com/google-research/football/blob/v2.10.2/third_party/gfootball_engine/src/game_env.cpp#L304) advances one 10 ms step per sample. Use the [native field scales](https://github.com/google-research/football/blob/v2.10.2/third_party/gfootball_engine/src/defines.hpp#L55-L56). Start each series after half a second at rest. Reverse at the first 20 m crossing, release controls on returning past the start and count braking within the rest interval. Each rep starts at the runner's current position. Never reset within a series. For the stop test confirm zero displacement for half a second and report the first stationary sample. Two executions produced byte-identical gate CSVs.

The engine [accumulates fatigue with distance](https://github.com/google-research/football/blob/v2.10.2/third_party/gfootball_engine/src/onthepitch/player/player.cpp#L329), adjusts [player statistics](https://github.com/google-research/football/blob/v2.10.2/third_party/gfootball_engine/src/onthepitch/player/player.cpp#L452-L457) and uses [acceleration attributes in motion](https://github.com/google-research/football/blob/v2.10.2/third_party/gfootball_engine/src/onthepitch/player/humanoid/humanoidbase.cpp#L1678). The built-in [Eliza controller](https://github.com/google-research/football/blob/v2.10.2/third_party/gfootball_engine/src/onthepitch/player/controller/elizacontroller.cpp#L573-L584) can also reduce its desired pace based on recent movement. We tested only direct orders. That controller's choice of pace cannot establish a physical sprint limit.

## Reproduce on Windows

Use the archived soccer splits and the [analysis environment](engine.md) for charting. The game runs in an isolated Python 3.10 environment with its Windows wheel.

```powershell
uv venv --python 3.10 .venvs/grf
uv pip install --python .venvs/grf/Scripts/python.exe -r requirements-grf.txt
.venvs/grf/Scripts/python.exe football_gates.py
.venvs/load/Scripts/python.exe football_report.py
```
