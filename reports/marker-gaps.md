# Can raw markers check the pass during camera gaps?

## Question before fitting

The [100 Hz recording](optitrack.md) loses its reported disc pose on frames 170, 191–196 and 198. A separate pivot exists on 197 between gaps. Do the remaining points give an additional position or tilt check? Inspect through 202 only. The trajectory slows and turns after that, and contact is unverified. Keep the original 24 samples, opening states, nominal 0.135 m comparison scale and [three proposed centres](marker-origin.md) unchanged. Never put a recovered mark in the launch window or into the simulation. These images have been inspected during design. They are extra checks on the same flight.

The [export documentation](https://docs.optitrack.com/v3.1/motive/data-export/data-export-csv) distinguishes physical marker tracks from model positions. Check the headers and the geometry in this older file. The first three raw channels are named for the rigid body. In five gaps, markers 11329, 11342 and 11353 form a triangle with long and short edges resembling the labelled plate. Some frames have fewer points and 170 also has an unrelated fourth candidate. Do not follow an unmatched point, assume its identity from temporal continuity or interpolate across a missing label.

1. Test the original frame 159 marker template against the raw named markers on every frame with a complete pose between 159 and 202. Compare all six label orders. Require the named order to win uniquely. Use [SciPy's Kabsch fit](https://docs.scipy.org/doc/scipy/reference/generated/scipy.spatial.transform.Rotation.align_vectors.html) with a fixed marker triangle. Check the rotation independently with [OpenCV's Umeyama fit](https://docs.opencv.org/4.x/d9/d0c/group__calib3d.html). Preserve the measured point size. A fitted scale is only a diagnostic. Compare the reconstructed centroid and disc normal with the exported pose. Reject this transfer if it flips a normal or loses a named order.
2. On each missing frame compare every assignment of three available points, including the alternative at 170. A compatible fit needs all three markers, a unique assignment with marker RMS no worse than the worst labelled fit, and agreement of both rotations. Keep disputed fits and missing points separate. Check the raw channel pattern independently of fit. Requiring the expected order prevents treating a different set of three nearby reflections as the plate.
3. Predict before revealing any extra sites. Compare player-independent flight to the extra measurements per frame. Report changes to RMS, worst position and plate-normal errors separately. Preserve no-air as a position control. No ranking from disputed assignments, rotation around the normal or assumed marker centring. A successful geometric fit cannot identify the true mass centre or prove free flight.

## Which frames can score?

[Inspect this throw](../Play.html#flight) and choose **25 · Include frame 197**. The cursor lands on the one isolated pose. The launch, predicted path and original 24 measurements stay the same. Switch back to 24 and the export marks this row as excluded. Both views omit every missing pose.

On the [36 complete frames](marker-gaps.csv) the labelled order wins uniquely. With SciPy 1.18.1 and OpenCV 5.1.0, rotation estimates agree within 0.000001° and centroid estimates within 0.0000001 m. Against the Motive export, raw points give 0.16–1.17 mm centroid differences and 0.04–0.64° normal differences. These are checks on two ways to use the same cameras. They do not measure absolute tracking accuracy.

The labelled marker errors span 0.94–1.81 mm RMS. None of the eight gaps pass.

| Missing pose | Best RMS (mm) | Result |
|---|---:|---|
| 170 | 1.88 | All 24 orders with four available points miss the limit |
| 191 | 3.09 | Outside |
| 192, 193, 195 | — | Only two complete points |
| 194 | 3.21 | Outside |
| 196 | 2.06 | Outside |
| 198 | 1.97 | Outside |

All five best orders use channels 7, 5 and 6, with the nearest alternative at least 9.37 mm away from a perfect fit. This makes a plausible assignment. The discrepancy on 170 is small, but the comparison uses the same limit throughout. No position, pose or score is supplied for these frames.

## Extra comparison on 197

The named pose on 197 passes the same check at 1.67 mm. At the reported pivot, the game is 11.2–22.7 cm high and TDisc is 14.3–24.1 cm high at this frame. Gravity alone ranges from 1.6 cm low to 8.7 cm high. The spin sign, launch, material and centre of mass remain uncertain. A vertical residual alone cannot identify an error in lift.

[All 96 comparisons](marker-check.csv) reproduce the [original scores](marker-origin.csv) on the common frames. Scoring 197 as well increases the position RMS by 2–6 mm across engines, launch windows, plate frames and centres. The largest error in each run stays the same. Across all three centres, every game and TDisc prediction remains high on 197. The original validation decision stands.

Use `python marker_gaps.py` for both tables, `python flight_lab.py` for the viewer input and `npm run build` for the offline player. The viewer uses only the plate calibration from the launch markers. The later rest calibration is a separate sensitivity check.
