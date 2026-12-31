# Which wrist is nearer O12’s throw?

[Compare the high rim attempt](../Play.html#pincers) · [Earlier reach](../Play.html#angles) · [Camera calibration and throw order](reception.md)
· [Original UFA footage](https://www.youtube.com/watch?v=Sp59VpBLi4w&t=52s)
· [Sideline camera](https://drive.google.com/file/d/1N6kGO6e_keU5xXKMHF6MioA3kMM7rshT/view)

**First contact is unresolved.** The replay shows the same play from
two cameras, the simulated pose and all 14 players overhead. Use
`artifacts/Review.html#angles` for the local copy with original images.
**Reach** shows a wrist miss before the catch. **Last paired sighting**
lets you change just the white mark on the disc. Turn on **Brighter rim**
and compare the two distances again. The gold disc and simulated wrists
follow one unchanged trial.

## The decision changes on the same photographs

In Q2 clip 2, pass 4, the last distinct disc centres coincide on the
working clock at 1.368033 s, sideline 438 and broadcast 3117. The
three-dimensional distances below are from the wrist to the disc centre.
A hand can reach the nearer edge. These measurements cannot tell us
whether a finger actually touches the rim.

| Field-line calibration | Left | Right | Wrists apart | Closer wrist |
|---|---:|---:|---:|---|
| Manual wrists, wider disc mark | 28.6 cm | 23.1 cm | 21.8 cm | Right by 5.6 cm |
| Same wrists, brighter disc mark | 32.1 cm | 39.9 cm | 21.8 cm | Left by 7.8 cm |
| Earlier reach at 240 Hz | 40.0 cm | 57.9 cm | 50.3 cm | Left by 17.8 cm |
| High rim attempt at 240 Hz | 60.0 cm | 56.6 cm | 39.9 cm | Right by 3.4 cm |

Differences use unrounded distances. Changing the broadcast threshold
from 142 to 165 shifts the estimated centre **22.7 cm**. Its largest
distance to either camera ray is 3.9 cm for the wider mark and 3.2 cm
for the brighter mark. The manual wrist estimates miss each of their own
rays by under 1 cm. The sightlines intersect at about 11°. A small miss
in each view can hide an error along their shared direction. Neither
centre is established as the true centre.

Both choices of pan reference and all three sideline calibrations
preserve the reversal with the same manual marks. The right advantage is
5.0–5.7 cm for the wider region. The left advantage is 7.6–7.9 cm for the
brighter one. This is a sensitivity range for those settings. No
probability of first contact follows from it.

## What does survive the timing check?

In broadcast exposure 3110, at nominal time 1.25125 s, the earlier reach
misses the left wrist sightline by **16.4–32.3 cm** across 36 combinations
of three clock offsets, three lenses, two pan references and two physics rates.
At 3117 the range is 7.7–9.4 cm on the left and 2.6–9.5 cm on the right.
The [high rim trial](reception-hands.csv) gives bigger misses at 3117,
24.6 cm and 10.0 cm on the field-line fit at 240 Hz. The moving hands
clear each other on that run. Their timing still fails. A distance to a
sightline is a lower bound conditional on the mark, camera and shutter.

The [stride comparison](reception-stride-window.csv) repeats alignment
on 25 exposures with 121 offsets from 2234 to 2249. It uses the other
runners to avoid aligning the clock on O9. Median values of the offset
minimising median landmark error are 2241.0 for D1, 2240.875 for O13
and 2240.5 for D14. The extremes differ by 8.34 ms. Keep 2241 as the
working clock and 2240–2242 in the sensitivity check.

An independent [single-track check](reception-single-track.csv) uses the
[published multiview solver](https://github.com/CenekAlbl/mvus/tree/89106fb6e2de4ba0faed10a8be4a298fdae36132)
on both ankles of those three runners with three pose estimators, seed
253 and `p_max=3`. The [method](https://arxiv.org/abs/1704.06843) estimates
the offset from a moving point. Each of our 18 runs finds just 1–11
common samples from 65 broadcast frames. The two D1 ViTPose ankle
clocks differ by 1.92 s. Reject that alignment for this comparison.

The [four pose models](reception.md) all place the right wrist nearer in
the last pair. Across 144 combinations the estimated wrist separations
range from 32.8 to 83.6 cm. Manual separations range from 21.5 to 21.9 cm.
The models share images and crops. Earlier in the jump, the majority
can even change with the clock. At sideline 437, the right wrist is
closer in 144, 34 and 14 of 144 combinations at delays 2240, 2241 and
2242 respectively. Keep each observer distinct.

## Can a pose model settle the question?

[Anipose](https://anipose.readthedocs.io/en/latest/anipose-lib-api.html)
0.8.0 constrains limb lengths across the paired frames. In the centred
ViTPose crop, the apparent shoulder width at 438 changes from 108.6 to
33.5 cm with field lines. The [18 wrist marks](reception-arms.csv) still
have a worst sightline miss of 11.1 cm on that fit and 12.2 cm with the
extra foot observations. They cannot establish the 10 cm target.

The [motion comparison](sky-approaches.csv) keeps 82 trajectories, each
evaluated with both camera fits. The lowest worst wrist miss across
both fits and all 18 marks is 16.6 cm with Kimodo, 19.0 cm with ARDY
SOMA, 18.3 cm with ARDY KimodoRep and 23.5 cm with GEM-X. The inputs
come from the same recording. GEM-X sees the video. The generators
withhold full poses at sideline 434 and 438, and some conditions
include a hip path. These are offline comparisons of motion estimates.
None qualifies as a tested controller or an independent measurement.

The [ARDY implementation](https://github.com/nv-tlabs/ardy/tree/e706e27acc88070918308a10922b8f7174d0825e)
uses the authors’ [motion method](https://arxiv.org/abs/2607.08741)
with [SOMA](https://huggingface.co/nvidia/ARDY-SOMA-RP-30FPS-Horizon60/tree/244215084b22fcd29ab743017330e87411fe168a)
and [KimodoRep](https://huggingface.co/nvidia/ARDY-SOMA-RP-30FPS-KimodoRep-Horizon60/tree/e6c6804fb6b55636ad927145d74959fd46882ccd)
weights. The CPU trial uses Python 3.12.3, Torch 2.15, NumPy 1.26.4,
seed 12648430, two draws, no text prompt and both native and postprocessed
outputs. The Kimodo comparison uses `kimodo-soma-rp-v1.2` at `e1c219c`.
See [the exposure sets](../sky_keyframes.py) and [wrist scoring](../sky_arms.py).
The [480 pincer orders](high-pincers.csv) and [480 grip alternatives](high-hand-orders.csv)
are exploratory results from earlier arm settings. They cannot establish
the behaviour of the checked two-handed team trial.

## What the comparison includes

Use [the wrist marks](../examples/reception-views.json) and
[disc observations](reception-rim.csv). The sideline camera records
30000/1001 frames per second. Match image *n* to broadcast image
*2n + delay*. The [runner clock check](reception-clocks.csv) excludes
O9 and the disc. At delay 2242 the broadcast disc disappears before a
pair with 438. At delay 2240 the corresponding image is 3116.
Only actual same-frame sightings of both wrists and the disc enter
the [paired table](wrist-window.csv). All manual and automatic
coordinates are estimates.

[OpenCV](https://docs.opencv.org/4.x/d9/d0c/group__calib3d.html) 5.1
registers the pan and triangulates the two sites for each wrist and
the disc separately. `leftRay`, `rightRay` and `discRay` each store the
larger distance from that site to its two original rays. Positive
`rightLead` means the right wrist is closer. The vector error uses the
wrist position relative to the disc, preserving both direction and
length. The [sightline table](wrist-sightlines.csv) also keeps single
manual sightings with no matching frame in the other view. Both tables
use metres, seconds and the field-line simulation. The viewer can also
select the separate trial calibrated with feet.

The observer uses SciPy 1.18.1 linear interpolation between neighbouring
scored poses for measurements at the shutter time. It never crosses
the first overlap. Display uses the nearest physics tick. For example,
tick 328 at 240 Hz is 1.37 ms earlier than the last paired sighting.
Individual frame captions give the signed exposure time relative to
the tick. An adjacent view may be one broadcast image earlier or later.
The measurements stay outside the controller and throw commands.

Use the [two-camera prerequisites](reception.md#reproduce-the-comparison)
and [motion checkout](gather.md). With saved observations and runs,
execute these commands in PowerShell.

```powershell
.venv/Scripts/python.exe wrist_window.py
.venv/Scripts/python.exe -m pytest -q test_wrist_window.py test_reception.py
node --test play/reception.test.js
npm.cmd run build
.venv/Scripts/python.exe field_view.py --local
```

The optional observers run independently of these replay steps.
Use `reception_strides.py` in the main environment, `reception_single_track.py`
with the MVUS checkout under `upstream/mvus`, and `reception_arms.py`
in the Anipose environment. The motion comparison needs separate research
checkouts and the untracked pose data in `artifacts/high-camera`. Run
`sky_ardy.py` in the authors’ environment for each model with
`--frames stride plant rise sky top route`. Use `ardy/primary` and
`ardy/kimodorep` beneath that folder for the outputs. Run `sky_arms.py`
with the resulting files and the Kimodo and GEM-X samples.

The local viewer needs the original recordings. The other steps use the
local [measurements](../examples/wrist-window.json). The comparison
borrows the idea of asking one question across synchronized views
from [Brett Igoe’s tactical example](https://www.linkedin.com/posts/brett-igoe-b091bb47_always-keen-to-use-different-methods-to-analyse-ugcPost-7538649739127472130-yM2G/).
His [kicking comparison](https://x.com/brettruganalyst/status/2135395519622975587)
also distinguishes estimates from camera measurements. All tolerances
and results here come from the Ultimate trial.
