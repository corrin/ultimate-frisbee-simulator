# Is a collision warning a surface intersection?

## Comparison before measuring

The [four-pass trial](airborne-slices.md) stops at a possible touch by O6 on clip 5, pass 2, frame 68. It also flags D8 and O14 or D3 and O5 before the first decision in 16 slices. Check whether the warning depends on the shape used for the test. Never advance an athlete past a disputed stop to collect measurements.

Use the [disc fork](../play/README.md) at 5a18530. Compare every blocked opening in the 33 windows and the unblocked neighbours for the same two pairs using the original three-position approach. Record the horizontal circle clearance, closest surface gap, any intersection of the actual posed triangle surfaces and how the answer changes across frames. Never clear a disputed opening based on one assumed orientation, shirt shape or contact radius.

For O6 compare the three eligible starts, both forehand and backhand estimates and the two game step sizes up to the first stop. Use the **Check left** response. Retain every step. Count the game's swept sphere warning, test the tilted disc cylinder at both endpoints with [Three Mesh BVH](https://github.com/gkjohnson/three-mesh-bvh), and check the space between those poses with the [IPC Toolkit](https://ipctk.xyz/tutorials/getting_started.html#continuous-collision-detection). Use separate vertex patches so a sleeve crossing the wearer's torso cannot count as a touch. Stop interpreting continuous motion from an intersecting start. Report screening mismatches and the minimum observed gap. Keep the warning until motion between samples, surface shape and hand control can be justified.

Use IPC's default [Tight Inclusion](https://continuous-collision-detection.github.io/tight_inclusion/) method and compare Additive CCD, which uses a safety margin. The authors compare edge and face queries on moving triangles. Tight Inclusion is conservative for linear vertex motion and can flag near misses. Neither approach measures human hands or resolves curved trajectories. The live method tests a segment against the **end** pose of a skinned athlete and encloses the disc in a sphere. It can overstate plate extent and cannot exclude a sweep of the arm through the disc. No catch or block can be inferred solely from these checks.

## Moving contact follow-up

The full [airborne table](airborne-slices.csv) raises 64 player contact warnings after the opening tick and 56 possible disc touches. Check **all 120** with the same two IPC methods and endpoint comparison. Replay the original start, launch, response and step size through the original time limit, using the reported player numbers only to select surfaces for inspection. Verify the stop, time and participants before interpreting the capture. An earlier warning in either continuous method puts that interval under review. Test whether a continuous warning precedes an intervening decision, a scored sample or a later game response. Withhold any affected comparison. These selected cases cannot rule out missed contact in unflagged plays.

## Endpoint and motion results

The [25 initial pairs and 12 O6 runs](body-clearance.csv) have 520 sampled pairs of surfaces. Three Mesh BVH and IPC agree on every endpoint. At entry, 12 pairs fail both the circle and surface checks, four fail just the circle check, three fail just the surface check and six pass both.

- At clip 5 frames 21, 22 and 23, the D8 and O14 circles have **17.4, 7.6 and 23.7 mm** clearance. Yet the simulated legs overlap. At frame 21 the first mesh contributes 59 triangles near D8’s right shin and thigh against O14’s left leg. [The two-player test](../play/airborne.test.js) stops at zero with no decisions.
- At clip 5 frame 20 and clip 2 frames 143, 144 and 146 the circles overlap but the posed surfaces have 54–71 mm clearance. The assumed heading, gearing of the stride and shapes are insufficient to clear them.
- Check left at clip 5 frame 66, backhand, produces a left-thumb intersection at tick 37/120 or 73/240, after two reach requests. The forehand is a near miss at the sampled endpoints. Both frame 67 launches also stop without an endpoint intersection. At frame 68, both launches intersect the head at tick 16/120 or 31/240, with no reach request. The forehand also crosses triangles near the left clavicle and upper arm. Bone names describe the main skinning influences, not anatomical measurements.

The [120 moving warnings](body-moving.csv) add **5,041** endpoint comparisons. Three Mesh BVH and IPC again agree throughout. The 64 moving player warnings all end in surface intersection despite horizontal circle clearances of 0.134–0.627 m.

| Pair | Start | Intersections at stop | Main parts of the two game meshes |
|---|---|---:|---|
| D8 and O14 | 18 | 16 / 16 | Right shin and left toe |
| D8 and O14 | 24 | 16 / 16 | Left shin and left foot |
| D8 and O14 | 25 | 16 / 16 | Right fingers and right leg |
| D9 and O10 | 124 | 16 / 16 | Right toe and right foot or shin |

The 56 possible touches all involve O6. There are 26 intersections at the stop, including six with the thumb from frame 66, 16 with the head or upper body from frame 68 and four with the right thigh from frame 122. The last four depend on step size. At 120 Hz the backhand intersects the thigh at tick 55. At 240 Hz it stops at tick 109 with a 2.9 mm gap. No reach occurs in these eight trials. Across the 30 clear endpoints the gap ranges from 0.26 to 90.5 mm. A clearance at one instant cannot exclude intervening contact.

**Continuous checks.** The first warning is shared by both methods at the stop in 74 cases. Additive CCD alone warns at the stop in 14 and one tick earlier in 19. Neither warns in 13. The early cases are the frame 124 D9 and O10 trials (16) and three 120 Hz frame 66 forehands. At those earlier instants the surfaces are separated by 1.1–9.5 mm. The remaining tick is shown for endpoint inspection only. Empty continuous columns mark the opening or time after the first warning.

No decision or scored track point lies between the earliest warning and the stop, inclusive of the warning. For the frame 66 forehand, an O6 touch warning at exactly 0.30 s excludes the 0.30 s track sample. The last usable sample is 0.20 s at both rates. This affects three 120 Hz rows, Watch ahead and both shoulder checks. No later outcomes depend on an assumed catch.

The [48 response](read-pass.md), [80 early look](early-look.md), [232 start](receiver-shadow.md) and [32 jump](receiver-jump.md) comparisons all stop at D8 and O14. Discard any interpretation of full-team action after those stops, including claims about a jump at 0.80 s. Retain isolated runs only as component tests.

## Reproduce

Run the [airborne comparison](airborne-slices.md#reproduce) first. These checks used Python 3.12, IPC Toolkit 1.6.2, trimesh 5.2.6, NumPy 2.6.0 and SciPy 1.18.1 in an optional environment. The Javascript step exports just the selected posed surfaces. No contact label, camera estimate or future movement enters a decision.

```powershell
uv venv --python 3.12 .venvs/ipc
uv pip install --python .venvs/ipc/Scripts/python.exe --only-binary=:all: -r requirements-contact.txt
.venvs/ipc/Scripts/python.exe body_clearance.py
.venvs/ipc/Scripts/python.exe body_clearance.py --moving
.venv/Scripts/python.exe -m pytest -q test_body_clearance.py
```
