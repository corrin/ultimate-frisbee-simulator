# Running arms on the passing lane

[Watch before and after](stride-comparison.mp4). [Watch O9](lane-O9-side.mp4) or open [Play.html](../Play.html), select O9 and Stride view, then drag to orbit. Save video exports the selected play from its start at half speed. The [player renderer](../play/bodycam.js) draws the same cached poses to the same canvas. [Mediabunny 1.66.8](https://mediabunny.dev/guide/media-sources) encodes those frames at 960 x 540 and 30 fps. Chrome produced 109 frames. The WebM fallback for browsers without AVC has not been tested.

## Decision

Use one running pose in the player and video. The lane animator supplies the shoulders and stride clock. Its pose mask blends in recorded elbow bends by its own normalized speed. The display layer skips the thrower, anchors, marks, reaches, free bodies and mismatched foot parity. A hard plant can reset the feet's lead side independently of the torso.

The original animation overextends the elbows. At 4 to under 5 m/s the fifth percentile of elbow bend from straight is 16.6 degrees across 128 simulated arm samples. The six recordings individually range from 39.3 to 87.1 degrees at that speed. Even with a similar median, the simulation repeatedly straightens arms much further. Only four recorded arm samples reach 7 m/s. Withhold top-speed conclusions.

The [measurements](arms.csv) cover both arms of the six non-throwing offensive players in the default lane, sampled at 60 Hz. The reference contains 90,684 arm samples from four people across six sequences in [Ubisoft LAFAN1](https://github.com/ubisoft/ubisoft-laforge-animation-dataset/tree/94084601bacdf9cc3764b5c73daaeccae6035fac). These are repeated observations. Speed is the lower edge of each 1 m/s band. The recorded estimate uses successive horizontal hip positions in centimetres at the BVH clock. The lane uses motor speed. Hip sway, acceleration, turns and differing tasks limit the comparison.

## Running comparison

The elbow angles come from Ubisoft LAFAN1 by Harvey et al., `sprint1_subject2`. The dataset's `quat_fk` and `extract_feet_contacts` on joints [3,4] and [7,8] give left, right and left contact starts at zero-based frames 3698, 3708 and 3718, counting foot or toe contact. The [clip builder](../play/stride-clip.js) samples the retargeted angles relative to O9's bind pose at 30 Hz, repeats the first sample at the loop boundary and stores the two tracks in normalized stride time. No player coordinates come from the clip.

At 4 to under 5 m/s, compare the 5th, 50th and 95th percentiles against each of the five other sequences. Average the 15 absolute differences equally. One sequence shares the source performer. These clips informed development.

| Render | p05 | Median | p95 | Mean absolute difference |
|---|---:|---:|---:|---:|
| Original | 16.6 | 78.4 | 114.8 | 21.7 degrees |
| Full elbow replacement | 70.5 | 96.4 | 133.5 | 16.5 degrees |
| Speed blend | 58.6 | 84.6 | 119.2 | 12.5 degrees |

The blend wins in every 1 m/s band from 1 to under 6 m/s. Below 1 m/s direct replacement scores better but imposes sprint bends on slow steps. Copying the whole arm without matching its parent pose sent the hands overhead in the side view. Reject that transfer.

All 109 lane frames preserve the disc, all 14 player paths, hips, support labels and local bone rotations outside running forearms. This tests display isolation. See the [stop comparison](#stop-comparison) for the separate idle transition. The comparison cannot validate hand trajectories, cuts, stops, throws or physical reach.

## Transfer test

[UPF's retargeter](https://github.com/upf-gti/retargeting-threejs/tree/82f1b8218813547224dd96df1638c950d241824d) aligns both skeletons with its T-pose helper. Three.js plays the source and transferred rotations at identical recording times on the O9 rig. In every recording and speed band the 95th percentile absolute elbow error is below 0.001 degree. Upper arm angle to the downward neck-to-hips axis differs by up to 8.41 degrees at p95. Both angles ignore global translation. These checks establish neither wrist orientation nor foot or root accuracy.

Only two elbow tracks enter rendering. [Motion Matching Playground](https://github.com/OrpanAp/Motion-Matching-Playground/tree/c462a66ab998540059b8dca267a007d3f3098b55) bundles its matcher with a separate interactive controller and changes playback rate and steering. [KangEngine](https://gudegi.github.io/KangEngine/guide/animation/MOTION_MATCHING.html) documents approximate kinematic trajectories without foot locking in its matching example. The [lane trial](#matching-the-passing-lane) rejects all three KangEngine settings tested. A challenger must follow the existing player clock and preserve the pivot, throw, simulated path and support contacts. A prerecorded sprint cannot decide when an Ultimate player cuts or reaches. Arm collisions remain unmodelled.

## Reproduce

Use the [lane setup](../play/README.md) and Node 24. Keep external source and recordings under the ignored upstream directory. The comparison only needs the run and sprint BVHs.

~~~sh
git clone https://github.com/upf-gti/retargeting-threejs.git upstream/retarget
git -C upstream/retarget checkout --detach 82f1b8218813547224dd96df1638c950d241824d
curl -fL https://media.githubusercontent.com/media/ubisoft/ubisoft-laforge-animation-dataset/94084601bacdf9cc3764b5c73daaeccae6035fac/lafan1/lafan1.zip -o upstream/lafan1.zip
python -m zipfile -e upstream/lafan1.zip upstream/lafan1
npm run stride
npm run arms
~~~

The downloaded archive SHA-256 is `ea918082b500a5d158e9d3aa39039df04cd42e25f5c02fe8f7e88e8e9365a977`.

## Matching the passing lane

**Reject the three challengers.** Even the best positional result increases mean player error by 1.14 m. The captured arms bend more, but their stride often conflicts with the existing player's supporting foot. Keep the single live renderer and withhold any claims about a block or catch.

| Replay query | Mean path p95 (m) | Players with lower error than live | Players drifting over 0.5 m | Elbow p05 | Opposite foot / comparable |
|---|---:|---:|---:|---:|---:|
| Live disc | 2.234 | | | 16.6 degrees | |
| KangEngine spring | 3.659 | 3/13 | 12/13 | 44.3 degrees | 151/390 |
| KangEngine constant | 3.371 | 4/13 | 12/13 | 57.2 degrees | 151/336 |
| Constant goal with lane hips and toes | 5.415 | 0/13 | 13/13 | 87.0 degrees | 129/222 |

[Inputs and results](matched-lane.csv) cover 13 off-disc players in the default passage at 60 Hz, 109 samples each. O7 stays out of the running test. The [published example](https://github.com/gudegi/KangEngine/blob/b8d05607a560032ccfaa627f40d4c5b638553b5d/python/examples/animation/motion_matching_lafan.py) builds six mirrored and original clips, 58,902 candidate frames and 27 features from a single actor. The first query uses its trajectory spring. The second uses the controller's constant-velocity goal. The third passes the live rig's pelvis and toe positions and their backward differences to the external pose interface. The last query expresses the same constant velocity goal relative to the lane player's heading. Each trial starts with the package default pose and uses its native search, transition smoothing and root placement.

Only current simulation feedback drives the matcher. The [scoring test](../play/matched-lane.test.js) places each displacement at the recorded start for comparison with the 19 UFA positions, computes each player's p95 error, then averages across players. Drift compares playback to the simulated path at 60 Hz using the same origin. Neither path is corrected. These results measure animation compatibility on a single passage. They cannot rank autonomous policies.

Elbow p05 uses the same 128 offensive arm samples selected by live speed from 4 to under 5 m/s. A matched clip can itself be moving slower. One of the six reference recordings shares the source performance with the matcher, so this is a development screen. Of 816 live plant samples after the first frame, count a side comparison only if KangEngine's FootContactModule detects exactly one toe down. The detectors use different criteria. Disagreements block direct arm substitution without establishing which detector is right. No test here resolves sprinting, defensive shuffles or hand contact across a full game.

### Reproduce the challenger

Use Node 24 for the same lane input as the offline replay. Use Linux x86-64 with glibc 2.39 and Python 3.12 for the published wheel. The trial used KangEngine 0.3.0, NumPy 2.5.5, SciPy 1.18.1 and Torch 2.14.1. Keep dependencies outside the main Python environment. The wheel pulls large GPU packages even for the headless benchmark. Use the matching v0.3.0 example checkout and a fresh upstream cache.

Place the three files from [LAFAN1 re-solved](https://github.com/orangeduck/lafan1-resolved/tree/491c8fc7306c7506135428c82d92c09aab734a8a) directly in `upstream/lafan-resolved`. The original 30 Hz archive has different names, channels and bone offsets.

| File | SHA-256 |
|---|---|
| pushAndStumble1_subject5.bvh | fd1912a0257c2fc4e55c2c698c16fa046dedf99a65c00af7a0bec142ac7d2647 |
| run1_subject5.bvh | 1cff2c854ad8165d6f9ed8443188ad6bd0c62614f7f09a524563e643f44ececd |
| walk1_subject5.bvh | 8218b0be102fe6e25e3ed0921e033e4ed6329313356e6ebb8514e5dc99c7651b |

~~~sh
git clone --branch v0.3.0 --depth 1 https://github.com/gudegi/KangEngine.git upstream/kang
uv venv --python 3.12 upstream/kang-env
uv pip install --python upstream/kang-env/bin/python 'kangengine[motion-matching]==0.3.0' numpy==2.5.5 scipy==1.18.1 torch==2.14.1
node play/lane-motion.js > upstream/lane-motion.json
PYTHONPATH=upstream/kang/python/examples/animation upstream/kang-env/bin/python play/match_lane.py < upstream/lane-motion.json
node --test play/matched-lane.test.js
~~~

## O11 stop

![O11 in four consecutive frames, read across each row](O11-stop.png)

Run `node play/check-stop.js` after the [lane setup](../play/README.md). The image shows ticks 39 through 42 of the full lane. The far arm swings into view between 40 and 41. The original failure occurs on consecutive idle ticks before release. Each tick lasts 1/60 second.

| Players | Ending tick | Speed change (m/s) | Root travel | Right hand travel |
|---|---:|---|---:|---:|
| O7 and O11 | 43 | 0.364 to 0.344 | 5.8 mm | 485.5 mm |
| All 14 | 41 | 0.367 to 0.347 | 13.7 mm | 468.0 mm |

With stop blending disabled, the upstream and stride renders give identical results. The minimal case retains the pivot and O11 from passage 2_10 at frame 130, O11's rig seed 351 and just the jog to (47.5, 31). No defender or release is needed. At both transitions the upstream [arm preset](https://github.com/corrin/disc/blob/eddbffef66be01c21e28a91253151da7a19115e6/src/entities/anim/Gaits.ts#L1011) and [spine mode](https://github.com/corrin/disc/blob/eddbffef66be01c21e28a91253151da7a19115e6/src/entities/anim/Gaits.ts#L509) switch at 0.35 m/s. The experiment does not isolate their individual contributions.

Keep stop-dependent reach, catch and block evaluations blocked. Compare replacement candidates on both cases, check the adjacent frames for a displaced jump and rerun the running comparison. These failure measurements are not allowable limits.

## Stop comparison

[Watch O11 before and after](stop-comparison.mp4). Watch the far hand at 1.37 s in the half-speed video. The upstream [preset discontinuity](https://github.com/gsiener/disc/issues/68) remains open. The player uses [Organic 0.1.5](https://www.npmjs.com/package/@hackbuild/organic/v/0.1.5) with Three.js 0.186.1. Its PoseInertializer carries the outgoing arm rotations and velocity across the switch using the package example's 0.15 s half-life. Only the rendered arm bones of an unoccupied off-disc player in idle are eligible. The WebAssembly module loads from the bundled page.

Run `node play/check-stop.js`. Compare the maximum right hand travel per tick from O11's return to idle through the end of each play. Both maxima remain at the original tick. The shoulder experiment omits forearms and hands from the package bone list.

| Players | Stride baseline | Shoulders only | Whole arm |
|---|---:|---:|---:|
| 2 | 485.5 mm | 145.6 mm | 59.6 mm |
| 14 | 468.0 mm | 126.2 mm | 85.0 mm |

Use the whole arm for display. Shoulders alone leave the elbow snap visible in the joint measurements. Applying the blend on acceleration too moved a jump to the first jogging frame (player 13's right hand went from 65 to 263 mm). Keep startup unchanged. O11's peak before the stop remains 111 mm in both plays. The full lane test compares all 109 frames including the disc and thrower. Only idle arm rotations change relative to the stride baseline.

The five-clip elbow comparison is unchanged at speeds of 1 m/s and above. Below 1 m/s, mean percentile error worsens from 25.0 to 26.6 degrees. The clips do not identify the same stopping action. The smaller jump is a continuity improvement only. Startup, rapid restarts, physical reach and contact remain unverified.

## First stride

Keep the stop-only renderer. The [startup experiment](https://github.com/corrin/ultimate-frisbee-simulator/tree/96d8577a22d51eddc4f3b5b527fc57f28e6c00fc) continues Organic's shoulder transition through the first jogging frame while leaving the elbow on the stride clock. It makes the hands move more smoothly but reduces upper arm lift at low speeds.

| Measure | Stop only | Shoulder carry |
|---|---:|---:|
| Median peak travel per tick | 249.6 mm | 157.4 mm |
| Largest peak | 329.2 mm | 299.5 mm |
| Median upper arm lift at 1 to under 2 m/s | 16.0 degrees | 11.1 degrees |
| Mean absolute lift discrepancy in that band | 12.1 degrees | 17.0 degrees |
| Mean absolute lift discrepancy at 2 to under 3 m/s | 6.9 degrees | 8.3 degrees |

Run `npm run arms` for the current results. For the trial use `node play/check-stop.js` at the linked commit and compare its [arm measurements](https://github.com/corrin/ultimate-frisbee-simulator/blob/96d8577a22d51eddc4f3b5b527fc57f28e6c00fc/reports/arms.csv). Take each of 26 off-disc hands' largest world-space movement between consecutive 60 Hz frames through 0.5 seconds. The lift comparison uses all six offensive cutters over the full play, averaging absolute differences from each of the five non-source clip medians. The reference clips cover many actions, so this screen cannot validate a specific start. Require a candidate to preserve the observed arm swing as well as reducing discontinuities.
