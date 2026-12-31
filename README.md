# Ultimate Frisbee Simulator

**Current work · [Run the physics review](Play.html#physics) · [Results](reports/whole-play.md) · [Disc and shadow](reports/sun-flight.md) · [Throw orders](reports/throw-orders.md)**

**[Try six catch attempts](Play.html#catches)** · [Clap, rim and stretch](reports/catches.md) · [Nine filmed examples](reports/catch-moments.md)

**[See O9’s two-handed rim attempt](Play.html#pincers)** · [High pass](reports/reception.md) · [Wrist measurements](reports/wrist-window.md) · [Each player’s velocity](reports/sprints.md)

**[Compare the earlier approach](Play.html#angles)** · [Grip test](reports/grip.md) · [O10’s return throw](reports/return-throw.md) · [Checkpoint and remaining work](CHECKPOINT.md)

[Download Play.html](https://github.com/corrin/ultimate-frisbee-simulator/raw/refs/heads/main/Play.html)
and open the saved file in a browser. The Raw button can show the HTML
source. The offline player includes the simulation and measurements.
The [private viewer](reports/field-view.md) adds the original images.
Use **Inspect hand contact** and step back one tick to see the last gap.

O9’s index fingers overlap the high rim in the first disputed pose.
The attempt starts from a fitted flight and stops at the first disputed
contact. O9 misses the published track by up to 1.73 m and the simulated
grip is about 19 cm from the moving disc. Possession remains unresolved.

The [immediate test](WHOLE-PLAY.md) gives an external coach the full recording. Every
player and the disc must stay within the error budget throughout play.
Contact, release and measurement uncertainty can still block a result.
The older demos and tactical comparisons are diagnostic.

For the release comparison, open **Physics review**, select **O12 to O9**
and scroll to **Replay one throw**. Choose **Both lines + midpoint · early**.
The shaded area shows how far the disc strays after the last sighting used
to fit it. **Team release** checks the throw used by all fourteen runners.
The [extended measurements](reports/sun-flight.md) challenge all four team
launches, even before the first contested contact.

For the [D1 chase](reports/chase.md), choose clip 2, O12 to O9, then **D1 ·
Show camera estimate**. The button switches between two reconstructions at the
same tick. The game camera labels the selected runner. D1 is several metres
closer to O9 in the second version. The measured separation remains uncertain.

For the turn comparison, open **Physics review**, choose clip 2, O12 to O9 and
select **O11**. At 120 Hz use **Next shirt view** three times from
release to reach tick 28. Toggle **Running orders**. At this exposure
the difference from the [filmed shirt direction](reports/facing.md)
falls from 173° to 11.5°. The [camera checks](reports/track-depth.md)
explain why matching the positions alone leaves some velocities unresolved.
[Add the original recordings locally](reports/field-view.md#optional-private-copy-with-both-images)
to view the game and simulation together.

Can a defender close the throwing lane by starting a cut half a second earlier? This Ultimate Frisbee simulator reconstructs 7-on-7 play from sparse commands inferred from real match tracking. You can change one defender's decision, follow the play through a player's eyes and compare the result with the recording.

**Looking for maintainers.** If you'd like to lead development or take on part of the simulator, [start a conversation](https://github.com/corrin/ultimate-frisbee-simulator/issues/new?title=Project%20handover).

## Try the replay

Open the local [Play.html](Play.html) in a modern browser. If browsing GitHub, [download the file](https://github.com/corrin/ultimate-frisbee-simulator/raw/refs/heads/main/Play.html) first. The simulation runs offline. Select **D1 covers lane**, move the timing slider, then switch between **Bodycam** and **Overhead**.

For development, [set up a source checkout](SETUP.md). Git fetches the tested forks. Python environments are disposable. Recordings, models and experimental branches live separately.

Select **Choose a slice** to run an interval from 20 Q2 clips or 64 Nagoya possessions. **Positions through start** estimates all 14 velocities using only positions up to that frame. Choose **Keep running freely** to withhold later orders too. The [exported velocities](reports/player-history.md) usually include two later positions. Use them for retrospective replay where available.

Try **Inspect Nagoya at 15 Hz** to [start from frames 1 and 2](reports/player-history.md#nagoya-in-the-player). The raw export mixes pixels and metres at this boundary. The table compares the motor with a request based only on valid field positions. The CSV keeps unavailable reference velocities blank.

Try **Inspect D9’s sprint** and switch between 1.5 and 3 seconds of preparation. For a [disputed change of direction](reports/d10-camera.md), choose **Inspect D10 at 6.1 s** and compare the cap and shadow estimate with the track. Select a player and **Follow player** for a closer view. **Save slice CSV** exports the reference vectors, opening requests and actual motor motion.

Select **Measured throw** to [compare four predictions](Play.html#flight) against a [100 Hz capture](reports/optitrack.md), [four UFA passes](reports/pass-predictions.md) or [six drone passes](reports/drone-plates.md). On drone pass 2, use **Choose by early fit** for each launch model. Under **Shadows used to launch**, compare **First shadow** with **None**. Even a close fit to the early images can put the disc metres above its true height. Choose **Every pair** to [try starting later in flight](reports/drone-passes.md) using velocity estimated from the last few disc and shadow pairs.

On the lab recording, change **Assumed disc centre** to see how [the marker placement](reports/marker-origin.md) affects the launch velocity. The original capture reports the average of the three markers.

In **[Compare cuts](Play.html#cut)**, try **Database · entry pace** on U9, then **Largest miss**. The gap opens before the second command. Compare the [different starting velocities](M03.md) and use the same playhead to inspect all 14 running trials. D5 offers a second cut with three aims.

Use **First pair** on U9 to see [where the two cameras place the cap](reports/m03/stereo.md). Try a one-frame offset. The estimated depth changes for both U9 and the flying disc.

Select **Inspect O6’s pass** in **Choose a slice** for the [release check](reports/release-mark.md). Play stops when the disc enters D5’s reach. An interrupted step makes the apparent body intersection unreliable. The camera estimates show where the disc went in the recording.

Use **Compare O6’s pivot** for a [close-up of the step around the mark](reports/pivot.md). Change the reversal time and watch the violet pivot and gold grip. An earlier turn keeps the motor pivot in place, but the animated foot still moves.

Choose **Throwing motion** to [step through a swing](Play.html#swing) beside either of two motion captures. Select **Last wrist step** and jump between **Wrist peak** and **O6 cue**. The [measured releases](reports/swings.md) show where the simulation needs more work.

**[Watch the 41-second demo](reports/in-flight.mp4)** or open [Read the pass](Play.html#read) locally. Clip 2, pass 4 starts at 14.1 s. Select **Sideline** to follow O9, then **Through eyes** to inspect the earlier image behind each decision. **Close-up** compares the simulated flight with later [disc and shadow estimates](reports/airborne-slices.md). White dashes trace the recorded run. O9 misses the tracked endpoint by 1.43 m on the default forehand.

Choose **Match camera** to compare the simulated disc with its measured image position. Use **−** and **+** to step one exposure. The [private replay](reports/field-view.md) can show both images side by side when the original recordings are available. Clip 5, pass 1, frame 17 shows the largest visible failure in the demo. O10 runs towards the sideline instead of turning downfield.

In **All four passes**, try clip 5, pass 2 at 6.6 s with the paired backhand. Select **Run play**, then **Inspect stop**. The rim touches O6’s left thumb in the [surface check](reports/body-clearance.md). Control is unresolved. For an off-disc stop, select clip 5, pass 1 at 1.8 s. O14’s shoe meets D8’s shin. **Save openings CSV** exports all 14 requested and achieved velocities along with the airborne disc state.

Under **Comparison**, [O10’s first look](reports/early-look.md), [O10’s jump](reports/receiver-jump.md) and the [moving starts](reports/receiver-shadow.md) let you inspect blocked trials. At the 2.5 s opening, D8 and O14 intersect before the first view can be delivered. The recording alone admits several interpretations of O10’s reach.

## What the simulation can tell you

The passing lane and recorded slices follow scripted decisions. In Read the pass all 14 players decide where to look and whether to pursue from private observations. This test starts in mid-flight and stops at possible contact. The [release comparison](reports/handoff.md) shows how an instant change in disc angle can create an apparent completion. Keep the grip angle and the same throw hits the ground. Exit speed and spin are still assumed. Player paths, throwing and possession need validation before ranking tactics. See the [milestone checklist](MILESTONES.md).

## Research opportunities

This simulator could be a starting point for a sports science PhD. One question is how much a defender's ability to brake and change direction affects which passes they can contest. A researcher could compare simulated cuts with tracking data from drills and matches, then test whether a model that reproduces individual cuts also predicts player separation in unseen games.

[Rebuild the simulator](play/README.md#run-or-rebuild) with Node 24, then try one of these comparisons.

| Question | Starting point | What to measure |
|---|---|---|
| Can an existing athlete controller reproduce a defender's cut? | [Open milestone M03](M03.md) and [team replays](reports/teams.md) | Turn timing, path error, separation and contact on the same orders |
| Can a measured throw distinguish two flight models? | [Measured flight](reports/optitrack.md) and [camera checks](reports/camera-flight.md) | Time and height at a known distance with an independently measured release |
| Does a change survive a contested pass? | [Possession checks](reports/possession.md) | O2 possession, contact and sensitivity to player order with the same catch seeds |

The [project rules](AGENTS.md) describe the boundary between recorded evidence, player observations and simulated execution. The [research direction](DIRECTION.md) covers the long-term goal of testing tactics.

## Licence

Original code and other original project materials by Corrin Lakeland are licensed under [CC BY-NC 4.0](LICENSE). Third-party software, models, media and [data](#sources) retain their own terms.

## Replay experiments

[Compare moving starts and team braking](reports/possession.md#moving-starts-and-stopping-at-targets) in [Play](Play.html). Choose **Team stops at targets** to compare the four combinations. Choose **O2 cuts on visible flight** to inspect [a response to disc motion](reports/possession.md#cutting-on-visible-flight).

**[Watch D5 cross the lane](reports/D5-crossing.mp4)** or [toggle the route in Play](Play.html#crossingCase). [What the recording supports](reports/contact.md#d5-crossing).

**[Watch O11 stop](reports/stop-comparison.mp4)**. [Measurements and limitations](reports/arms.md#stop-comparison).

**[Compare O9 before and after](reports/stride-comparison.mp4)**. [Watch O9 run](reports/lane-O9-side.mp4) or open [Play.html](Play.html), select O9 and Stride view, then Save video. The same player poses drive the interactive view and the exported film. [Arm comparison against six recordings](reports/arms.md).

**[D1 cover check](Play.html)**. D1 reaches first at 13.3 s switch time under both roster orders. Contact review still applies. [Comparison](reports/contact.md#contact-repair).

**[Compare engines](Play.html)**. Open Receiver comparison and choose Clip 1 O6 at 11.3 s, then Compare engines. The table shows this play under six body orders and each challenger's performance on 22 plays. [Method and limitations](reports/contact.md).

**[Replay 22 cutter and defender pairs](Play.html)**. [Spacing and arrival results](reports/pairs.md). Open Receiver comparison, choose With defender and scrub the gap against the recording. For Clip 1 O6 at 11.3 s, choose Team, then compare All 14, Pair + D5 and All except D5. The contact requires review before any tactical conclusion.

**[Replay O2 braking into the catch](Play.html)** · [23 additional receptions](reports/lane.md#receiver-braking) · [Moving square-cut comparison](M03.md#lane-motor-result). The new default removes a supported-foot shift on this pass. The broader test remains inconclusive.

**[Catch experiment](Play.html)** · [Possession and contact results](reports/contest.md). Choose D1 covers lane and switch at 13.8 or 13.9 s. Compare the first reach with two upstream models on the same simulated pass. All outcomes are diagnostic.

**[Bodycam and route comparison](Play.html)** · [Contact and bend measurements](reports/curves.md). Select a route card to watch that player. Choose Footwork to look down, or Overhead to compare all 14 paths. R marks contact requiring review.

**[Tracking and video audit](reports/ufa.md)** · [Development cut flags](reports/ufa-cuts.csv). The two camera angles use different frame rates. The recorded O9 burst remains unsuitable for setting player speed.

**[Replay O9’s early sprint](Play.html)** · [Comparison and tracking checks](reports/lane.md#o9-sprint-start). Select an O9 early sprint under Movement and reach. The runner starts half a second earlier. Both shared-start comparisons worsen the defender and receiver paths.

**[Google Research Football benchmark](reports/grf.md)** · [Sprint and shuttle chart](reports/grf.svg). The directly controlled runner beats the recorded range on all six shuttles despite increasing tiredness.

**[Running fatigue benchmark](reports/energy.md)** · [Six shuttle results](reports/shuttle-energy.csv). The tested metabolic model tracks depletion but fails to reproduce repeated sprint slowdown.

**[Replay 27 Ultimate and 12 football cuts](Cuts.html)** · [Planned turn results](reports/motor.md#planned-turns) · [Football comparison](reports/motor.md#football-transfer). Scrub through the bend, compare turn times and switch between holding and releasing pace.

**[Five alternative movement models](reports/motor.md)** · [Sprint and braking chart](reports/motors.svg). Cutting Lab reproduces the 40 m sprint closely. It misses 14 of 16 matched Ultimate exit speeds. No replacement qualifies for tactical rankings.

**[Movement engine decision](reports/engine.md)** · [Solo versus paired drills](reports/sidesteps.svg). The default motor is a comparison baseline only. It brakes too quickly and misses all four independent square-cut checks. Treat perception, choice of pace and physical ability separately.

**[Compare fresh cuts and repeated sprints](reports/turns.md)** · [Speed and recovery chart](reports/turns.svg). The default athlete turns too quickly in many timed cuts and recovers fully across six shuttle sprints. Fatigue-dependent tactics remain unverified.

**[Open the passing lane experiment](Play.html)** · Download and open the HTML file locally. No server, account or install required. Compare O7’s recorded pass to O2 with a simulated throw. Change when D1 covers the lane, scrub the play and export both runs. Try O2 at a jog to see how sensitive the result is to one inferred command.

The default run gets O2 within reach at 14.71 s versus a recorded transfer at 14.8 s. Player paths and separation still fail. Select Original to reproduce the miss. [Iteration results](reports/lane.md) · [Rebuild and replace components](play/README.md) · [Delivery and validation checklist](MILESTONES.md)

## Historical controller benchmarks

These clips show individual controller tests. Open [Play.html](Play.html) for the interactive simulator.

**[Watch D5 attempt the opening cut](reports/d5-cut.mp4)** · [Compare paths](reports/d5-path.svg) · [Reproduce the benchmark](M01.md)

DeepMind’s CMU humanoid and Microsoft’s MoCapAct controller start from a supported walking pose in MuJoCo. The simulated defender falls at 1.38 s, before the second aim. The pink sphere marks the active aim.

**[Watch the simulated run and stop](Athlete.mp4)** · [Pelvis trace](reports/motivo.csv)

The eight-second run uses [Meta Motivo S-1](https://huggingface.co/facebook/metamotivo-S-1) in [HumEnv](https://github.com/facebookresearch/humenv) and MuJoCo. The controller receives a 6 m/s locomotion objective for five seconds, then a standing objective. The measured speed emerges from the rollout. This is a pretrained motor skill with no athlete-specific fatigue or sprint calibration.

### Run the athlete on Windows

Use PowerShell from this folder with uv and FFmpeg available. Setup creates a separate CPU environment, downloads the model and reads 20,000 rows of Meta's inference buffer. Subsequent runs work offline.

```powershell
.\setup_athlete.ps1
.venvs\motivo\Scripts\python.exe motivo_run.py
.venvs\motivo\Scripts\python.exe movement_data.py
```

The data loader uses Kloppy for [Metrica Sports sample games 1 and 2](https://github.com/metrica-sports/sample-data) and reads the [UiA/Olympiatoppen 40 m sprint tests](https://doi.org/10.18710/PJONBM). The summary samples football at 5 Hz and excludes one inconsistent sprint row. These reference datasets are separate from the controller.

### Ultimate reconstruction

**[Follow the master plan](MILESTONES.md)** from [three inferred decisions](RECONSTRUCTION.md) to a 14-player reconstruction in 30 single-session milestones. Open [Milestones.html](Milestones.html) locally for progress and the next brief. Record the result and tick its row in the master plan, then run `python milestones.py` to rebuild the board.

After cloning, open [Tracking.html](Tracking.html) locally for all 20 tracked sequences. No server or Python installation is needed. [Defender 05](Defender-05.mp4) is a 35-second spectator reconstruction. To include the full-game throw map, follow [the build steps](#browser-replay) once, then open `Ultimate.html` offline.

## Try these three checks

1. **Player tracking** opens Oakland at Salt Lake on 27 June 2025. Press Play, or use the space bar. Pause and use the arrow keys to move one 100 ms sample at a time. Drag the timeline or choose another sequence. The 20 clips cover 5,728 frames from Q2, about 9½ minutes of tracked play. Pulls and transitions are missing. IDs belong to a clip and do not identify athletes across clips.
2. Click a player to see a **sight estimate**. Choose Spectator to recover the complete view. The filter uses a 120 degree cone, rough torso occlusion and up to 200 ms of delay. Heading follows the previous half-second of movement and initially faces right. These are illustrative assumptions. The overhead view filters entities and retains field landmarks. The Python agent receives only relative positions and flags for visible players, including itself. There is no audio, measured gaze, independent disc flight observation or trained memory.
3. In `Ultimate.html`, switch to **Throw map** and select point start 02. Watch the disc change sides twice. The score updates on the goal. Select start 50 to see the final sequence and the 21–25 result. Four of 50 starts run out of quarter time without a score. One has no throw. Each team attacks in a fixed direction to keep the map readable. Each throw has equal screen time. The feed has no per-throw timestamps.

## What the replay can establish

The full-game map reconstructs order from two team feeds. The first offence comes from Salt Lake's point start. A recorded turnover hands the sequence to the other team. A score ends that sequence. The map includes 468 completions, 46 scoring throws and 31 turnover throws. It omits pull paths, administrative events and off-disc positions. Neither clip identities nor sample times are joined to the league feed without evidence.

The tracking view sets 15 kinematic MuJoCo motion-capture bodies to the recorded XY coordinates at each timestamp and runs forward kinematics. In PettingZoo Parallel the 14 players can independently choose viewing directions. Movement is fixed by the recording. The browser plays an export of this process with precomputed visibility masks. Spectator data remains in the file. Future learned policies must use the isolated Python observations.

The source describes disc positions between holders as interpolated. In this snapshot all annotated holder positions coincide with the disc. Holder changes can jump. The replay keeps out-of-bounds samples and source discontinuities. It cannot measure true disc height, release timing, aerodynamic forces or an athlete's actual perceptions. No outcome is predicted here.

## Rebuild and test on Windows

### Archived spectator reconstruction

[Watch defender 05](Defender-05.mp4) in Q2 sequence 10. This 34.9 second silent reconstruction uses the 14 UFATrack positions sampled at 10 Hz, interpolated to 30 fps. The player numbers are clip IDs. The viewpoint follows track 5 at about 1.67 metres. An editorial camera follows the disc using the whole clip, including future samples. It is independent of the agent sight model and cannot establish what that player knew. Poses, stadium, colours, throws and camera direction are illustrative. The renderer estimates pass intervals around holder changes at a nominal 13.5 m/s and draws arcs between the estimated hand positions. The yellow timeline segments mark those intervals.

To reproduce this historical benchmark on Windows, install the base dependencies below, then run `uv pip install -r video-requirements.txt` and `.venv\Scripts\python.exe render_eye.py` with FFmpeg on PATH, a desktop OpenGL 3.3 context with 4× multisampling and Segoe UI and Consolas installed. The renderer creates its own stadium and articulated players.

### Browser replay

Start from the [development checkout](SETUP.md) with Python 3.12, uv and Chrome on Windows. The first full build downloads the league feed directly from UFA and checks its SHA-256 digest. A different response stops the build. Keep your existing `data/events.json` if the provider changes the feed. The raw file and the generated full-game HTML stay local.

```powershell
.venv\Scripts\python.exe replay.py --fetch
.venv\Scripts\python.exe -m pytest -q
```

After editing the browser template or tracking code, regenerate both exports with `python replay.py --tracking-only` and `python replay.py` in the activated environment. The tests compare the two exports to a fresh MuJoCo run and independently read all 85,920 source rows. They also check both league feeds, quarter scores, PettingZoo's Parallel API, a controlled hidden-player test and offline Chrome interaction. They verify replay fidelity only.

## Sources

- [OpenSTARLab UFATrack](https://github.com/open-starlab/UFATrack/tree/ca55b4d5b1dbffe091d375d6fc009419089de3bf), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The 20 CSVs in data are unmodified. The HTML extracts positions, converts metres to yards for display, and adds trails and estimated visibility. The video adapts sequence 10 into an animated reconstruction with generated poses, scenery and flight paths.
- [UFA game events](https://www.backend.ufastats.com/api/v1/gameEvents?gameID=2025-06-27-OAK-SLC), [event definitions](https://www.docs.ufastats.com/events) and [official result](https://www.backend.ufastats.com/api/v1/games?date=2025-06-27). The league data is separate from the UFATrack licence. Check redistribution rights before publishing.

The [framework decision](reports/Ultimate%20simulator%20framework%20selection.md) and [validation research](reports/Physics%20for%20Ultimate%20strategy%20discovery.md) cover later work.
