# Football tracking for the 5.5-second Ultimate cut

[New recordings and SHA-256 checksums](football-recordings.csv) are relative to data/reference. The raw tracking files stay local. A recording here is a provider-supplied tracking sequence. Counts do not describe equal durations, independent games or video files.

| Collection | Recordings | Parent games |
|---|---:|---:|
| SkillCorner | 20 | 20 |
| DFL | 7 | 7 |
| Alfheim | 3 | 3 |
| Metrica Sports | 3 | 3 |
| SoccerNet GSR | 67 | 6 |
| Football total | 100 | 39 |
| Ultimate Q2 | 20 | 1 |

Count each split Alfheim game once. Exclude the partial Last Row animation tracks, duplicate formats, derived clips and drills. Keep source plus game ID together for splits. SoccerNet train covers games 4, 6 and 9. Keep validation games 2, 3 and 5 separate. No new recording entered the frozen M11 comparison.

## Retrieval

[Sample games from Metrica Sports](https://github.com/metrica-sports/sample-data/tree/e706dd506b360d69d9d123d5b8026e7294b13996) include synchronized events and tracks. Check out the revision below. [SoccerNet 2025 game state reconstruction](https://huggingface.co/datasets/SoccerNet/SN-GSR-2025/tree/ce84ee7d9acb2f9fe999ceed2b38e303ffa5efb9) provides the pitch labels. Fetch the 57 training sequences and ten evenly spaced validation sequences in sorted ID order using RemoteZip 0.12.6. The manifest names the exact members.

~~~powershell
git clone https://github.com/metrica-sports/sample-data.git data/reference/Metrica
git -C data/reference/Metrica checkout e706dd506b360d69d9d123d5b8026e7294b13996
~~~

~~~python
from pathlib import Path
from csv import DictReader
from remotezip import RemoteZip

root = Path("data/reference/SoccerNet-GSR")
url = "https://huggingface.co/datasets/SoccerNet/SN-GSR-2025/resolve/ce84ee7d9acb2f9fe999ceed2b38e303ffa5efb9"
with open("reports/football-recordings.csv") as stream:
    clips = list(DictReader(stream))
for split in ("train", "valid"):
    with RemoteZip(f"{url}/{split}.zip", initial_buffer_size=8000000) as archive:
        for clip in clips:
            if clip["split"] == split:
                archive.extract(clip["recording"] + "/Labels-GameState.json", root / split)
~~~

## Scope of the checks

Metrica games 1 and 2 use normalized CSV and game 3 uses EPTS with XML metadata. Kloppy 3.19.1 read the first 199 or 200 consecutive samples and found 22 players with finite positions throughout in each game. Frame totals count tracking lines without CSV headers. The opening sample check makes no claim about the rest of the match.

Each SoccerNet clip contains 750 frames at 25 Hz. The players_5s5 column counts outfield track IDs with finite bottom-middle pitch coordinates over at least 139 consecutive frames (138 intervals). Every clip has at least 15 such tracks. Keep identifiers local to a clip. Projected positions can jitter or disappear. Check continuity, camera error and turn quality before treating a window as evidence. Do not estimate fatigue across clip boundaries.
