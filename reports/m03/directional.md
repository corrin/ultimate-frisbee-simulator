# Can the published MyoSuite walker enter U9's turn?

## Test before the cut

The square-cut replay needs an incoming run at (2.88, −0.88) m/s and a turn of about 105° after the second aim. D5's approach is much slower at (−1.00, 0.28) m/s. Use the [same two fixtures](../../M03.md) as the lane motor, MoCapAct, Motivo and motion matching. An unmatched start rules out a path comparison. A supported start alone cannot qualify a controller or validate an athlete.

The [authors' directional walker](https://github.com/MyoHub/myosuite/tree/bb27f80848d117f7b0f94e7b4adfc93fa721a02f/training/chasetag_teacher) controls 354 muscles from a heading and the body's own state. It is a student of a steered motion tracker. The authors evaluate survival and alignment over 2 s, and use an adapter for a two-player tag game. Neither test establishes timing through a cut. Evaluate the original eight headings and ten seeds with the published walker first. Do not use the game adapter, which would give an opponent position directly to an agent.

Use the same ten seeds (0–9) for each cut. Run the native 100 Hz scene for up to 3 s facing and requesting the fixture's incoming direction from reset. From 0.50 s onward accept the **first** supported step per seed with at most 0.10 m/s planar velocity error and at most 10 mm ground overlap. Use exactly the live motor state at that step. Translate field coordinates to the fixture origin. Never change a body state to meet the test. Record the best supported error and peak speed on rejected approaches. Stop at a fall, non-foot ground contact or invalid state. The approach and all trial choices exclude later positions.

For each eligible approach, supply just the direction of the current target to the motor. Use the two U9 or three D5 position requests on their original clocks. The motor can turn towards a point but exposes no speed or stopping request. The scripted target is an outside decision. Score the original grid with the [M02 metrics](../../grade_d5.py) and all [M03 tolerances](../../M03.md). Score D5 as a development comparison only. Keep every failure. No training, physical parameter changes, grip or full-team result is involved.

## Results

On the [published checkpoint](https://huggingface.co/myohub/myosuite-3-baselines/tree/7ab693c740a9dd5a812ea5c1d6dcc52e2baa3e9b/directional), the authors report 78% survival and 0.86 alignment. Calling their `evaluate(policy, seeds=10, steps=200)` from an east-facing reset gives 62/80 (77.5%) and 0.856 here. Alignment is the cosine of the displacement angle, averaged across trials. Survival follows the authors' root height check. These measures alone cannot qualify a run.

| Requested world heading | Surviving / 10 | Mean steps / 200 | Alignment |
|---|---:|---:|---:|
| E | 10 | 200.0 | 0.946 |
| NE | 9 | 197.7 | 0.743 |
| N | 4 | 146.7 | 0.944 |
| NW | 9 | 191.4 | 0.638 |
| W | 4 | 169.2 | 0.756 |
| SW | 7 | 183.6 | 0.901 |
| S | 9 | 194.0 | 0.964 |
| SE | 10 | 200.0 | 0.959 |

**U9.** No qualifying entry across 2,474 supported checks. The fastest instantaneous horizontal speed in any approach was 1.32 m/s. The request is 3.01 m/s. The smallest supported velocity error was 1.714 m/s (seed 1). There is no square-cut path to grade.

**D5.** Seeds 2 and 3 missed the velocity request by at least 0.231 and 0.314 m/s. The other eight met it between 1.07 and 2.87 s from reset. They completed all 550 steps with no fall or non-foot ground contact observed at the 100 Hz checks. The initial position sets only the field origin. All subsequent samples are from the free root. A force on a foot and its contact with the floor at the same control step are required for entry. Events between control steps remain untested.

| Quantity on the 10 Hz clock | D5 track | Eight starts |
|---|---:|---:|
| Speed 13.5–14.0 s (m/s) | 1.315 | 0.658–0.921 |
| Speed 14.0–14.5 s (m/s) | 3.464 | 0.426–0.671 |
| Speed 14.5–15.0 s (m/s) | 2.299 | 0.477–1.146 |
| Minimum x in 15.0–16.8 s (s) | 16.3 | 16.8 |
| Distance beyond x = 45 m at that minimum (m) | 0.770 | −0.799 to −0.060 |
| Median error (m) | — | 2.077–2.291 |
| p95 error (m) | — | 4.088–5.242 |
| Largest error (m), all at 19.0 s | — | 4.445–5.641 |

Every trial misses the acceleration into the first turn. Even the closest p95 result (seed 5) exceeds 4 m. **Reject for both cuts.** The headings are inferred mock requests and the recorded UFATrack points have their own uncertainty. These failures do not establish a physiological limit.

## Reproduce

Follow [optional MyoSuite setup](../../SETUP.md#optional-myosuite-controllers). This CPU comparison used Python 3.12.14, MyoSuite 3.2.0, myo_sim 0.3.0, chasetag-teacher 0.1.0, MuJoCo 3.11.0, mjlab 1.6.2, NumPy 2.6.0 and PyTorch 2.15.0+cpu. The scene uses MuJoCo's CPU solver at 500 Hz. A warning about the tendon lengths in older GPU Warp versions concerns a separate backend. The weights are fetched through MyoSuite, verified by SHA-256 and excluded from the repository.

```powershell
$env:OMP_NUM_THREADS = $env:MKL_NUM_THREADS = $env:OPENBLAS_NUM_THREADS = '1'
.venvs/directional/Scripts/python.exe directional_cut.py
.venv/Scripts/python.exe -m pytest -q test_directional_cut.py
```

The [entry log](directional.csv) gives the velocity at acceptance or termination, and the best qualifying-foot error seen by that point. The [eight paths](directional-paths.csv) contain all 56 samples per completed run. Both files matched byte for byte on a second run. For the comparison, use [recorded_cut and cut_metrics](../../grade_d5.py) with `case="cut"` and [the D5 fixture](../../examples/cut.json). Score each run's corresponding samples directly, with no interpolation or time shift.
