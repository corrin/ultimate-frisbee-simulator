# Does a small marker offset change this measured throw?

## Decision before the forecast

Use the [UTAFrisbee capture](optitrack.md) and its eight existing starting interpretations. Keep the same fitting windows, 24 later observations, methods and tolerances. Do not fit any disc property or select a centre using the late error. Check the velocity components, RMS and largest position error, vertical miss at frame 202, disc normal and the ordering of the two aerodynamic engines. Check the game again at twice its physics rate. Compare with gravity on position only. Test orientation about the plate normal independently.

The [OptiTrack reference](https://docs.optitrack.com/v3.1/motive/rigid-body-tracking) describes a configurable rigid body pivot. The [recording](https://github.com/woroko/UTAFrisbee/blob/3b5ea0a9b27f43a9d49da8951b2140e2470e9a4f/Assets/FrisbeeAssets/HyvaHeitto.csv) puts that point at the centroid of three model markers. Their distances from it differ. The [authors](https://github.com/woroko/UTAFrisbee/tree/3b5ea0a9b27f43a9d49da8951b2140e2470e9a4f) don't give a disc centre in these coordinates. Check one specific uncertainty with [OpenCV’s minimum enclosing circle](https://docs.opencv.org/4.x/d3/dc0/group__imgproc__shape.html). At frame 159 all three markers lie on its boundary within 0.2 mm. Its centre is about 15 mm from the centroid. This is a ring of markers inside the rim.

1. Retain the original centroid.
2. Assume equal marker distances to the disc axis. Take the centre of the ring in the marker plane. Rotate the same local offset into the lab at every measured pose before estimating velocity and scoring.
3. Check an equal shift in the opposite direction to separate the scale from the sign. Both alternatives leave the unknown height of the marker plane relative to the mass centre unresolved.

These are sensitivity tests of one trajectory. Withhold any comparison that changes with the assumed marker location. None can identify the true centre or certify a regulation disc. Do not infer material spin phase from the attitude of a model that integrates spin separately.
