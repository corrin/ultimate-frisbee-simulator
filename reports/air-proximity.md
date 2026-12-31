# Which runners need a detailed surface check?

## Running gather

`node play/check-proximity.js` gives the same trajectories, decisions
and stopping events in all 13 comparisons with and without surface
screening. Each comparison also checks containment and a second
screened run. The full-team O10 jump attempts end at D8 and O14.
In the isolated O10 and D9 trial at 240 Hz, D9’s right foot turns
95.7° in one tick at 0.650 s. On the 120 Hz backhand to O6 the left
shin turns 94.4° at 0.217 s. Both trials stop for review before any
later contact. See the [receiver regressions](airborne-slices.md)
for the other flights and policies. Agreement verifies the shortcut
only.

## Acceptance before changing a play

The reference checks the entire posed surface of each player at each tick. It stops before a decision when a player's body intersects another. It is expensive to prepare fourteen surfaces, even if nobody is near a teammate, opponent or sightline.

Keep the game motor, poses, disc geometry, circle review, delayed sight, step sizes and athlete inputs unchanged. Compare the full check against [Three.js Box3](https://threejs.org/docs/pages/Box3.html) around each runner's joints. Measure all 14 disc rigs at their actual game heights. Use the upstream rig's arm length without the hand as a generous margin only if it contains every weighted surface point relative to every influencing joint in the bind pose. Check nonnegative normalised weights, attachment mode and joint scale. If any assumption fails, use the full posed surface. Never use a box overlap to establish contact.

Compare the actual posed field bounds with the candidate boxes. Require containment on every checked tick. Keep the smallest overlap regression, both rates of the original O10 look and jump start, different passes and a later moving reach. Match reports of player and disc contact, decision packets and paths exactly. Time complete trials including preparation in the same process. The initial result is a numerical comparison, not evidence of game accuracy.

## Historical results on the earlier poses

`node play/check-proximity.js` runs each play four times, first with the shortcut, then with all surfaces, then checking containment explicitly, and finally repeating the shortcut. It compares the complete returned trials, including poses, any jump recovery, decision packets, contacts, path and stop. No timing enters the assertions.

All 13 comparisons agreed exactly. These include the frame 21 D8/O14 opening, frame 25 at both rates with and without the other runners, the D9/O10 intersection during a jump and the frame 66 O6 thumb review. No containment check failed. The 14 rigs' largest distances from a contributing joint ranged from 0.443 to 0.474 m. The bound uses each measured arm length with at least 10 mm to spare. It relies on Three.js [attached skinning](https://threejs.org/docs/pages/SkinnedMesh.html) and the unscaled, unparented game rig. Overlap triggers the normal posed triangle, ray or swept-disc check.

The full runs took 126 s in total. The two sets using joint boxes averaged 66 s each on a busy machine. The benefit is smallest when the player surfaces are close together. Timing is indicative only. The 528 airborne trials produced byte-identical player and comparison tables with the two surface strategies under the same scoring rule. This checks repeatability on this roster. It says nothing about the accuracy of a runner's stride or the realism of a collision.

A second run including the rim orientation took 81.4 s in full and averaged 47.1 s with the shortcut. The [48 response](paired-read.csv), [80 shoulder](early-look.csv), [232 receiver start](receiver-starts.csv) and [32 jump](receiver-jump.csv) comparisons also matched byte for byte between the full and screened trials. The surface shortcut does not relax any stop.
