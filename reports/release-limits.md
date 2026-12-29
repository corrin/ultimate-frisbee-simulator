# How much of a real throw can the game request?

**The default right-handed forehand cannot reach either reported
skilled group's mean spin.** The [fork's throw presets](https://github.com/corrin/disc/blob/5a1853074076aaf2768f99a95d404efb41d3d00c/src/sim/aero/Throws.ts#L59)
give 34–56 rad/s. The skilled groups averaged 72 and 81 rad/s on
distance throws. Both linear speeds lie inside the 11–25 m/s range.
The available spin range therefore blocks conclusions about hucks,
even if the flight solver can propagate a faster-spinning disc.

| Study and group | Speed (m/s) | Spin magnitude (rad/s) | Shortfall at best command (rad/s) |
|---|---:|---:|---:|
| Hummel, seven backhands from one thrower | 12.7 | 46.50 | 0 |
| Sasakawa and Sakurai, 10 skilled | 21.7 | 81.05 | 25.05 |
| Same study, 7 unskilled | 20.7 | 59.06 | 3.06 |
| Sasakawa, 27 skilled | 22.4 | 72.26 | 16.26 |
| Same study, 20 unskilled | 18.0 | 52.15 | 0 |

[Data and units](../examples/release-studies.csv) and
[command checks](release-range.csv) keep the reference groups
separate. A mean within range cannot establish that an athlete can
achieve the combination. A mean above the cap rules out representing
the full set. The groups may overlap between studies.

* [Hummel, section 4.4](https://morleyfielddgc.wordpress.com/wp-content/uploads/2009/04/hummelthesis.pdf)
  gives the speed and spin of one experienced thrower's laboratory
  backhands. These trials were well below his measured maximum speed.
* [Sasakawa and Sakurai](https://pubmed.ncbi.nlm.nih.gov/18972880/)
  used high-speed video and ten maximum-distance attempts per person.
  Convert revolutions per second to rad/s by multiplying by 2π.
* [Sasakawa's doctoral thesis, chapter 2 and table 2-1](https://chukyo-u.repo.nii.ac.jp/record/17161/files/05-03_%E7%AC%B9%E5%B7%9D%E6%85%B6_%E5%8D%9A%E5%A3%AB%E8%AB%96%E6%96%87.pdf)
  reports 175 g UltraStars with three lightweight top markers, indoor
  standing throws, ten trials each, 600 and 500 Hz captures, and
  release at 0.137 m separation of the middle fingertip and disc
  centre. Distance runs from the right toe to ground contact. Chapter
  3 and the [kinetic study](https://pubmed.ncbi.nlm.nih.gov/28633608/)
  report changes in spin during acceleration. A change in spin is
  distinct from the final spin.

## What the rates change

The study reports mean pitch, bank, attack and rates, but lacks the
full individual release states needed for a replay. Use the chapter 2
group means to stress the solvers over one second in still air. Start
at the O6 drill's 1.29 m grip height with velocity aligned downfield
in plan view. Neither the height nor the alignment is a measurement.
Use SciPy least squares to express the three study angles in the
upstream throw frame. Test the conversion against the published angles.
The study uses right, forward, up. DiscPhysics uses forward, left, up.
In body axes, supply roll rate, negative pitch rate and signed spin
through the measured-flight interface.

| Group and change from the closest command | Game, 120 Hz | TDisc |
|---|---:|---:|
| Skilled, spin only | 0.122 m | 0.178 m |
| Skilled, all three rates | 0.417 m | 0.455 m |
| Unskilled, spin only | 0.000 m | 0.000 m |
| Unskilled, all three rates | 1.010 m | 1.042 m |

Values are the distance between two predictions by the **same** engine
at one second. The [full comparison](release-rates.csv) includes the
240 Hz control and the [rejected FrisPy runs](flight-heading.md).
Averages of release variables do not specify the mean flight. Neither
distance from the command nor agreement between engines measures the
error against a real throw. Do not assign these rates to a short UFA
return, grant them to an athlete, or infer a catch from these trials.

## Reproduce

With the [flight checkouts](optitrack.md) run `python release_limits.py`,
`python flight_heading.py` and `python -m pytest -q test_release_limits.py`.
The [comparison](../release_limits.py) calls the fork's own throw routine
at both endpoints and uses SciPy to find the nearest command. No
aerodynamic coefficients or controller parameters depend on the study.
