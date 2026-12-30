# M13 to M16 | Does a better aim reproduce the transfer?

**Release check.** The [held-plane experiment](handoff.md) finds a 64.4° discontinuity in the O7 lane. The positional controls below cannot establish that the grip produces the requested throw.

Run `npm run flight`, `python flight.py` and `python -m pytest test_flight.py`. Use the [local disc checkout](../play/README.md) and [the two Python engines](#reproducing-f2302). Dependencies are in requirements.txt. Observations below use SI units. The [heading check](flight-heading.md) excludes original FrisPy aerodynamic predictions from the comparison, including f2302.

**M13, synthetic.** DiscPhysics in zero-density air integrates the O7 backhand with 3D position and gravity. D3 interpolates the crossing of the vertical plane 3 m from release. Check against the analytic height within 0.1 mm and landing before 7 m. The isolated command restores density before running the grid. TDisc with zero air density and gravity 9.81 m/s² uses SciPy event roots for the 10 m/s vacuum control, crossing 3 m at 0.3 s and 0.55855 m height. It lands before 6 m.

**M14, synthetic.** Local +x aims toward the recorded O2 transfer. Both engines start level at 0.9699 m with -50 rad/s spin and still air at 1.225 kg/m³. DiscPhysics uses sim/aero/Coeffs.ts (Hummel and Potts & Crowther fits with game-specific stall extensions). TDisc uses [Discs.ultrastar](https://github.com/TDisc/FrisPy/blob/ec3d950d17f581ee07372a84e8cd9d13077c9820/frispy/discs.py) with its default environment. DiscPhysics subtracts drag along relative airflow in DiscPhysics.ts. The TDisc probe checks negative drag work. Both model spin and changing attitude. The plate starts horizontal without an independently measured bank, wobble or wind.

| Speed | DiscPhysics time / height | TDisc time / height |
|---|---|---|
| 12.75 | 0.598 / 0.577 | 0.588 / 0.574 |
| 15.75 | 0.481 / 0.851 | 0.476 / 0.795 |
| 19.50 | 0.387 / 1.023 | 0.384 / 0.942 |

**M15, development clip.** Infer one aim from the last O2 position, 7.055 m from the simulated O7 release. The target height is the release height by assumption. [Search three](flight.csv) speeds and velocity elevations -0.05, 0, +0.05 radians. Only the resulting throw parameters enter the free flight. The minimum spatial miss is 0.058 m at 19.5 m/s and zero elevation. Halving the 1/120 s step changes its error by less than 0.01 mm. A 150 m target lands short.

**Keep the champion.** In [paired possession trials](aim.csv) the grid and lane both transfer to O2 in 248 of 256 draws at both steps. The first grid catch at +1.550 s is 0.250 s early against the tag, versus 0.058 s early for the champion. Optimising the plane miss does not establish better play.

**M16, unresolved.** The [independent 100 Hz throw](optitrack.md) includes off-axis rotation and inferred rates. It leaves the flat-release crossing unverified. The [synthetic importer fixture](../examples/throw.csv) checks timing, height and uncertainty handling. Use `python flight.py path.csv` with source measured-flat for an independent level, horizontal throw. Supply absolute times in seconds, vertical height and downrange plane in metres, speed in m/s, signed spin in rad/s and positive absolute uncertainty bounds for elapsed time and crossing height. Errors are prediction minus observation. Inputs are treated as exact. No inferred holder flight counts as a measurement. The inter-model discrepancy blocks physical validation and any ranking dependent on disc height.

## What the engine checks establish

Run `node upstream/disc/tools/test-disc.ts` on the [possession replay fork](possession-windows.md).
All 116 upstream checks pass, including drag, wind response and mirrored
backhands. The [replay integration check](possession-windows.md#flight-checks)
also compares the runtime directly to the free-flight engine. These
checks share the same aerodynamic model. The model includes calibrated
coefficients and extrapolations described in the fork's
`src/sim/aero/Coeffs.ts`. Keep the independent height discrepancy open.

[Hummel's thesis, Table 3-3 and Figure 3-6](https://morleyfielddgc.wordpress.com/wp-content/uploads/2009/04/hummelthesis.pdf)
provides an experimental trajectory for f2302 with fitted initial conditions.
The reported roll and pitch rates are nonzero. The fork's standard
`throwDisc` initialises angular velocity about the spin axis only.
Using that throw as a level zero-wobble fixture would confound starting
state and aerodynamic error. The [UC Davis project](https://research.engineering.ucdavis.edu/biosport/sample-page/test-page-1/frisbee-flight-simulation-and-throw-biomechanics/)
describes fitting coefficients from observed flights. A fitted example
can help reproduce the original study. Independent validation needs a
separate measured trajectory and a compatible launch state.

## Reproducing f2302

Can the engines carry the same wobbling Ultimate disc to the late camera
window? [Run data](f2302.csv) compare the disc fork, original FrisPy and
[TDisc's quaternion model](https://github.com/TDisc/FrisPy/tree/ec3d950d17f581ee07372a84e8cd9d13077c9820/frispy)
with its UltraStar preset. Each uses its own coefficients and still air.
The referee here is the camera position, never a receiver or a catch.

I read approximate centre positions from Hummel Figure 3-6 at 0.15 s
(1.1, -0.7, -0.9) and 1.40 s (14.4, -1.3, -0.5) m in forward, right,
down coordinates. Section 3.3.2 describes the two camera windows.
Do not score the gap. These are visual readings without raw marker
data or a quantified measurement uncertainty.

| Engine | 0.15 s error | 1.40 s error | 1.40 s with appendix launch |
| --- | ---: | ---: | ---: |
| disc at 120 Hz | ~0.05 m | Rim on grass | ~1.58 m |
| TDisc | ~0.04 m | ~0.66 m | ~0.62 m |

[Replay](../f2302.py) uses Table 3-3 and repeats with the MATLAB listing's
rounding. FrisPy supplies the phase-free frame and body angular velocity.
The [disc adapter](../play/measured-flight.js) loads the full state directly for
free flight. The table launch reaches the turf at 1.400 s at 120 Hz
and 1.396 s at 240 Hz. The appendix launch stays airborne at the
last measurement. Halving its step changes that position by about 1.2 mm.
[The TDisc adapter](../tdisc_flight.py) calls its equations through SciPy
in a separate process because both Python packages import as frispy.
Each trajectory ends on contact between the [disc and grass](rim.md).

TDisc reaches the second camera for both launch estimates. Even allowing
a hypothetical 0.2 m reading error on each axis, its late distance is
smaller for the appendix launch (each distance can change by at most
0.35 m). The table launch has no paired late score. This sensitivity check
does not address errors in the launch itself. The fitted launch and
study coefficients depend on the same experiment. Keep the live model
pending independent throws, with measured spin, attitude, wobble, air
conditions and time-aligned positions. No catch ranking follows.

Use a [development checkout](../SETUP.md). TDisc and original FrisPy each export the Python package `frispy`. The comparison loads the two source trees in separate processes.

```sh
git submodule update --init upstream/FrisPy upstream/tdisc upstream/disc
python f2302.py
python -m pytest -q test_f2302.py
```

Reference run with disc 5a18530, FrisPy 4715eb9, TDisc ec3d950,
Node 24.19.0, Python 3.12.14, NumPy 2.5.5 and SciPy 1.18.1.
Recheck the outcomes when upstream changes.

## Hand release

[Run the comparison](../Play.html) or use `npm run possession -- grip` with the [lane orders](../examples/lane.json) and disc eddbffef. The [paired report](grip-possession.csv) keeps the historical champion label for the rejected body-centre launch. All results relying on that release, including earlier catch, sight and aim comparisons, are diagnostic only.

At 14.20 s the displayed disc jumped 0.914 m from the carried disc to O7's pelvis. The default takes the origin from Animator.discAnchor on the live rig. The last held frame and the initial free-flight position differ by 0.013 mm. The [regression](../play/athlete.test.js) checks that the displayed origin matches the physical launch and the 14 movement paths stay identical.

The release from the right hand is an assumption. The rig supplies the carry point. The upstream backhand model supplies launch speed, attitude and spin. The throw does not model the biomechanics of the arm swing. The same aim, power and spin produce an earlier first catch (+1.692 s versus +1.742 s for seed 394065380). O2 matches the tag in 239/256 draws versus 248/256 for the invalid launch. Both miss the position gate. A holder tag cannot validate a flight path.
