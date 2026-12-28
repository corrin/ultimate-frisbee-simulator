# Running arms on the passing lane

[Watch O9](lane-O9-side.mp4) or open [Play.html](../Play.html), select O9 and Stride view, then drag to orbit. Save video exports the selected play from its start at half speed. The [player renderer](../play/bodycam.js) draws the same cached poses to the same canvas. [Mediabunny 1.66.8](https://mediabunny.dev/guide/media-sources) encodes those frames at 960 x 540 and 30 fps. Chrome produced 109 frames. The WebM fallback for browsers without AVC has not been tested.

## Decision

Keep the current animator as the baseline. Its running arms fail a first comparison. At 4 to under 5 m/s the fifth percentile of elbow bend from straight is 16.6 degrees across 128 simulated arm samples. The six recordings individually range from 39.3 to 87.1 degrees at that speed. Even with a similar median, the simulation repeatedly straightens arms much further. Only four recorded arm samples reach 7 m/s. Withhold top-speed conclusions.

The [measurements](arms.csv) cover both arms of the six non-throwing offensive players in the default lane, sampled at 60 Hz. The reference contains 90,684 arm samples from four people across six sequences in [Ubisoft LAFAN1](https://github.com/ubisoft/ubisoft-laforge-animation-dataset/tree/94084601bacdf9cc3764b5c73daaeccae6035fac). These are repeated observations. Speed is the lower edge of each 1 m/s band. The recorded estimate uses successive horizontal hip positions in centimetres at the BVH clock. The lane uses motor speed. Hip sway, acceleration, turns and differing tasks limit the comparison.

## Transfer test

[UPF's retargeter](https://github.com/upf-gti/retargeting-threejs/tree/82f1b8218813547224dd96df1638c950d241824d) aligns both skeletons with its T-pose helper. Three.js plays the source and transferred rotations at identical recording times on the O9 rig. In every recording and speed band the 95th percentile absolute elbow error is below 0.001 degree. Upper arm angle to the downward neck-to-hips axis differs by up to 8.41 degrees at p95. Both angles ignore global translation. These checks establish neither wrist orientation nor foot or root accuracy.

The six recordings stay outside simulation. [Motion Matching Playground](https://github.com/OrpanAp/Motion-Matching-Playground/tree/c462a66ab998540059b8dca267a007d3f3098b55) bundles its matcher with a separate interactive controller and changes playback rate and steering. [KangEngine](https://gudegi.github.io/KangEngine/guide/animation/MOTION_MATCHING.html) documents approximate kinematic trajectories without foot locking in its matching example. Neither has passed a lane trial. A challenger must follow the existing player clock and preserve the pivot, throw, simulated path and support contacts. A prerecorded sprint cannot decide when an Ultimate player cuts or reaches. Arm collisions remain unmodelled.

## Reproduce

Use the [lane setup](../play/README.md) and Node 24. Keep external source and recordings under the ignored upstream directory. The comparison only needs the run and sprint BVHs.

~~~sh
git clone https://github.com/upf-gti/retargeting-threejs.git upstream/retarget
git -C upstream/retarget checkout --detach 82f1b8218813547224dd96df1638c950d241824d
curl -fL https://media.githubusercontent.com/media/ubisoft/ubisoft-laforge-animation-dataset/94084601bacdf9cc3764b5c73daaeccae6035fac/lafan1/lafan1.zip -o upstream/lafan1.zip
python -m zipfile -e upstream/lafan1.zip upstream/lafan1
npm run arms
~~~

The downloaded archive SHA-256 is `ea918082b500a5d158e9d3aa39039df04cd42e25f5c02fe8f7e88e8e9365a977`.
