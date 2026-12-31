# The throwing wrist slows before the release cue

**The animated swing cannot validate the launch.** In [Throwing motion](../Play.html#swing) choose the square backhand and compare **Wrist peak** with **O6 cue**. The right wrist reaches 15.18 m/s but moves only about 0.08 mm in the final 8.3 ms. The elbow has already stopped extending. The [attached disc](handoff.md) also fails to acquire the commanded exit velocity. Keep the flight experiments that start with an assumed or observed disc state separate from throw execution, possession and tactical comparisons.

All 84 animated samples in the [wrist table](swings.csv) have a release block. The first reason is [hand penetration](grip.md) in 36, travel in 18, the animated pivot in 18 and a [carry transition](carry.md) in 12. The other six samples measure the two recordings at three smoothing windows. The [704 registered windups](registered-windup.csv) all fail the hand test. These cases reuse the same players across settings.

## Which measurements decide this?

For a physical throw we need the movement and orientation of a held disc, hand and throwing arm through a measured loss of contact. Check whether the arm still extends, whether wrist speed falls away and whether a planted support survives the throw. A trial without a tracked release can show what a swing looks like but cannot establish an exit speed. None of these sources measures the O6 player's actual grip.

| Right-handed release | Measured elbow flexion | Simulated O6 | What differs |
|---|---:|---:|---|
| Backhand, Hummel | 57° | 31.86° | Seven throws by one experienced man, mean disc speed 12.7 m/s |
| Forehand, Sasakawa | 36.2° ± 6.5° | 49.02° | Longest throw from ten attempts per skilled participant |
| Same forehand protocol, untrained | 42.3° ± 14.5° | 49.02° | Different population and task |

[Hummel, sections 4.3–4.4 and Table 4-3](https://morleyfielddgc.wordpress.com/wp-content/uploads/2009/04/hummelthesis.pdf#page=74) used four 180 Hz cameras, a 175 g UltraStar, a visually selected release frame and a 10 Hz Butterworth filter on marker positions. The fitted elbow extends at 431°/s at release. [Sasakawa, chapter 4, Figure 4-3 and Table 4-1](https://chukyo-u.repo.nii.ac.jp/record/17161/files/05-03_%E7%AC%B9%E5%B7%9D%E6%85%B6_%E5%8D%9A%E5%A3%AB%E8%AB%96%E6%96%87.pdf#page=58) used two 250 Hz cameras for indoor throws of a 175 g UltraStar without an approach. The groups had ten and seven right-handed men respectively. Report flexion as a positive magnitude. Our upper arm starts at a skeleton shoulder joint, a proxy for the acromion. The simulated angle is between the shoulder-to-elbow and elbow-to-wrist vectors. These differences give evidence against treating the keyed motion as generally representative. They give no hard limit on a particular thrower.

A possible substitute, the [Valero lab five-degree-of-freedom example](https://valerolab.org/book_chapters/ch6.html), uses a simplified arm. Its [paper, section 4](https://valerolab.org/Papers/2015_JOB_Valero-Cuevas.pdf#page=4) explores muscle parameter sensitivity. The example labels posture 64 as release but highlights the 29th pose from 35, which is posture 63. The code uses 3.8 ms between postures and the paper describes 10 ms. [Check both labels at both rates](backhand-release.csv) using the authors' angles and a centred difference. Both yield increasing elbow flexion (+71 to +265°/s) and increasing wrist flexion. In Hummel's measurements both joints extend. No change in a positive time scale can resolve the disagreement. Exclude this example as a source of measured release timing or a replacement motor.

## Two independent motion captures

The CMU index identifies [79_92](https://github.com/una-dinosauria/cmu-mocap/blob/09a07f54f3bbb58797325f009282d0b2048a2871/cmu-mocap-index-text.txt#L1367) and [124_09](https://github.com/una-dinosauria/cmu-mocap/blob/09a07f54f3bbb58797325f009282d0b2048a2871/cmu-mocap-index-text.txt#L2314) as Frisbee motions. The labels leave the throw type, handedness, presence of a disc and release time unknown. These may be mimed actions. Take the fastest right wrist interval in each full recording. A watchable comparison aligns those peaks without declaring a release.

| Motion | Right peak (m/s) | Wrist relative to shoulder peak (m/s) | Left peak (m/s) | Right peak / arm length (1/s) |
|---|---:|---:|---:|---:|
| CMU 79_92, frame 394 | 7.57 | 7.07 | 3.58 | 16.36 |
| CMU 124_09, frame 1409 | 3.09 | 2.73 | 1.82 | 6.41 |
| O6 square forehand | 10.00 | 10.07 | 8.43 | 15.96 |
| O6 square backhand | 15.18 | 11.22 | 14.92 | 24.22 |

Use [Three.js BVHLoader](https://threejs.org/docs/pages/BVHLoader.html) and AnimationMixer at the source timestamps. [Hahne's 2010 conversion](https://github.com/una-dinosauria/cmu-mocap/blob/09a07f54f3bbb58797325f009282d0b2048a2871/READMEFIRST.txt) adds a synthetic pose at zero. Skip it and use RightHand as the wrist. The [CMU length scale](https://mocap.cs.cmu.edu/faqs.php) of 0.0254/0.45 m per unit is an assumption for this conversion. The recorded shoulder to elbow plus elbow to wrist lengths are only 0.463 and 0.482 m compared with O6's 0.627 m. The arm-length column cancels a uniform scale factor.

Use a quadratic [SciPy Savitzky–Golay derivative](https://docs.scipy.org/doc/scipy/reference/generated/scipy.signal.savgol_filter.html) on position, then take speed. Subtract shoulder position before differentiation for the relative column, leaving rotation in the signal. Each column takes its own maximum. The display uses 50 ms (seven samples at 120 Hz), draws the complete centred trace and reports the last single step separately. The [table of 90 cases](swings.csv) also includes 33.3 and 100 ms. Smoothing matters. O6's square forehand ranges from 7.93 to 12.05 m/s and the longest window picks out the windup. The peak search uses complete windows through the cue. An edge peak can be censored. No filtered comparison reaches a player.

## Smallest failures

* [O7 alone](../play/swing-poses.test.js) starts in [clip 10](../examples/lane.json) with a 100 ms windup. Compare 0.05 and 1 power at 120, 240 and 480 Hz for each throw. In all 12 cases the right wrist moves below 0.02 m/s over the final step and the absolute elbow rate falls below 0.01°/s. The previous 50 ms average is about −1,031°/s forehand and −1,374°/s backhand. The [throw layer](https://github.com/corrin/disc/blob/5a1853074076aaf2768f99a95d404efb41d3d00c/src/entities/anim/Upper.ts#L41-L60) ends elbow interpolation at 80% of the 75 ms swing. This leaves a 15 ms pause up to the cue. The wrist joint can stay still as the hand rotates. Compare disc-centre motion separately.
* For [O6 in traffic](../examples/o6-pivot.json), use the retrospective stride start at frame zero, 250 ms of charge, a cue at frame 14 and both throws with eight stance requests. Six requests in each set fail the [pivot check](pivot.md) by drag or animation. The other two have a [discontinuous carry](carry.md). All eight keep the wrist samples for inspection with the throw blocked. The early forehand moves the animated left ankle 0.68 m horizontally relative to the start of the 200 ms interval around the wrist peak. Neither captured motion exceeds 0.02 m for either ankle in its corresponding interval. Different pivot choices or a moving player could explain some displacement. The [interrupted step](release-mark.md) independently invalidates the animated support.
* The separate [stopping fault](https://github.com/gsiener/disc/issues/68) remains open at the tested upstream revision. Solving it alone would leave the throw interpolation and foot checks unresolved.

## Repeat the comparison

Use the [play setup](../play/README.md), Node 24.19.0, Three.js 0.186.1, Python 3.12.14, NumPy 2.5.5 and SciPy 1.18.1. This comparison uses local disc `1a1ab8d64c84db19d4bf86b8ff1811dc5e9e2529` on top of the published fork `5a1853074076aaf2768f99a95d404efb41d3d00c`. Use [the conversion](https://github.com/una-dinosauria/cmu-mocap) at `09a07f54f3bbb58797325f009282d0b2048a2871` under `upstream/cmu-mocap`, with `data/079/79_92.bvh` and `data/124/124_09.bvh`. Put [FiveDOF_Model.mat](https://valerolab.org/Code/FiveDOF_Model.mat) (SHA-256 `fb829605a95617c3c78cce48fcb6fa4759a57b91a852df7f5dd8dd4041a1d556`) in `upstream/valero`. Compare [Lawrence's MATLAB labels](https://valerolab.org/Code/FiveDOF_model_frisbee_throw.m) and [Hagen's Python labels](https://valerolab.org/Code/FiveDOF_model_frisbee_throw.py). The test reads the angles directly via SciPy. There is no trained model in this comparison.

Run `python swings.py`, `python -m pytest -q test_swings.py`, `node --test play/swing-poses.test.js`, then `npm run build`. The [offline samples](swing-poses.json) retain only 61 frames per displayed motion with positions rounded to 0.1 mm. Compute speeds before rounding. Raw captures and research software stay outside this repository.

The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217. The [CMU terms](https://mocap.cs.cmu.edu/) permit research use and prohibit direct resale of the data.
