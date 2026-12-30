# Can the throw explain both the disc and its shadow?

**All four team launches miss the 10 cm test before the first disputed
interaction.** A different release can explain some of the film quite
closely. The same footage allows conflicting estimates of height, release
time and throw type. Neither the handoff nor a catch is established.

[Open the physics review](../Play.html#physics). Choose **Clip 2 · O12 to O9**.
In **Replay one throw**, compare **Team release**, **Both lines + midpoint ·
full** and **Both lines + midpoint · early**. The shaded parts of the plots
are the later frames left out of the early fit. In the [local copy with
footage](field-view.md#optional-private-copy-with-both-images), look for the
dashed rings on the ground. A single white ring means only one observation
on that frame. Gold shows the simulation. **Save order** exports a decision,
without a starting position. When loading a file, check the release site
and clock displayed in the panel.

## A check on the existing team replay

The [team orders](throw-orders.md) still start at their scheduled times.
The columns below use those orders unchanged. Stop the comparison at the
last safe tick of the [turn runs](whole-play.md). Count a frame once even
if it shows both disc and shadow. Take the largest miss across the available
disc line, sunlight line and midpoint at each exposure. The first breach is
relative to the team's launch. Its time is independent of the player score.

| Clip · pass | Team launch frame | Earlier sightings skipped | Shared sightings at 120 / 240 Hz | First above 10 cm | Peak at both rates |
|---|---:|---:|---:|---:|---:|
| 2 · 4 | 401 | 4 | 29 / 30 | 0 ms | 32.6 cm |
| 5 · 1 | 264 | 0 | 24 / 28 | 33 ms | 20.9 cm |
| 5 · 2 | 410 | 1 | 16 / 16 | 100 ms | 32.0 cm |
| 5 · 4 | 573 | 0 | 27 / 27 | 33 ms | 16.4 cm |

The [per-exposure file](sun-check.csv) also contains the isolated flight
after the shared run stops. For clip 5 pass 2 that flight stays within
8.3 cm of the camera line while missing the sunlight line by up to 22.9 cm.
A line alone cannot resolve distance along it.

The extra frames also challenge two results **on the original 3D test**.
For O12, the 6.3 cm peak covers frames 403–438 with gaps. At frames 401 and
402, the same order misses by 15.8 and 11.4 cm. On the second O10 return,
frame 574 gives 22.7 cm, before the window that gave 6.4 cm. Retain both
failures. A disagreement could reflect a bad site or a wrong release.
It does not identify a faulty aerodynamic coefficient.

## One command and no corrections in flight

The coach fits right-handed forehand, backhand and push orders from two
power starts each with [SciPy](../fit_throw.py). It may estimate the
starting position. It ranks the actual simulated arcs by peak error. The
[game release](../play/throw-order.js) runs once. No later measurement is
sent to the motor. The team and individual views use the same disc engine.
All measurements assume still air.

| Clip · pass | Trial frame | Pairs + disc only + shadow only | Full fit at 120 Hz | Through frame | Early fit | Later peak at 120 / 240 Hz |
|---|---:|---:|---|---:|---:|---:|
| 2 · 4 | 397 | 32 + 5 + 2 | Backhand · 8.1 cm | 419 | 7.8 cm | 27.6 / 27.5 cm |
| 5 · 1 | 264 | 53 + 7 + 0 | Forehand · 23.2 cm | 294 | 8.4 cm | 141.0 / 141.0 cm |
| 5 · 2 | 409 | 12 + 5 + 0 | Push · 12.1 cm | 420 | 5.8 cm | 42.2 / 42.2 cm |
| 5 · 4 | 573 | 20 + 7 + 0 | Push · 8.0 cm | 586 | 6.9 cm | 36.3 / 36.3 cm |

The trials use both lines and their midpoint. All full peaks round to
the same values at 240 Hz. The early fit on the long pass chooses a
backhand. The one on pass 4 in clip 5 chooses a forehand. Only the
indicated subset of disc and shadow measurements informs each early
order. Selection of these plays and calibration have used the recording.
These are retrospective checks on four throws.

The fitted horizontal distances from the tracked handlers are 56, 40,
87 and 156 cm respectively. The last result in particular needs a hand
and body check. O12's 13.24 m/s backhand starts 133.5 ms before the team
replay. The difference between their initial positions includes 133.5 ms
of travel. Neither trial frame is a measured instant of separation.

[All game orders and unsuccessful seeds](sun-disc120-orders.json) ·
[Alternate lenses, lighting, clocks and flight engines](sun-disc120-transfer.csv).
In the transfer file, `count` is the number of exposures reached in that part.
An early landing leaves the score blank for every incomplete part.
Replaying the full game orders in TDisc yields peaks of 97.6 cm, 4.45 m,
15.9 cm and a landing after 23 of 27 sightings respectively. This tests
sensitivity to the engine. It does not tell us which engine is closer to
the actual release.

## How we locate the disc

1. Search the [opening windows](../examples/early-throws.json) in the
   original right camera. [Keep the detections](../examples/early-sightings.csv)
   and check the overlap with each existing pass. Exclude ambiguous
   crossings. At 399 and 400 the disc merges with O12's shirt. Use the
   separate shadow only. At 409 and 410 the disc near O10 could still
   be held. Frame 264 on clip 5 pass 1 has no score.
2. Use [OpenCV field calibration](../camera_flight.py) and the
   [sunlight estimate from people and shadows](../return_flight.py).
   The plate gives a ray from the camera. The shadow gives a position on
   the turf and a ray from there toward the sun. For a pair, use SciPy
   least squares to find ranges at the closest approach in metres.
   Keep the midpoint and the gap between those two points. A bad pair
   or uncertain sunlight can shift the estimate even when the gap is small.
3. [Compare](../sun_flight.py) three ways to fit the same observations.
   **Two lines** uses distances to each ray separately. **Both lines +
   midpoint** adds a depth estimate for pairs. **Image fit** uses the
   [joint camera reprojection](shadow-pass.md) for pairs. All three use
   every single sighting. The displayed score stays the same across methods.
   The two estimates of a paired site can differ by 30 cm on O12's throw.
   The midpoint reuses the same evidence. It is not a third measurement.
4. Keep the fixed lens and pooled sunlight as the main comparison.
   [Vary the calibration](../return_flight.py) without changing any order.
   For O12 the 8.1 cm fit can miss by 1.05 m in this sensitivity check,
   which includes borrowing sunlight from another clip. These trials
   do not supply confidence intervals.

## Reproduction

Use the [development checkout](../SETUP.md). The first command requires
the private clips. The exported observations suffice for the remaining
commands. The fitting jobs record solver status, active bounds and all
tested starts, without a random seed.

```powershell
.venv/Scripts/python.exe opening_sights.py data/reference/video
.venv/Scripts/python.exe sun_flight.py
.venv/Scripts/python.exe sun_orders.py --fit disc120
.venv/Scripts/python.exe sun_orders.py --fit TDisc
.venv/Scripts/python.exe sun_orders.py --score-only
.venv/Scripts/python.exe -m pytest -q test_sun_flight.py
node --test play/sun-throws.test.js
npm.cmd run build
.venv/Scripts/python.exe field_view.py --local
```
