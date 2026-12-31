# Which catch should the receiver try?

[Try six catches](../Play.html#catches) · [O9 in the game](reception.md) · [Recorded catches](catch-moments.md) · [O10 in the air](receiver-jump.md)

**Clap in front of the torso, use two pincers high or low, stretch with the nearer hand for a wide pass.** A catch attempt can miss. The world stops for a disputed touch. It cannot award possession from hand placement alone.

## Reading the disc

The [catch choice](../play/catch-choice.js) uses the receiver’s current waist, chin and shoulders. These landmarks move during crouches, turns and jumps. The height cues follow [USA Ultimate’s coaching guide, page 6](https://usaultimate.org/wp-content/uploads/2020/09/Skills-and-Drills-2020.pdf#page=6) and [catch cards](https://usaultimate.org/wp-content/uploads/2020/09/USAU-cue-cards_final-set1.pdf#page=1).

* With the disc between waist and chin, including either boundary, one palm faces down and one faces up. In the [clap](../play/catch-clap.js) the palms start apart. The closing cue brings one hand down and the other up toward the two faces of the disc. The drill puts the left hand above. Either hand can go on top.
* Above the chin the thumbs go under the disc. Below the waist they go over it. Each hand aims the space between its thumb and index finger at a different point on the incoming half of the rim.
* A stretch takes priority if only one arm can reach the near edge, or if the far arm falls short across the shoulders. Reach estimates include upper arm, forearm, hand and disc radius. For a passing disc behind the shoulders, use a trailing grab. A stationary player also stretches for a centred disc beyond both arms. A moving player can run or jump toward a more distant aim.
* Later sightings can change the aim. The receiver keeps the chosen technique and leading hand through the attempt. Letting go of a reach lets the arm follow the controller’s withdrawal motion.

In the [station drill](../play/catch-drill.js), a coach knows the flight. It requests a reach 0.25 s before the intended crossing, including an incoming direction and a disc plane. The high grip uses the component of the plane normal across the path. The low scoop keeps the pitch of the disc. In the separate sight test, the aim comes from the player’s own delayed observation. A sighting without measured tilt uses a level grip. The coach and the scoring tracks are outside each player’s private observations.

## Same launch, six starting positions

These are [O9’s first sampled overlaps](catch-rim-play.csv) on O10’s fitted second pass in Q2 clip 5. The launch, wind and spin stay the same. The receiver starts stationary, without a defender. The free flight can continue beyond the photographed catch.

| Station | Height | Offset | Attempt | At 120 Hz | At 240 Hz |
|---|---:|---:|---|---|---|
| Middle | 1.32 m | Centre | Clap | Both 0.7917 s | Both 0.7917 s |
| High | 1.76 m | Centre | Two pincers | Both 0.4083 s | Both 0.4042 s |
| Low | 0.88 m | Centre | Two pincers | Both 1.0083 s | Left 1.0042 s |
| Left | 1.32 m | 80 cm left | Left stretch | Left 0.7750 s | Left 0.7708 s |
| Right | 1.32 m | 80 cm right | Right stretch | Right 0.7750 s | Right 0.7750 s |
| Wide | 1.32 m | 1.60 m left | Left stretch | Miss | Miss |

The clap starts 0.25 s before the planned crossing. At 0.70 s the coach signals closure. At the first sampled overlap the wrists are 6.77 cm apart. The left wrist is 4.17 cm above the target and the right wrist 2.59 cm below. Moving the signal one 120 Hz step later leaves just the lower hand overlapping at both rates. Only 11 of the 54 [paired clap orders](clap-orders.csv) give two overlapping hands at the first sampled contact on both clocks. Eight of 213 trials stop because the hands intersect each other.

Both index fingers reach the high rim. On the low pass the right hand is still 0.36 cm clear at 240 Hz. On the widest pass the closest wrist stays 80.4 cm from the centre. The grip never changes the flight or awards possession.

The [hand intervals](catch-rim-closure.csv) divide the final step into 1, 8, 16, 32 and 64 parts. At 120 Hz the clap’s lower hand leads by 0.78–1.05 ms if the disc continues unchanged. At 240 Hz the ordering is unresolved. Neither rate establishes the order on the high or low rim attempt. The [IPC checks](catch-rim-intervals.csv) use linear vertex paths between 1,704 sampled poses, including 12 initial poses. They check opposing hands and the [receiver against the disc](catch-rim-pairs.csv). Hand patches exclude the wrist seam. Other self-contact, soft tissue deformation and the change in spin on impact remain unresolved.

## What the larger test measures

Each set uses six stations, two clocks and 14 sets of body proportions seeded with `340 + id`. The [team stature](catch-stations.csv) holds height at 1.83 m. [Individual statures](catch-heights.csv) range from 1.72 to 1.88 m. All 168 attempts in each set select the intended technique and hand. The smallest sampled gap between hands is 5.17 cm at team stature and 5.43 cm at individual stature. The largest single arm rotation is 24.6° and 26.1° respectively. In all 56 high and low attempts per set, each thumb and index marker straddles the disc plane at the final sample. Each set has 140 sphere warnings and 28 wide misses. Only the 12 O9 attempts above have a continuous rim check.

The [pincer orders](../play/catch-pincer.js) use grip positions 45° from the leading edge for the high attempt and 60° for the low scoop. The coach selects these angles for the drill. Film has yet to establish actual finger positions. Asking both arms to reach for the centre causes the fingers to cross. Even two distinct low grips can cross if aimed too near each other. O6’s narrower low request stops at 0.9417 s at 120 Hz and 0.9458 s at 240 Hz, with the left ring finger and right little finger intersecting. The normal request clears that case.

## Wrist checks and control

The [Disc arm solver](https://github.com/corrin/disc/blob/1bc984f0605408263a7de0c1ba53aad2f327fa76/src/entities/anim/Upper.ts) poses both arms on one body. [UPF’s IK solver](https://github.com/upf-gti/IK-threejs/blob/7898f4a82c86adf5968d62b807b55e8884c6a29d/docs/IKSolver.md) limits the wrist direction. The [MyoArm comparison](catch-arm-range.json) finds a maximum angle of 53.21° between the forearm and the line from the wrist to the middle knuckle. This is an outer limit for that model, measured over its joint ranges with MuJoCo and SciPy. A pose inside this limit can still fail. The [wrist check](../play/catch-wrists.js) reserves the solver’s angular tolerance and checks the final rendered angle. An unconstrained clap exceeds 90°.

A separate [54-row posture test](catch-postures.csv) uses [MyoSim](https://github.com/MyoHub/myo_sim/tree/47a8413aa583fa4e2b2555b99acfa0e6d110f4c2/myo_sim/models/arm) with [Mink](https://kevinzakka.github.io/mink/api/limits.html) and DAQP. It asks for knuckle positions and palm orientations from three starting poses. The raised start with collision avoidance leaves the high knuckles within 1.4 cm of their targets. The low ones miss by 18.6 and 17.4 cm. The right clap palm misses its angle by 125.7° and the model still reports contact. Keep the clap as a geometric trial. These static fits do not establish a dynamic grasp.

[One-handed ball tracking with an instrumented glove](https://pubmed.ncbi.nlm.nih.gov/27392041/) separates reaching the object from closing the hand. [Ultimate wrist-sensor recordings](https://www.mdpi.com/1424-8220/22/7/2560) distinguish 1,556 catches and 148 failed attempts. The authors provide data by request. The dominant-wrist sensor alone cannot measure finger closure. [Catch It All](https://arth-shukla.github.io/catch-it-all/) demonstrates a robotic hand, and [ExtremControl](https://owenowl.github.io/extremcontrol/static/ExtremControl.pdf#page=1) shows a teleoperated robot intercepting a disc. None supplies a validated model of human fingers slowing the rotating rim. A secure catch still needs evidence of closure, continued control or a drop, and the disc’s post-impact motion.

## Running jump

The [takeoff comparison](catch-takeoff.csv) checks O9’s high bid across 64 starting phases, two camera fits and both simulation rates. At 240 Hz the original isolated reference turns the right shin through half a turn and the ankle later moves 74.1 cm in one step at tick 296. The ordinary run stops on the shin at tick 9. The reference continues solely to diagnose the motion. See the [step measurements](catch-takeoff-steps.csv).

The [UPF solver](../play/catch-takeoff.js) starts the shin from bind orientation and targets the animator’s existing ankle point and foot orientation. With that approach the ankle moves at most 6.45 cm per 240 Hz step on this example. The four shared checks per solver also compare [Hackbuild IK](https://www.npmjs.com/package/@hackbuild/ik) 0.1.4 two-bone, CCD and FABRIK. All avoid the half-turn on those inputs. The larger sweep tests UPF against the unmodified leg pose. All 256 original runs flag a shin turn, and none of the 256 UPF runs do. Two UPF entries still stop for a moving support foot at 188 and 189 preparation steps. A quarter-turn in one simulation step triggers review. It supplies no human speed limit.

The [three pass starts](airborne-receivers.csv) record separate failures under visual decisions. For example, D9’s hand turns through 162° or 176° at 0.65 s in clip 5, pass 1. The ordinary play stops there. The camera-guided rehearsal and the station trials cannot validate the decisions or establish a secure catch.

## Reproduce

Use the [project checkout](../SETUP.md), Node 24.19, Three.js 0.186.1, three-mesh-bvh 0.10.1, Organic 0.1.5 and ipctk 1.6.2. The separate arm environment uses MyoSim 0.3.0, MuJoCo 3.17.0, Mink 1.5, DAQP 0.12.1, qpsolvers 4.14, NumPy 2.6.0 and SciPy 1.18.1. The build compares the poses, participants and first overlaps to their saved checks before embedding the films.

```powershell
& .venvs/myo/Scripts/python.exe catch_arm.py
node play/check-catches.js
node play/check-catches.js --heights
node play/check-claps.js
node play/check-takeoff.js
node play/check-airborne.js --receivers
& .venvs/ipc/Scripts/python.exe catch_rim.py
& .venvs/myo/Scripts/python.exe catch_postures.py
node --test play/catch-choice.test.js play/takeoff.test.js play/airborne.test.js
npm.cmd run build:catches
```
