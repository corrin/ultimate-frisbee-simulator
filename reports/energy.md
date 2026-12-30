# Can repeated cuts wear down the defender?

**Unresolved.** Keep fatigue-dependent rankings blocked. The [direct-control football benchmark](grf.md) measures movement alongside the game's tiredness reading.

## Whole-game candidate

I inspected [Google Research Football](https://github.com/google-research/football/tree/3d9e754720a95621bba6475c4d3b0d56fe919014). Its [player model](https://github.com/google-research/football/blob/3d9e754720a95621bba6475c4d3b0d56fe919014/third_party/gfootball_engine/src/onthepitch/player/player.cpp#L326-L331) accumulates distance-based fatigue with stamina and match-duration scaling. [Player statistics](https://github.com/google-research/football/blob/3d9e754720a95621bba6475c4d3b0d56fe919014/third_party/gfootball_engine/src/onthepitch/player/player.cpp#L452-L457) also depend on difficulty. The [maximum speed calculation](https://github.com/google-research/football/blob/3d9e754720a95621bba6475c4d3b0d56fe919014/third_party/gfootball_engine/src/onthepitch/player/playerbase.cpp#L128-L136) reads the underlying velocity attribute directly. The [built-in controller](https://github.com/google-research/football/blob/3d9e754720a95621bba6475c4d3b0d56fe919014/third_party/gfootball_engine/src/onthepitch/player/controller/elizacontroller.cpp#L573-L581) can moderate pace using recent movement. Check direct sprint commands separately before crediting short-term fatigue to the motor. This is a source review only.

## MetaboliSim performance screen

I ran [MetaboliSim Origin 0.1.0](https://codeberg.org/3phos/metabolisim) with the supplied AthleteProfile (70 kg, 30% active muscle, VO₂max 50 ml/kg/min, VLamax 0.5 mmol/L/s). The adapter imports the authors' running defaults from the interface, including the quadratic coefficient. No fitting. The [authors' preprint](https://arxiv.org/abs/2606.08366) describes numerical verification and physiological plausibility. There is no demonstrated validation here for repeated sprint speed.

The [published group means and SDs](../examples/shuttle-study.csv) come from [Table 2](https://pmc.ncbi.nlm.nih.gov/articles/PMC7706679/). With 20 seconds rest, mean shuttle times rose from 7.31 ± 0.34 s to 8.11 ± 0.38 s. The baseline ran 6.95 s each time. I passed the baseline's 120 Hz speed requests including braking through the package in one continuous session. This is a replay of simulation output. It supplies no measured physiology, turn cost or player decisions.

* [Energy-limited mode](shuttle-energy.csv) returned every requested speed unchanged. Minimum simulated phosphocreatine fell from 12.86 to 8.76 mmol/kg active muscle between efforts one and six. With one second of rest it fell to 2.99. The latter input already slows because of baseline stamina. The package added no slowdown.
* Maximum effort produced 6.38 m/s during a stationary segment of the first 20-second rest. It generates a continuous sprint profile and cannot follow these stop orders.
* [Constant-load check](sustained-energy.csv) started each request fresh at the package's default 0.1 s clock. At 8.7 m/s the exhaustion mode stopped at 29.8 s on its phosphocreatine criterion. Energy-limited mode accepted 8.7 m/s through 120 s. The two outputs cannot supply a reliable speed limit for this runner. Neither time estimates when a real player first fatigues.
* Fresh first-rep prefixes reproduced the continuous run. Energy-limited outputs agreed in m/s and converted km/h. The authors' system checks passed 10/10.

[Three Component Hydraulic](https://github.com/faweigend/three_comp_hyd/blob/7c11a7ca95b2af6804b969990579653633f8c873/threecomphyd/agents/hyd_agent_basis.py) takes power in watts and requires athlete parameters. [OpenSim Fatigable Runner](https://opensimconfluence.atlassian.net/wiki/spaces/OpenSim/pages/53090456/Fatigable%2BRunner) studies recorded running forms. Neither supplies the required direct shuttle speed interface with calibrated player profiles. No conversion or fatigue multiplier was added.

## Reproduce

Use the [existing baseline setup](engine.md) and run from the repository root.

```powershell
node play/repeats.js
uv venv --python 3.12 .venvs/energy
uv pip install --python .venvs/energy/Scripts/python.exe -r requirements-energy.txt
.venvs/energy/Scripts/python.exe shuttle_energy.py
```
