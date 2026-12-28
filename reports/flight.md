# M13 to M16 | Does a better aim reproduce the transfer?

Run `npm run flight`, `python flight.py` and `python -m pytest test_flight.py`. Use the pinned disc checkout in play/build.js and [FrisPy](https://github.com/tmcclintock/FrisPy/tree/4715eb9f7436f1580a63cbbbadccc38a3929583a) at 4715eb9f7436f1580a63cbbbadccc38a3929583a under upstream/FrisPy. Dependencies are in requirements.txt. Observations below use SI units.

**M13, synthetic.** DiscPhysics in zero-density air integrates the O7 backhand with 3D position and gravity. D3 interpolates the crossing of the vertical plane 3 m from release. Check against the analytic height within 0.1 mm and landing before 7 m. The isolated command restores density before running the grid. FrisPy uses SciPy event roots for the 10 m/s vacuum control, crossing 3 m at 0.3 s and 0.55855 m height. It lands before 6 m.

**M14, synthetic.** Local +x aims toward the recorded O2 transfer. Both engines start level at 0.9699 m with -50 rad/s spin and still air at 1.225 kg/m^3. DiscPhysics uses sim/aero/Coeffs.ts (Hummel and Potts & Crowther fits with game-specific stall extensions). FrisPy uses frispy/model.py defaults (lift intercept 0.33, drag offset 0.18). DiscPhysics subtracts drag along relative airflow in DiscPhysics.ts. The FrisPy probe checks negative drag work. Both model spin and changing attitude. The plate starts horizontal without an independently measured bank, wobble or wind.

| Speed | DiscPhysics time / height | FrisPy time / height |
|---|---|---|
| 12.75 | 0.598 / 0.577 | 0.633 / 0.904 |
| 15.75 | 0.481 / 0.851 | 0.517 / 1.208 |
| 19.50 | 0.387 / 1.023 | 0.420 / 1.415 |

**M15, development clip.** Infer one aim from the last O2 position, 7.055 m from the simulated O7 release. The target height is the release height by assumption. [Search three](flight.csv) speeds and velocity elevations -0.05, 0, +0.05 radians. Only the resulting throw parameters enter the free flight. The minimum spatial miss is 0.058 m at 19.5 m/s and zero elevation. Halving the 1/120 s step changes its error by less than 0.01 mm. A 150 m target lands short.

**Keep the champion.** In [paired possession trials](aim.csv) the grid and lane both transfer to O2 in 248 of 256 draws at both steps. The first grid catch at +1.550 s is 0.250 s early against the tag, versus 0.058 s early for the champion. Optimising the plane miss does not establish better play.

**M16, unresolved.** No independent timed release and crossing was available in the project. The [synthetic importer fixture](../examples/throw.csv) checks timing, height and uncertainty handling. Use `python flight.py path.csv` with source measured-flat for an independent level, horizontal throw. Supply absolute times in seconds, vertical height and downrange plane in metres, speed in m/s, signed spin in rad/s and positive absolute uncertainty bounds for elapsed time and crossing height. Errors are prediction minus observation. Inputs are treated as exact. No inferred holder flight counts as a measurement. The inter-model discrepancy blocks physical validation and any ranking dependent on disc height.

## Hand release

[Run the comparison](../Play.html) or use `npm run possession -- grip` with the [lane orders](../examples/lane.json) and disc eddbffef. The [paired report](grip-possession.csv) keeps the historical champion label for the rejected body-centre launch. All results relying on that release, including earlier catch, sight and aim comparisons, are diagnostic only.

At 14.20 s the displayed disc jumped 0.914 m from the carried disc to O7's pelvis. The default takes the origin from Animator.discAnchor on the live rig. The last held frame and the initial free-flight position differ by 0.013 mm. The [regression](../play/athlete.test.js) checks that the displayed origin matches the physical launch and the 14 movement paths stay identical.

The release from the right hand is an assumption. The rig supplies the carry point. The upstream backhand model supplies launch speed, attitude and spin. The throw does not model the biomechanics of the arm swing. The same aim, power and spin produce an earlier first catch (+1.692 s versus +1.742 s for seed 394065380). O2 matches the tag in 239/256 draws versus 248/256 for the invalid launch. Both miss the position gate. A holder tag cannot validate a flight path.
