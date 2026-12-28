# Contact champion and challenger

**Keep disc as the comparison baseline. Neither engine passes.** A
challenger must handle the O6/D12/D5 collision consistently, reproduce
spacing and entry without more misses, and support contact and foot
review before replacing the champion. These development checks cannot
establish legal possession, a block, or the quality of a strategy.

Run `npm run contact-order` to generate the [264 runs](contact-order.csv)
and [22 paired scores](contact-score.csv). Choose the same two nearest
defenders at recorded transfer for both engines. This choice is offline.
Use the existing rounded destinations and one optional timed bend per
player. Commands arrive in ID order. Each group runs from rest with all
six body registration orders. Only active targets reach the motors.

For each play compare the worst registration's 95th percentile absolute
O-to-nearest-D gap error over the 19 shared samples. Each play has one
vote. A challenger win means lower error, with ties within 1e-9 m for
floating-point noise. Instability means any sampled path differs from
the first registration by more than that tolerance or first entry changes.
A miss means at least one run never enters the recorded transfer zone.
Retain all warnings. Unknown support prevents a pass.

| Development result | disc champion | Cutting Lab challenger |
|---|---:|---:|
| Mean gap error metric | 1.335 m | 1.358 m |
| Lower error on play | 10 | 12 |
| Missed entries | 6 | 9 |
| Registration sensitive | 2 | 1 |
| Contact review | 2 | 3 |
| Supported-foot shift | 3 | Unknown |

There were no ties. Removing the two trios with tracking flags leaves
1.365 vs 1.399 m and five vs eight misses. Neither setting wins the
O6 test. Clip 1 frame 113 has a recorded gap of 0.64 m. The champion
ends at 0.76 to 1.57 m, the challenger at 1.50 to 1.76 m. Both miss in
all six registrations. Clip 1 frame 209 also changes by up to 2.9 mm
from the champion's first registration.

## Integration limits

The champion runs disc f514a47a996b1b49c5244d908ab157a2890c1673
at 120 Hz with seed 0x10c05eed, cutter stop and defender arrival.
The challenger runs ultimate-sim f7a2c193130e01f2bc6bd22e7f5e0e8cf28fcc8e,
using its 7-on-7 game defaults, playerAttrs, runToward with stop,
push and Game.separate at 20 Hz. Its deterministic point bodies share
a 0.7 m clearance and a grip budget. The two-player drill solver treats
other players as static, so it cannot test a moving D5. Both motors
receive the same high-level run requests. Braking, timestep, contact
and locomotion differ, so the comparison cannot isolate a single cause.
The local contest is translated to midfield with axes exchanged to fit
the narrower pitch. Bounds checks reject excursions. Lab contact is
screened before separation and after the tick. Disc uses its contact
events and overlap screen. Neither package supplies a verified human
collision benchmark here. The check does not run a decision policy.
