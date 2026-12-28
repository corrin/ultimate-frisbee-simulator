# Recorded changes of direction

[Window index](examples/cut-windows.csv) · [D5 experiment](M02.md) · [Master plan](MILESTONES.md)

These are candidate cuts from measured tracks. The selection favours large changes of direction and continuous visibility. A curved run, camera artefact or player swap could still qualify. The counts describe coverage, not the prevalence of cuts or the accuracy of a controller.

| Use | Source | Diagonal | Square | Reversal | Total |
|---|---|---:|---:|---:|---:|
| Development | Ultimate Q2 clips 1–5, one game | 7 | 10 | 10 | 27 |
| Development | SkillCorner, four matches | 2 | 4 | 8 | 14 |
| Evaluation | SkillCorner, six other matches | 0 | 9 | 12 | 21 |

## Locate the tracks

- Ultimate rows use `data/2_<clip>.csv`, column `id`. Player IDs are local to each clip. Some windows overlap in the same play. Keep clips 16–20 for the separate Ultimate test.
- Football rows use [SkillCorner Open Data](https://github.com/SkillCorner/opendata/tree/4340d274572876239c154c90bc507a9b3250a656/data/matches) in `data/reference/SkillCorner/data/matches/<match>/<match>_tracking_extrapolated.jsonl`. Select `player_data[].player_id` by the indexed frame, not the match clock. Credit SkillCorner when publishing results. Use the pinned revision below.

```powershell
git clone https://github.com/SkillCorner/opendata.git data/reference/SkillCorner
git -C data/reference/SkillCorner checkout 4340d274572876239c154c90bc507a9b3250a656
```

## Selection and exclusions

Both sources use 10 Hz. The inclusive start and end span 5.5 s. Retain five earlier frames for initial velocity. Require 61 consecutive, finite samples in one period with no recorded possession by this player. SkillCorner also requires detection on every frame. Unknown possession is possible. Neither source directly establishes intent.

For candidate centre frame b, take the displacement from b−8 to b−3 and from b+3 to b+8. Require at least 1 m in each half-second. The gap allows a slow plant. Bin the unsigned change in heading as diagonal [45°,75°), square [75°,135°), or reversal [135°,180°]. These screening choices are not human limits. The centre is a search anchor, never a measured cue, foot strike or exact turn time.

Keep the largest qualifying angle per player per match or clip, earliest on ties. Take the earliest two per band per match or clip, breaking ties by player ID. Start 15 frames before the centre. For football, process the ten lowest match IDs in ascending order. After selection, exclude listed goalkeepers and repeated player IDs, keeping the earliest eligible appearance without backfilling. Five goalkeeper entries and one repeat appearance were excluded. The four lowest match IDs are development. Reserve the next six for evaluation. The other ten matches remain outside this screen.

## Use in the campaign

1. **M02** compares D5 plus two specified development cases. Keep all failure traces. A D5 improvement is provisional.
2. **M07–09** check the command extractor, timing sensitivity and braking on development windows. Freeze the controller, command budget, error tolerances and rejection criteria before scoring evaluation windows. Review tracks for gaps, changes of identity, jumps and sustained turns before seeing model outcomes. Log exclusions with reasons and no replacements.
3. **M11** run the frozen batch on the 21 evaluation windows and score the separate Ultimate clips. Report falls and exclusions over all attempts, signed heading change, approach and exit speeds, slowing, time of turn and matched-time position errors. Report results by band and match. Give each match equal weight within each band. Keep both sports separate.

Never send the selected centre, angle, player track or future intent to the controller. Offline inference may use the track to form up to three sparse aims. Score the entire motion on its original clock. Label the result reconstruction. The evaluation set cannot establish shallow-cut performance, plant forces, fatigue or transfer to another Ultimate game. Straight sprint splits can only check straight runs.
