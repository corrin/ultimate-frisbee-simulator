# Physics checkpoint · 31 December 2026

[High pass](Play.html#pincers) · [Six catch attempts](Play.html#catches) · [Airborne starts](Play.html#read) · [Setup](SETUP.md)

Open the local copy of Play.html in a browser. In **Physics review**, use
**Inspect hand contact**, then go back one tick to see the last clear
gap. In **Catch practice**, compare the low pass at 120 and 240 Hz.
The [recording comparison](reports/field-view.md) uses a separate local
file. The public replay includes measurements and simulated poses only.

## What the replay establishes

**No possession meets the [whole-play criterion](WHOLE-PLAY.md).** The
provisional limit is 10 cm at every valid sample for each of the 14
players and the disc. An external coach supplies the running orders for
the high pass. This is a test of execution. Player decisions, training
and tactical rankings remain on hold.

* In the ordinary world, D3 and O5 block the opening of the high pass.
  The [separate surface comparison](reports/reception.md) follows one
  fitted free flight. O9 starts outside the limit and deviates up to
  1.73 m from the selected track. The fitted flight differs from a
  paired 3D estimate by up to 35.6 cm. The cameras share calibration
  errors. Release from the hand is unresolved.
* The high rim attempt brings both index fingers to the disc at the
  first sampled overlap. The proposed grip would move the disc by
  19.7 cm at 240 Hz. In the [earlier reach](Play.html#angles) only
  the right fingers overlap. The [left hand](reports/broadcast-rim-intersection.csv)
  is 0.31 cm clear at 240 Hz. Neither attempt earns possession. All
  14 shoe meshes go below the turf during the high rim comparison.
* [Six stationary drills](reports/catches.md) distinguish the clap,
  two-handed high and low rim attempts, stretches to either side and a
  miss. On the low pass both hands overlap at 120 Hz. At 240 Hz the
  right hand is still 0.36 cm clear. [Nine filmed examples](reports/catch-moments.md)
  supply wrist observations. They cannot establish a secure grip.

## Start here after the break

Reproduce the [six receiver regressions](reports/airborne-slices.md)
before changing the motor. The inputs are the [fitted openings](examples/airborne-openings.json),
[checks](examples/airborne-checks.json) and the three tracking positions
ending at the requested frame. Each [game rig](play/lane-rig.js) uses
seed `340 + player id` and the roster height. Use the [tested Disc fork](https://github.com/corrin/disc/tree/1bc984f0605408263a7de0c1ba53aad2f327fa76)
and the package versions in [the lockfile](package-lock.json).

| Q2 clip, pass and frame | Flight and order | First stop at 120 Hz | First stop at 240 Hz |
|---|---|---|---|
| 5, 2, 66 | Forehand, left | O6 left shin turns 94° at 0.217 s | O6 left shin turns 96° at 0.208 s |
| 5, 1, 17 | Backhand, follow | D9 left hand turns 162° at 0.650 s | D9 left hand turns 176° at 0.650 s |
| 2, 4, 141 | Forehand, left | O9 support foot moves 17.4 cm at 0.700 s | D3 and O5 intersect at 0.738 s |

Start with O6. Compare the poses either side of the first flagged tick
at both rates and check the upstream controller and its inputs. The
quarter-turn threshold flags a discontinuity for review. It cannot
establish a human movement limit. Keep all results beyond a disputed
tick out of scoring.

After [setup](SETUP.md), run the following from the simulator checkout.

```powershell
node play/check-airborne.js --receivers
git diff -- reports/airborne-receivers.csv
node --test play/airborne.test.js play/takeoff.test.js play/catch-choice.test.js play/reception.test.js
node play/check-proximity.js
```

The first command writes only the [six-row report](reports/airborne-receivers.csv).
The [528 airborne runs](reports/airborne-slices.csv) and [8,081 moving
contact samples](reports/body-moving.csv) belong to the earlier motor at
[44d6f1e](https://github.com/corrin/ultimate-frisbee-simulator/tree/44d6f1e).
Keep them paired. After the receiver checks are resolved, regenerate
[all starts](reports/airborne-slices.md#reproduce) and [their moving
surface checks](reports/body-clearance.md#reproduce) together in a
separate checkout. Repeat the whole-play comparison before interpreting
any change in clearance or possession.

For the full regression run and offline replay, use the same checkout
with [Meta Motivo](SETUP.md#install-and-test) and the separate
[IPC Toolkit environment](reports/body-clearance.md#reproduce).

```powershell
node --test --test-concurrency=2 --test-reporter=tap play/*.test.js
npm.cmd run build
.venv/Scripts/python.exe -m pytest -q -ra
.venvs/ipc/Scripts/python.exe -m unittest test_sweeps
.venvs/motivo/Scripts/python.exe -m unittest test_motivo_cut
```
