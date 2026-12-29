# Is O9's recorded burst a reliable sprint target?

**Keep the original error scores. Withhold the speed as a calibration target.** Tracking frames 133–138 give a displacement of 5.423 m in 0.5 s. Source timing supports that interval. The footage does not establish the distance independently.

## Source and clock

All six CSVs match the Git blob IDs from the [pinned UFATrack release](https://github.com/open-starlab/UFATrack/tree/ca55b4d5b1dbffe091d375d6fc009419089de3bf). Its README specifies metres on a 109.73 × 48.77 m field and 10 tracking samples per second. Each audited frame has 14 distinct player IDs with finite coordinates. There are no frame gaps. This checks the files and units, without independently verifying the camera calibration.

The [video folder](https://drive.google.com/drive/folders/1sDHO5ME3haUM63yLXMDILJUGMmC4TGYm) has 17 numbered files per angle for 20 tracking sequences. The two files numbered 10 span about 21 s each, too short for tracking sequence 10's 34.8 s interval. The last disc coordinate in track 9 and first in track 10 are less than 2 m apart. Their combined span is about 55 s. [Left video 8](https://drive.google.com/file/d/1w2Nbo3bQkRl_oYrq1BwSkz5CHozgabvU/view) lasts 54.57 s and [right video 8](https://drive.google.com/file/d/1TaBc6dYyTijG3muJqN14wDJDYE03qShZ/view) lasts 54.69 s. Treat this as a candidate match only.

On the left view the dark-shirted player near midfield receives a cross-field pass between 30.3 and 30.6 s, then passes left to a teammate who receives between 34.2 and 34.4 s. Those brackets are consistent with the two tracked holder changes at 10.8 and 14.8 s. The central thrower near the halfway stripe is consistent with x near 54.87 m. The far-side runners occupy few pixels and overlap other players. I could not verify the runner's identity and both ground contacts precisely enough to measure 5.423 m or derive a correction. No global time shift, pitch rescaling or change to player capabilities follows from this observation.

Times here use frame index from the first decoded frame, excluding container offsets. OpenCV and ffprobe report 60000/1001 fps for the left file and 30000/1001 for the right. For manual review inspect left frames 1816–1834 and 2050–2062. The left stream begins at a container timestamp of 0.479 s. A blanket conversion of three video frames per track sample would be wrong for this camera. No game footage is bundled.

## Development screen

Run `.venvs/load/Scripts/python.exe ufa_check.py` from the repository root. It checks development clips 1–5 plus the existing lane diagnostic in clip 10. No held-out cut scores enter this calculation.

* [Flagged windows](ufa-flags.csv) use 0.5 s displacement over five tracking intervals. A fast flag means above the [combined soccer sprint reference](sprints.csv) 90th percentile for the last 10 m, 9.14 m/s. This is a review aid across different distances and populations, not a human speed limit. An edge flag means at least one of the six positions falls outside the nominal rectangle. Players can cross a sideline.
* The five development clips have 31 fast and 202 edge flags among 18,704 overlapping windows. Clip 10 has 16 fast and 73 edge flags among 4,816 windows. O9's five consecutive fast windows end at frames 136–140.
* [Two of 27 development cuts](ufa-cuts.csv) need a closer look. Clip 2 player 10 reaches 10.67 m/s. Clip 4 player 11 crosses the nominal field boundary. All cuts remain in the benchmark.
