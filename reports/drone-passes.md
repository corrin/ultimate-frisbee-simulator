# Can an airborne start predict the rest of six drone-recorded passes?

## Comparison plan

Use the [Iwashita 3-on-3 example](https://github.com/shunsuke-iwashita/USO/tree/2814d74300b7cd4b790840572eeba1dbfe27bb6d/assets/1_1_00) and its [drone recording](https://drive.google.com/file/d/1S9P-a0FNUQCdWEBvM1q3REHFLCkvBcqY/view). The [six event intervals](../examples/drone-passes.json) define candidate passes. Pass 2 supplies the development case for clock, field and disc extraction. The other five are for transfer. The initial survey included a contact sheet and event coordinates from this sequence. This checks prediction across passes in one game, with the same camera and people.

* Score the bright plate directly in the video. Keep its screen position and the ground projection distinct. A line between tracking annotations cannot count as a fresh observation. Mark occlusions and ambiguous regions. Test clock alignment on pass 2 before applying it elsewhere.
* Estimate 3D position only with separately observable depth information, such as a matched shadow and field calibration. Examine the stability of that estimate. If only screen information survives, restrict tests to projection and retain release height and tilt as unknowns.
* Split at the temporal midpoint of each annotated pass. Use complete early measurements only through that time, at least six distinct exposures. Compare the remaining clean observations, requiring at least four. Retain all failures, including premature landing. Use the same early and late exposures for each candidate.
* Compare a constant velocity baseline, the unmodified game and TDisc's UltraStar in still air where the inputs allow it. Use RMS distance over later observations and final error. Compare claims against sensitivity to timing, early starting state and calibration. Withhold catch, intervention and throwing ability conclusions.

After developing on pass 2, lock the same area limits, timing and
forecasting choices for passes 1, 3, 4, 5 and 6. Require single plate and
shadow components of 65–145 pixels each and omit transfer endpoints.
Use 1.6 m median head height as the central camera hypothesis. Make
the primary choice for each engine by minimum combined early plate
and shadow error among its converged forehand, backhand and push
estimates. Test the game at 120 Hz and TDisc with those same starts,
then repeat the game at 240 Hz. Score only complete late windows.
Keep early landings as failures. The line extrapolates the last six
early pairs in 3D. The primary outcome is RMS plate error in the
original images. Also report the shadow, estimated 3D and last-frame
errors. The different models can imply different apparent grips.
