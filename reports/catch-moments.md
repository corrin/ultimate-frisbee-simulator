# What do the hands do before a catch?

[Receiving drill](../Play.html#catches) · [Arm orders and limits](catches.md) · [Two-camera check on O9](reception.md)

The low finish in **g08 c04** looks like a stretch in a still. Look two frames earlier. The player in red has one hand above the disc and the other below it. Both arms move down as they come together. Calling a scoop from the final height alone would miss that clap.

## How much do the wrists move?

The table gives the **gap between the projected wrists** in apparent centimetres. It uses the simulated disc's 27.3 cm diameter as a local scale. Each range covers two pose estimators and three crops per frame. A single view cannot measure depth. Perspective, motion blur, foreshortening and errors in the marked diameter affect these numbers. They cannot certify a 3D wrist gap, individual fingers or a speed.

| UCF101 clip | Observation | Earlier frame | Earlier gap | At the label |
|---|---|---|---:|---:|
| g08 c04 | Clap moving down | −2 | 20.2–22.2 | 5.1–6.0 |
| g10 c06 | Clap near the chest | −1 | 14.7–15.9 | 5.4–8.2 |
| g19 c06 | Both hands overhead | −2 | 26.8–27.6 | 14.1–16.4 |
| g22 c05 | Contested overhead | −2 | Unreliable | 22.9–24.6 |
| g05 c05 | Wide grab | −1 | 92.5–99.2 | 83.7–101.9 |
| g10 c05 | Reaching back | −1 | 58.4–60.8 | 83.3–89.4 |
| g20 c04 | Contested stretch | −1 | 78.8–84.0 | 89.7–91.4 |

* On both claps, both models put the wrists on opposite sides of the disc height in all three earlier crops. Every completion estimate has a smaller projected wrist gap than every earlier estimate of that catch. The largest error against a manually marked wrist on these four images is 8.7 cm at disc scale. Treat the **direction of closure** as evidence. The exact end gap is uncertain.
* Both high catches show wrists below the disc at the label. The hands can reach up to a rim while the wrists remain below it. In g22 c05 another player overlaps the receiver. Two frames early, shifting the crop left puts the worst wrist 35.4 cm from its mark with RTMW and 62.4 cm with ViTPose++. Keep the failure. Reject this frame as a target.
* The single-hand cases show a very different arm spread. In g05 c05 and g20 c04 only the reaching wrist is marked. The other wrist is inferred at or beyond the edge of the frame or behind another body. The two unscored clips show a layout (g08 c02) and a low reach (g20 c06). Hand identity or plate scale is unclear.

These are nine examples chosen by visibility and type after reviewing the labels. They cannot estimate the frequency of a catch style. The film of the clap motivates a closing action in the drill. The plate in that drill is on a separate recorded Ultimate pass.

## Where the timing comes from

[UCF101](https://www.crcv.ucf.edu/research/data-sets/ucf101/) groups clips from related sources. [Heidarivincheh, Mirmehdi and Damen, BMVC 2018](https://arxiv.org/abs/1805.06749) provide [completion annotations](https://github.com/FarnooshHeidari/CompletionDetection). Their Frisbee event means the disc has been secured. First contact may occur earlier. The script takes frame numbers as one-based. The event and an adjacent image should be viewed together, especially if the indexing convention changes.

All 125 Frisbee entries have positive labels. The mirror also has g24 c01, which has no such label. The [clock audit](catch-clock.csv) checks the six frames ending at each label in the 25 fps files. FFmpeg 8.1.1 `mpdecimate` flags at least one likely repeat on 11 of 125 clips, all from groups 8 and 19. Each label survives. The frame immediately before it is flagged in seven clips. A repeated frame cannot establish zero velocity. Slow motion, camera changes and timing differences also preclude treating this as capture at a known physical rate.

## Reproduce

[Manual observations](../examples/catch-moments.json) store the crop, disc centre, apparent diameter and visible wrists in source coordinates. Only the crops go to the pose models. [RTMW](catch-rtmw.csv) and [ViTPose++](catch-vitpose.csv) share the [O9 observer implementations and exact weights](../reception_keypoints.py). Match one or two visible wrists to different pose estimates by minimum total projected distance using SciPy. This check allows a left/right swap. It cannot establish anatomical side. Compare the [84 measurements](catch-moments.csv), including the poor fits.

Use the original UCF101 `.avi` files or the [file mirror](https://huggingface.co/datasets/sumith2425/UCF101/tree/1112f14679d5c678584b59ed86fc93a3dd6f52d4) for the 125 named recordings. The annotation file is `UCF101_completion_moment_annotations.txt` (Git blob `4556a14c3dc8131225c17cf4d260e7947dbdcb91`). Keep footage and annotations outside the repository. The two model runs use the [same environments as O9](reception.md). The clock and review run in the main environment. Substitute the relevant paths.

```sh
python catch_moments.py clock --annotations "$labels" --clips "$clips"
python catch_moments.py rtmw --annotations "$labels" --clips "$clips" --weights "$rtmw"
python catch_moments.py vitpose --annotations "$labels" --clips "$clips" --weights "$vitpose"
python catch_moments.py review
python -m pytest -q test_catch_moments.py
```

## Review the clips locally

With the [simulator checkout](../SETUP.md) and the two original inputs above, run

```sh
npm run build:catches
python catch_moments.py local --annotations "$labels" --clips "$clips"
```

Open `artifacts/Catch-film.html`. The 117 frames and 80 wrist marks stay in that private file. Select a recorded example and scrub from eight frames before the completion label to four frames after it. The label locates an annotated completion in the footage. The drill follows a separate throw and stops at its own first warning. Linking the clocks is for viewing technique. Timing comparisons between those two throws would be invalid.
