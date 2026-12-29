# Does a small marker offset change this measured throw?

## Decision before the forecast

Use the [UTAFrisbee capture](optitrack.md) and its eight existing starting interpretations. Keep the same fitting windows, 24 later observations, methods and tolerances. Do not fit any disc property or select a centre using the late error. Check the velocity components, RMS and largest position error, vertical miss at frame 202, disc normal and the ordering of the two aerodynamic engines. Check the game again at twice its physics rate. Compare with gravity on position only. Test orientation about the plate normal independently.

The [OptiTrack reference](https://docs.optitrack.com/v3.1/motive/rigid-body-tracking) describes a configurable rigid body pivot. The [recording](https://github.com/woroko/UTAFrisbee/blob/3b5ea0a9b27f43a9d49da8951b2140e2470e9a4f/Assets/FrisbeeAssets/HyvaHeitto.csv) puts that point at the centroid of three model markers. Their distances from it differ. The [authors](https://github.com/woroko/UTAFrisbee/tree/3b5ea0a9b27f43a9d49da8951b2140e2470e9a4f) don't give a disc centre in these coordinates. Check one specific uncertainty with [OpenCV’s minimum enclosing circle](https://docs.opencv.org/4.x/d3/dc0/group__imgproc__shape.html). At frame 159 all three markers lie on its boundary within 0.2 mm. Its centre is about 15 mm from the centroid. This is a ring of markers inside the rim.

1. Retain the original centroid.
2. Assume equal marker distances to the disc axis. Take the centre of the ring in the marker plane. Rotate the same local offset into the lab at every measured pose before estimating velocity and scoring.
3. Check an equal shift in the opposite direction to separate the scale from the sign. Both alternatives leave the unknown height of the marker plane relative to the mass centre unresolved.

These are sensitivity tests of one trajectory. Withhold any comparison that changes with the assumed marker location. None can identify the true centre or certify a regulation disc. Do not infer material spin phase from the attitude of a model that integrates spin separately.

## How much the centre matters

Open [Measured throw](../Play.html#flight), choose the lab recording and change **Assumed disc centre**. Each choice rotates a different measured point through the same seven launch frames and 24 later measurements. Compare the CSV for the same model and fit. The viewer uses the marker-plane normal. The [full results](marker-origin.csv) include the alternative normal from the resting disc.

The three marker distances give a circle of radius 64.5 mm. Its centre is 15.15 mm from the recorded pivot. Rotation of that offset changes the estimated velocity vector by **0.38–0.51 m/s**. A similar total speed can conceal a large difference in direction. For frame 165 with the quadratic fit, the game starts at 7.19 m/s with the recorded pivot and 7.20 m/s with the assumed ring centre. The velocity vectors differ by 0.51 m/s.

| Assumed point | Game RMS | TDisc RMS | Gravity RMS | Game height error at 202 | Game vs TDisc on position |
|---|---:|---:|---:|---:|---:|
| Recorded pivot | 13.4 cm | 14.6 cm | 13.4 cm | 16–29 cm high | 8/8 closer |
| Equal marker radii | 10.5 cm | 11.7 cm | 9.5 cm | 14–24 cm high | 8/8 closer |
| Opposite offset | 20.6 cm | 21.6 cm | 21.0 cm | 13–37 cm high | 6/8 closer |

The RMS columns show medians over eight initial interpretations of one throw. Position ordering changes in two comparisons. No model stays within the 13.5 cm scale from the [original test](optitrack.md) at all scored frames. None would pass at the game radius of 13.65 cm either. Doubling the game rate changes position RMS by less than 0.001 mm. The game normal error stays near 6.2° in all three groups. These data do not identify the best model or a new physical centre. Keep the reported pivot as the reference.

## Check on the spin axis

For four starts from the [heading test](flight-heading.md) rotate only the body axes around the disc normal by 45°, 90° and 180°, expressing the same angular velocity in the rotated frame. Keep all other inputs the same. The [48 phase trials](marker-phase.csv) differ by less than 10⁻⁸ m in position and 10⁻⁶ degrees in normal, including the position-only gravity control. This checks the initial coordinate convention. It cannot establish whether the material markers are predicted at the correct angle.

Use the [original environments and input](optitrack.md) and OpenCV 5.1.0. Run `python marker_origin.py`, `python flight_lab.py`, `python -m pytest -q test_marker_origin.py test_optitrack.py`, `node --test play/flight-lab.test.js` and `npm run build`.

[Check the isolated pose on frame 197](marker-gaps.md) across the same centre assumptions. All eight missing poses stay unscored.
