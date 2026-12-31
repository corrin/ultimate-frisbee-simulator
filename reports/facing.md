# Which way are the runners facing?

Open [All fourteen and the disc](../Play.html#physics). Choose **Clip 2 · O12 to O9**, select **O11** and use **Next shirt view** to reach frame 408. Switch **Running orders** while paused. The left image in the [private review](field-view.md#optional-private-copy-with-both-images) is the actual recording. The two simulations share a camera, clock and throw. At that exposure a player with a very close position fit faces almost the opposite way. The angle between O11’s simulated shoulders and the shirt estimate falls from 173.1° to 11.5° at 120 Hz.

## What changed on the field?

The coach can request a facing independently of a cut. It uses the directions suggested by shirts on the original eight exposures, including the approach to the throw. The motor chooses the actual turn on each step. Seven players had at least one supported difference over 90° and received extra requests. They were D7, O11 and O6 on clip 2 pass 4, D2, D3 and D12 on clip 5 pass 2, and O13 on clip 5 pass 4. The original fit to clip 5 pass 1 is unchanged.

For each player compare the same shoulder line against the same estimate, with and without turn cues. The table uses the shortest absolute angle in degrees. Each cell gives the median and the number over 90°. These are individual views, with repeated appearances of the same players. [All comparisons](facing-angles.csv)

| Player views | 120 Hz without | 120 Hz with | 240 Hz without | 240 Hz with |
|---|---:|---:|---:|---:|
| 33 supported views on the 8 fitting frames | 42.8° · 11 | 7.3° · 0 | 42.8° · 11 | 7.3° · 0 |
| Other supported views, 67 at 120 Hz and 70 at 240 Hz | 30.0° · 15 | 17.4° · 5 | 30.7° · 15 | 17.4° · 5 |
| Those showing a cued player, 18 and 19 respectively | 105.6° · 10 | 5.0° · 0 | 100.1° · 10 | 5.4° · 0 |

On the return to O6, frame 600 falls 0.9009 s after release. The closest
rendered shirt at 120 Hz is available at 0.9000 s. The next interval has
a possible touch. Keep that image for the shirt estimator and withhold
the three supported comparisons with the game. At 240 Hz the shared run
extends to 0.9042 s, so the same exposure can be compared.

On the separate frames O1 on the short return is still more than 90° away twice, and O14 on the later return three times. Neither had a turn cue. **D7 has no supported independent shirt check.** Only six of the seven cued players appear among the 19. The checking exposures are from the same broadcast, often a tenth of a second from a fitting frame. This measures how the cues work between observations. It cannot establish prediction in another game, gaze direction or the physical accuracy of the estimates.

The [positions and velocities](facing-players.csv) for each cued runner stay within the provisional 10 cm and 0.5 m/s budgets up to the [first disputed step](facing-play.csv) at both rates. These velocities compare the displacement over each original 100 ms interval. The largest team errors, first disputed times and arrivals agree with the [runs without turns](registered-play.csv). The [moving contact reviews](facing-contact.csv) still block all four completions. The [depth check](track-depth.md) tests the input positions separately.

## How the directions were chosen

1. The original game and the replay from its fitted camera provide a controlled test of a shirt estimator. The replay gives the actual shoulders for comparison from the same angle. On film we have no corresponding 3D truth. In both views the reported direction points perpendicular to the line between the upper arms, from field +x towards +y. The motor’s facing can differ from the animated shoulders.
2. [JointBDOE](https://arxiv.org/abs/2210.15586) jointly detects people and estimates orientation on COCO-MEBOW. The [authors’ evaluation](https://github.com/hnuzhy/JointBDOE/tree/362f999e22bd50a4e73aca882b58c13f8a96a13c) reports 11.2° wrapped mean absolute error for L on the original labels. Their example weights are labelled t020. This comparison uses [the released t010 S and L files](https://huggingface.co/HoyerChou/JointBDOE) checked by SHA-256 in [facing_models.py](../facing_models.py). A small or obscured Ultimate player is a different detection problem.
3. Use the authors’ detector at confidence 0.3 and overlap 0.5 on the full view and a tighter crop around the play. SciPy assigns detections to the marked feet. Require mutual nearest matches within one quarter of detected stature. On the group crop take the circular mean of accepted directions from S and L at detector sizes 1024 and 1536. Both models must contribute, and each accepted angle must be within 22.5° of that mean. Convert the angle from the camera ray at each player into field coordinates. This screen alone admits nine errors over 90° in 78 accepted views of simulated runners in the pilot.
4. Also require agreement on the visible side of the shirt and shorts from [two RTMPose-X checkpoints](d10-camera.md#reproduce). The signed left-to-right shoulder and hip widths must all agree with the detector on facing towards or away from the camera. Their magnitudes must each span at least 7% of the projected height of a 1.83 m runner. These are exploratory screens chosen on the eight-frame pilot. This excludes many profiles and occlusions. A missing estimate supplies no turn cue.
5. For the separate comparison keep the screen and all orders unchanged. [Candidate foot locations](../jersey_check.py) come from interpolation of surrounding marks and [two additional views](../examples/jersey-anchors.json) for the last return. These are only crop and association hints. The 20 additional frames include all intervening 10 Hz lineups in the selected windows. The estimates also depend on which athlete is associated with each box.

| Known simulated shoulder direction | Total | Screened | Median error | Over 90° |
|---|---:|---:|---:|---:|
| [Original eight frames](facing-review.csv) | 112 | 41 | 12.5° | 0 |
| [Twenty separate frames](facing-verify-review.csv) | 280 | 96 | 16.1° | 1 |

The corresponding film screen accepts **33 of 106** and **70 of 244** marked players. The other views remain in the reports. Performance on the synthetic shirts does not bound the errors on the recording.

## How a turn is executed

The [offline search](../facing_orders.py) tests the original cut, a single facing, and requests interpolated around the shortest arc between shirt observations. For the chase the coach stops asking for the turn after the order spanning the last observation. For a cut that misses, SciPy least squares can adjust the requested approach, directions and pace. It favours a series of smaller turns ahead of the engine’s 45° hard-cut threshold. A stance interruption or abrupt cut exit disqualifies that attempt. O13’s full adjustment loses a foot plant. A 40% change in the requests retains support. [Individual trials](facing-cuts.csv)

D7 and O11 can intersect at the opening even when the individual turns work. [Test 121 combinations](facing-run-ins.csv) of run-up durations at 120 Hz and the grid spanning the six best pairs at 240 Hz. Two combinations clear the pair test at both rates. The shorter total run-up uses 216 preparation steps for D7 and 186 for O11 at 120 Hz. In the full team run their largest position errors are 9.41 and 8.93 cm. The later 37 cm separation of the recorded pair still contradicts a 64 cm body clearance within 10 cm per player.

The [adapter](../play/disc.js) passes the directional choice to the stock Locomotion classifier. It honours a requested sprint in the forward class and uses the engine’s lateral or reverse limits otherwise. The classifier is internal to the TypeScript implementation. The [tests](../play/whole-play.test.js) exercise all three directions. On the return a turn across O6’s sprint at 0.300 s loses over 30 cm by contact. A reach without that turn is a different physical attempt.

## Repeat

Use the [project environments](../SETUP.md), the original camera files and the [registered plays](whole-play.md). The retained measurements suffice for the cut search and comparisons. To remeasure, keep the upstream checkouts and weights outside the application. The local WSL runs used Python 3.10.22, PyTorch 2.1.0+cu121, torchvision 0.16.0+cu121, SciPy 1.15.3 and NumPy 1.26.4. JointBDOE used OpenCV 4.11.0.86 and the laptop RTX 3070. The second environment uses [soccer-broadcast-pose 2d4febd](https://github.com/WagnerVic/soccer-broadcast-pose/tree/2d4febdffa5e5492f5b6194297918a2caa25811a) and the [pose dependencies and weight checks](../d10_pose.py).

Run these four steps once with no argument, then again with `--verify` on all four commands. The first and fourth use the project environment, the middle two the corresponding WSL environments. The rendered and original frames remain under the ignored artifacts directory.

```sh
python facing_frames.py
PYTHONPATH=upstream/JointBDOE python facing_models.py
PYTHONPATH=upstream/soccer-broadcast-pose/src python facing_poses.py
python facing_review.py
```

The coaches and shared checks use the following sequence from the repository root.

```powershell
.venv/Scripts/python.exe facing_orders.py
node play/check-run-ins.js --facing
.venvs/ipc/Scripts/python.exe body_clearance.py --facing
node play/check-whole.js --facing
node play/check-facing.js
node --test play/whole-play.test.js
npm run build
.venv/Scripts/python.exe field_view.py --local
```
