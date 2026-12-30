# Recorded changes of direction

[Football inventory](reports/football-recordings.md) covers 100 recordings from 39 parent games, including 70 additions outside M11.

## Independent football recordings

The [12 additional windows](examples/football-cuts.csv) and [paired drill scores](reports/football-cuts.csv) are separate from the original 62-window screen. These are development tests. See the [iteration log](reports/lane.md) for the decisions they support.

| Source | Development | Reserved |
|---|---|---|
| Deutsche Fußball Liga (DFL), 25 Hz | J03WMX and J03WN1 | J03WOH, J03WOY, J03WPY, J03WQQ and J03WR9 |
| Simula Alfheim, raw ZXY | None | Tromsø games on 2013-11-03, 2013-11-07 and 2013-11-28 as one source group |

Keep complete matches together. The Norwegian games share a team and may share players. Use them as a separate sensor-source check, never as three independent populations. Do not build individual or team performance profiles or attempt identification. File size, checksum and schema verification are separate from scoring. The five German reserve games and Norwegian group have no model scores. The SkillCorner and Ultimate reserves below remain separate. Reusing a reserve to choose a setting converts it to development data.

The DFL files are from [Bassek, Rein, Weber and Memmert (2025)](https://doi.org/10.1038/s41597-025-04505-y), [Figshare v1](https://doi.org/10.6084/m9.figshare.28196177.v1), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Credit Deutsche Fußball Liga (DFL). The local XML files match the publisher checksums. The derived CSVs select and score motion windows. [Simula Alfheim](https://datasets.simula.no/alfheim/) provides the separate ZXY sensor recordings. Keep raw files local under the ignored data/reference directory.

All five Norwegian files match the published byte lengths. Pandas parsed 2,493,978 timestamps with finite XY pairs. This verifies basic file integrity only. Neither trajectory continuity nor athlete effort has been graded on the reserve.

### Reproduce the development comparison

Use the [pinned engine setup](play/README.md) and PowerShell. Only match metadata and positions are needed. The pinned [PySport mirror](https://huggingface.co/datasets/pysport/idsse-data) provides the original XML files.

```powershell
$d=Invoke-RestMethod 'https://api.figshare.com/v2/articles/28196177/versions/1'
$dir='data/reference/DFL'
New-Item -ItemType Directory -Force $dir | Out-Null
$files=$d.files | Where-Object { $_.name -notlike 'DFL_03*' }
$urls=$files | ForEach-Object { "https://huggingface.co/datasets/pysport/idsse-data/resolve/a715a38dfbaf5f58e431727c2b78d174101a703c/$($_.name)" }
curl.exe --parallel --parallel-max 4 --output-dir $dir --remote-name-all --retry 2 --max-time 240 -fsSL $urls
$files | ForEach-Object { if((Get-FileHash (Join-Path $dir $_.name) -Algorithm MD5).Hash -ne $_.computed_md5){throw $_.name}; Write-Output $_.id }
uv venv .venvs/football --python 3.12
uv pip install --python .venvs/football/Scripts/python.exe kloppy==3.19.1 pandas==3.1.2 numpy==2.5.5
.venvs/football/Scripts/python.exe football_cuts.py
node play/cuts.js
```

Kloppy reads the first minute of each development game. Pandas aligns 25 Hz positions to the 10 Hz scoring clock, interpolating alternate half-frame samples. Require all 22 tracks and continuous frame numbers. Apply the angle bands below. Keep the largest qualifying change per player, then the earliest two per band per game. Times are seconds from the first frame. No goalkeeper, possession or active-play exclusion is applied to this additional screen. It tests movement only. A reversal may include a ball interaction or a break in play.

### Retrieve the Norwegian reserve

Use the raw files linked from the [Alfheim dataset](https://datasets.simula.no/alfheim/). Keep the two halves of each of the first two games together. The third game has a single published raw file. The recordings cover different durations.

```powershell
New-Item -ItemType Directory -Force data/reference/Alfheim | Out-Null
$urls=@('2013-11-03_tromso_stromsgodset_raw_first.csv','2013-11-03_tromso_stromsgodset_raw_second.csv','2013-11-07_tromso_anji_raw_first.csv','2013-11-07_tromso_anji_raw_second.csv','2013-11-28_tromso_tottenham_raw.csv') | ForEach-Object { $date=$_.Substring(0,10); "https://datasets.simula.no/downloads/alfheim/$date/zxy/$_" }
$urls | Set-Content -Encoding ascii data/reference/zxy.txt
uv pip install --python .venvs/football/Scripts/python.exe aria2==0.0.1b0
.venvs/football/Scripts/aria2c.exe -i data/reference/zxy.txt -d data/reference/Alfheim --file-allocation=none -x 4 -s 4 -k 2M
```

## Independent motor check

[Two further SkillCorner games](reports/check-selection.csv) from outside the original screen are used once for the [engine decision](reports/engine.md). They are regression data for future changes. Six reserved SkillCorner games, Ultimate clips 16–20, the DFL reserve and the Norwegian sensor group remain outside this comparison. [Sidestep recordings](reports/sidestep-trials.csv) stay separate from match tracks.

## Original screen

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
