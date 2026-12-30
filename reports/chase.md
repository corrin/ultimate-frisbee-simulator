# Where was D1 when O12 threw to O9?

Open [Physics review](../Play.html#physics), select **2 · 4** and use
**D1 · Show camera estimate**. Click again to return to the published
lineups at the same tick. The [private review](field-view.md#optional-private-copy-with-both-images)
places the recording beside the simulation. The two simulations agree
on the throw and the commands for eleven runners. At release their
horizontal separations between D1 and O9 are **9.58 m and 5.15 m**.
Neither is a measurement of the real gap.

## One side of the field is missing

The [UFATrack recordings](https://github.com/open-starlab/UFATrack)
cover opposite halves of the field. On Q2 clip 2, D1, D4 and O6 leave
the left view for a long interval but remain in the right. Suppose
one view supplied their actual runs and the other filled its gap with
a straight line. Averaging the two would halve every departure from
that line. Test this by adding the deviation back to each published
position. The published [tracking methods](https://arxiv.org/pdf/2603.06585#page=30)
give no confirmation of that particular process for missing runners.

* Locate the change to blue advertising near midfield in both recordings.
  The change spans left exposures 285–286 and appears at right 145.
  With 60000/1001 and 30000/1001 exposures per second, the working left
  index is twice the right index minus four. Roster zero maps to left
  index −22. The boundary observations and video checksums are in
  [chase-edges.json](../examples/chase-edges.json).
* Use the observed exits and returns on the left to choose the two
  endpoints of each straight run. In the right camera, use RTMPose-X
  on [scouting crops](../examples/pursuit-crops.json) and the original
  [team checks](check-poses.csv). The second set of
  [intervening exposures](pursuit-check-poses.csv) uses crops between
  these anchors. Camera and pose errors are shared. These are development
  recordings, even when a particular exposure was reserved.
* Compare field positions to the camera line through the midpoint of
  the photographed hips, allowing any height. The absolute horizontal
  distance perpendicular to that line is a **lower bound** on the
  position miss. As a separate check, fit a single multiplier with
  SciPy least squares on the scouting sightings outside this pass.
  A multiplier of 1 keeps the published track. A multiplier of 2 tests
  the straight-line hypothesis. The control gives O9 the same spurious
  interval as D1. O9 does not have that paired disappearance and return.

| Runner | Roster endpoints | Multiplier from other times | Published | Double the deviation | Peak after doubling |
|---|---:|---:|---:|---:|---:|
| D1 | 49–220 | 2.027 | 4.55 m | 2.4 cm | 5.5 cm |
| D4 | 132–203 | 1.876 | 1.63 m | 8.8 cm | 11.5 cm |
| O6 | 130–201 | 1.826 | 2.24 m | 8.2 cm | 12.8 cm |
| O9 control | 49–220 | 0.995 | 30.8 cm | 14.75 m | 17.83 m |

Each comparison uses the same eight additional exposures during the pass,
the soccer checkpoint and the main field lens. The middle two distance
columns are medians. The [full comparison](chase-camera.csv) includes
three camera fits, two checkpoints and all observations outside this pass.
The file stores the *additional* gain, one less than the multiplier.
For D1 the median over 133 intervening views in the gap falls from 6.37 m
to 11.9 cm. **71 still exceed 10 cm**.

Changing the left clock by up to two exposures and varying both ends
within the observed brackets yields 11, 12 and 12 possible intervals.
The [timing trials](chase-timing.csv) compare identical inner observations
across choices. During this pass the largest shifts from the nominal
estimate reach 25 cm for D1, 77 cm for D4 and 64 cm for O6. D1's median
perpendicular miss ranges from 2.4 to 27.2 cm. The inferred change of
mean velocity between the two 100 ms intervals around D1's exit is
2.42 m/s. The corresponding change at re-entry is 3.08 m/s. Do not splice
these intervals into a full game or use the edge velocities as initial
conditions. The trial uses only the interior of each interval.

## Run the same throw and compare the bodies

The [alternative positions](../examples/chase-reference.csv) stay in the
scorer. A separate [mock coach](../chase_orders.py) starts D1, D4 and O6
with their own positions and velocities, then searches running directions
and pace. The [orders](../examples/chase.json) carry no reference paths.
The other players repeat each command twice to keep the same timing at
20 Hz. O6 is cued to turn from 0.65 to 0.95 s, aiming 10° beyond the
shirt estimate at exposure 426. A turn maintained for the whole cut
missed the 100 ms velocity budget. We inspected later O6 exposures when
choosing this cue. Both optimisation runs hit their iteration limits.
The [attempts](chase-cuts.json) record forward outcomes and solver status.

For animated bodies, use the actual 3D hip midpoint and head joint and
measure their distances to the corresponding right-camera rays. The
following medians use seven more views before the first disputed tick at
120 Hz. The eighth view occurs after the stop. Each measure is conditional
on the chosen lens and pose model.

| Runner | Hip miss, published run | Hip miss, camera run | Head miss, camera run |
|---|---:|---:|---:|
| D1 | 4.50 m | 5.3 cm | 20.5 cm |
| D4 | 1.61 m | 9.3 cm | 24.6 cm |
| O6 | 2.22 m | 11.1 cm | 18.7 cm |
| O9 unchanged | 34.8 cm | 34.8 cm | 17.1 cm |

At 240 Hz the new D1 hip median is 5.6 cm. Across both pose models and
three camera fits at 120 Hz it ranges from 4.6 to 14.3 cm. The
[full body measurements](chase-sightlines.csv) include the shoulders and
ankles. Projected agreement cannot resolve depth, calibration bias or
anatomical offsets between the rig and a pose model.

The [team trial](chase-play.csv) stays within 10 cm of the chosen
positions through 1.067 / 1.071 s. O9's worst 100 ms velocity discrepancy
is 0.67 / 0.64 m/s. Only 27 / 28 of 30 paired disc sightings occur before
the stop. The fitted disc starts 2.29 m horizontally from O12's simulated
centre. There is no verified release from the hand. A possible collision
begins at 1.075 s at both rates. The first overlapping samples involve
D3's left hand and O5's back. This is a diagnostic flight with a running
team. No completion, legal marking distance or tactical ranking follows.

[Every tick](chase-clock.csv) · [Positions against both references](chase-intervals.csv)
· [Opening states and velocity errors](chase-players.csv) · [Shirt views](chase-angles.csv)
· [Moving surfaces](chase-contact.csv) · [Disc sightings](chase-exposures.csv)

## Repeat

Use the [turn study environments and checkpoints](facing.md#repeat) and
the [shared play inputs](whole-play.md). The saved pose rows suffice for
the camera check. With the original files, remeasure in the WSL pose
environment and include `--video data/reference/video` when running
`chase_camera.py` to check both files and the board change.

```sh
PYTHONPATH=upstream/soccer-broadcast-pose/src python d8_pose.py --pursuit data/reference/video/uf3.mp4
PYTHONPATH=upstream/soccer-broadcast-pose/src python d8_pose.py --pursuit-check data/reference/video/uf3.mp4
```

From the project checkout on Windows, with the main, IPC and Node environments ready, run the comparison.

```powershell
.venv/Scripts/python.exe chase_camera.py
.venv/Scripts/python.exe chase_orders.py
.venvs/ipc/Scripts/python.exe body_clearance.py --chase
node play/check-whole.js --chase
node play/check-chase.js
.venv/Scripts/python.exe whole_pose.py --chase
npm.cmd run build
```
