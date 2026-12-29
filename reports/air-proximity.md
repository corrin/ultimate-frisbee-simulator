# Which runners need a detailed surface check?

## Acceptance before changing a play

The reference checks the entire posed surface of each player at each tick. It stops before a decision when a player's body intersects another. It is expensive to prepare fourteen surfaces, even if nobody is near a teammate, opponent or sightline.

Keep the game motor, poses, disc geometry, circle review, delayed sight, step sizes and athlete inputs unchanged. Compare the full check against [Three.js Box3](https://threejs.org/docs/pages/Box3.html) around each runner's joints. Measure all 14 disc rigs at their actual game heights. Use the upstream rig's arm length without the hand as a generous margin only if it contains every weighted surface point relative to every influencing joint in the bind pose. Check nonnegative normalised weights, attachment mode and joint scale. If any assumption fails, use the full posed surface. Never use a box overlap to establish contact.

Compare the actual posed field bounds with the candidate boxes. Require containment on every checked tick. Keep the smallest overlap regression, both rates of the original O10 look and jump start, different passes and a later moving reach. Match reports of player and disc contact, decision packets and paths exactly. Time complete trials including preparation in the same process. The initial result is a numerical comparison, not evidence of game accuracy.
