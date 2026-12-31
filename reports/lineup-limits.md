# Can all fourteen centres fit at once?

**In 605 of the 5,728 published Q2 lineups, at least one runner must miss by
more than 10 cm under the game's grounded contact rule.** This includes 639
pairs in 19 of the 20 clips. Clip 20 has no such pair. Counting once per
lineup avoids double counting both simultaneous conflicts and the two
members of a pair. Allowing for nearest-centimetre rounding still leaves
566 incompatible lineups.

## Why direction alone cannot solve it

[Read the two contact radii from the motor](../play/lineup-limits.js).
Each is 32 cm in the tested disc fork, commit `5a18530`. The centre
distance must therefore be at least 64 cm. Let the published gap be
`d` cm. If both centres move by at most `e` cm in any directions,
the largest possible gap is `d + 2e`. Even giving the coach perfect
knowledge, one runner must miss by at least `(64 − d) / 2` cm.
At 44 cm a 10 cm shift each could suffice. Below 44 cm it cannot.

| Q2 clip | Frame | Pair | Published gap | Minimum miss for one | Allow for rounding |
|---|---:|---|---:|---:|---:|
| 2 | 136 | D3, O5 | 43.57 cm | 10.22 cm | 9.64 cm |
| 2 | 149 | D7, O11 | 41.11 cm | 11.45 cm | 10.90 cm |
| 2 | 150 | D7, O11 | 37.00 cm | 13.50 cm | 12.99 cm |
| 5 | 30 | D8, O14 | 41.23 cm | 11.38 cm | 10.73 cm |
| 13 | 328 | O4, D14 | 1.41 cm | 31.29 cm | 30.59 cm |

[All conflicting pairs in metres](lineup-limits.csv) · [Counts by clip](lineup-counts.csv)

Each reported coordinate falls on a centimetre boundary. The last column
allows each player up to 0.5 cm more on each axis in the most favourable
direction. Larger measurement errors are plausible. The
[dataset methods](https://arxiv.org/pdf/2603.06585#page=30) describe
tracking and identity correction. They cannot establish the three-dimensional
extent of each body. These counts apply to the published coordinates and
the stock radius. They do not establish the number of collisions in the
match, the maximum usable accuracy of the cameras or whether a jump
occurred.

## Which result this blocks

The [earlier O12 attempt](opening-play.csv) includes all three clip 2 rows
above. The last two are beyond its stop. Finishing the entire play within
10 cm of those coordinates requires resolving the conflict between the
data and the body representation. Smaller circles would also miss
[overlapping shins](body-clearance.md). Keep disputed passages out of
training and comparisons of attacking or defending choices.

```powershell
node play/check-lineups.js
node --test play/lineup-limits.test.js
```
