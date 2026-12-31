# Is a collision warning a surface intersection?

**Historical controls.** The initial body review is from [93da503](https://github.com/corrin/ultimate-frisbee-simulator/tree/93da503).
The saved airborne and moving-contact tables are a matched set from
[44d6f1e](https://github.com/corrin/ultimate-frisbee-simulator/tree/44d6f1e). The [running gather](airborne-slices.md#receiver-regressions-on-the-running-gather)
can end the same play earlier. These controls cannot certify the current
arms, foot support or stopping times.

## Comparison before measuring

The [four-pass trial](airborne-slices.md) stops at a possible touch by O6 on clip 5, pass 2, frame 68. It also flags D8 and O14 or D3 and O5 before the first decision in 16 slices. Check whether the warning depends on the shape used for the test. Never advance an athlete past a disputed stop to collect measurements.

Use the [disc fork](../play/README.md) at 5a18530. Compare every blocked opening in the 33 windows and the unblocked neighbours for the same two pairs using the original three-position approach. Record the horizontal circle clearance, closest surface gap, any intersection of the actual posed triangle surfaces and how the answer changes across frames. Never clear a disputed opening based on one assumed orientation, shirt shape or contact radius.

For O6 compare the three eligible starts, both forehand and backhand estimates and the two game step sizes up to the first stop. Use the **Check left** response. Retain every step. Count the game's swept sphere warning, test the tilted disc cylinder at both endpoints with [Three Mesh BVH](https://github.com/gkjohnson/three-mesh-bvh), and check the space between those poses with the [IPC Toolkit](https://ipctk.xyz/tutorials/getting_started.html#continuous-collision-detection). Use separate vertex patches so a sleeve crossing the wearer's torso cannot count as a touch. Stop interpreting continuous motion from an intersecting start. Report screening mismatches and the minimum observed gap. Keep the warning until motion between samples, surface shape and hand control can be justified.

Use IPC's default [Tight Inclusion](https://continuous-collision-detection.github.io/tight_inclusion/) method and compare Additive CCD, which uses a safety margin. The authors compare edge and face queries on moving triangles. Tight Inclusion is conservative for linear vertex motion and can flag near misses. Neither approach measures human hands or resolves curved trajectories. The live method tests a segment against the **end** pose of a skinned athlete and encloses the disc in a sphere. It can overstate plate extent and cannot exclude a sweep of the arm through the disc. No catch or block can be inferred solely from these checks.

## Moving contact follow-up

The full [airborne table](airborne-slices.csv) raises 96 player contact warnings after the opening tick and 56 possible disc touches. Check **all 152** with the same two IPC methods and endpoint comparison. Replay the original start, launch, response and step size through the original time limit, using the reported player numbers only to select surfaces for inspection. Verify the stop, time and participants before interpreting the capture. An earlier warning in either continuous method puts that interval under review. Test whether a continuous warning precedes an intervening decision, a scored sample or a later game response. Withhold any affected comparison. These selected cases cannot rule out missed contact in unflagged plays.

## Endpoint and motion results

The [25 initial pairs and 12 O6 runs](body-clearance.csv) have 520 sampled pairs of surfaces. Three Mesh BVH and IPC agree on every endpoint. At entry, 12 pairs fail both the circle and surface checks, four fail just the circle check, three fail just the surface check and six pass both.

- At clip 5 frames 21, 22 and 23, the D8 and O14 circles have **17.4, 7.6 and 23.7 mm** clearance. Yet the simulated legs overlap. At frame 21 the first mesh contributes 59 triangles near D8’s right shin and thigh against O14’s left leg. [The two-player test](../play/airborne.test.js) stops at zero with no decisions.
- At clip 5 frame 20 and clip 2 frames 143, 144 and 146 the circles overlap but the posed surfaces have 54–71 mm clearance. The assumed heading, gearing of the stride and shapes are insufficient to clear them.
- Check left at clip 5 frame 66, backhand, produces a left-thumb intersection at tick 37/120 or 73/240, after two reach requests. The forehand is a near miss at the sampled endpoints. Both frame 67 launches also stop without an endpoint intersection. At frame 68, both launches intersect the head at tick 16/120 or 31/240, with no reach request. The forehand also crosses triangles near the left clavicle and upper arm. Bone names describe the main skinning influences, not anatomical measurements.

The [152 moving warnings](body-moving.csv) add **8,081** endpoint comparisons.
Three Mesh BVH and IPC agree on every endpoint. Of 96 player warnings, 64 have
overlapping surfaces at the stop and 32 stop on circle clearance. Of 56 disc
warnings, 26 have overlapping surfaces at the stop. Each other case remains
unresolved. No warning establishes a catch.

Additive CCD alone warns one tick early in 27 cases. These occur at frame
24 (eight), frame 66 (three) and frame 124 (sixteen). The measured gaps
at those samples range from 0.11 to 0.95 cm. Withhold the warning interval.
Empty continuous columns mark the opening or time after the first warning.
No scored sample falls in those intervals. The tests verify that the two
tables match on the opening, participants, policy and stop time.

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
