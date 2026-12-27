# Human athletes, perception and defensive deception

## Which real data can constrain 7v7?

### Takeaway
Two public sets contain all 14 players. Use them to test how space opens and closes. Neither establishes what a thrower perceived or what would have happened had they chosen another pass. [UFATrack](https://github.com/open-starlab/UFATrack/) and [Nagoya study](https://arxiv.org/pdf/2508.17611).

### Cited Findings
- The [Nagoya University study, sections 2.1 and 2.2](https://arxiv.org/pdf/2508.17611) recorded a single university scrimmage, 64 possessions at 15 Hz with players and disc on a normalized 94 × 37 m field. The researchers kept 310 of 455 potential cuts after review, excluding some crowded movements. [VTCS repository](https://github.com/shunsuke-iwashita/VTCS) shows MIT and [64 input files](https://github.com/shunsuke-iwashita/VTCS/tree/main/data/input/UltimateTrack). Check data-specific permissions before redistribution.
- [UFATrack](https://github.com/open-starlab/UFATrack/) is CC BY 4.0. One Oakland–Salt Lake quarter yields 20 possessions, about 9.5 minutes at 10 Hz, with linked video at 30 fps. Players are on a 109.73 × 48.77 m field. Disc positions in flight are interpolated between possessions. No validation of flight, interception timing or hand location from those coordinates. Verify video reuse separately.
- [SpaceEval paper](https://arxiv.org/abs/2603.06585) and [MIT package](https://github.com/open-starlab/spaceEval) compare alternative spatial-control models on common tracking input. [CMU student analysis](https://www.stat.cmu.edu/capstoneresearch/spring2024/460files/team16.html) processed 84,595 UFA pass and throwaway records for 2023. Useful for distance and direction checks, with no unchosen alternatives in the pass records.
- [Australian selection study](https://researchonline.jcu.edu.au/81058/) tests 43 male Ultimate players on sprints, acceleration, changes of direction and jumps off different feet. Selection cutoffs are not maxima. [Australian U24 women’s study](https://research-repository.uwa.edu.au/en/publications/physical-demands-of-elite-womens-ultimate-frisbee-between-halves-/) followed nine players over 12 matches. Average stints of two minutes interspersed with long rests caution against a uniform fatigue penalty per minute of match time.

### Inferences
- Fit separate estimates by cohort. Keep metres and seconds, field boundaries and restart rules explicit. Hold out whole possessions, then whole teams/events, never random frames. Check tracker smoothing, apparent acceleration spikes and timing uncertainty. Do not pool these pitches by stretching athlete speeds. Use raw sequences including traffic and failures. SpaceEval provides an independent diagnostic, not ground truth or an objective to optimize.

### Gaps
- No verified open set found with synchronized gaze, limb pose, 3D flight, intended options, stall count, defensive cue and resulting decision in competitive WFDF Ultimate. Small, clustered samples cannot identify rare deception or fatigue effects.

## How should an athlete move and react?

### Takeaway
Start with measured constraints for repeated experiments. Use detailed biomechanics to challenge the movements on which a discovery depends. No validated drop-in Ultimate athlete identified.

### Cited Findings
- [OpenSim](https://github.com/opensim-org/opensim-core) offers musculoskeletal dynamics under Apache 2.0 with separate terms for contributed models. [DeepMind’s football paper](https://arxiv.org/abs/2105.12196) separates imitation-trained physical locomotion, sport skills and team tactics. [dm_control](https://github.com/google-deepmind/dm_control) includes multi-agent football and MuJoCo control under Apache 2.0. This is evidence for a training architecture, not validation of players throwing, marking or catching discs.
- [WFDF rules 2025–28](https://rules.wfdf.sport/wp-content/uploads/2025/03/WFDF-Rules-of-Ultimate-2025-2028-Pocket-Format.pdf), especially 11–12, 17–18, require attention to legal space, landing, avoiding contact before a bid, dangerous play, picks and marking restrictions. Rule 1.6.6 excludes calling for a pass from the opponent.
- [Brault et al. in PLOS ONE](https://journals.plos.org/plosone/article?id=10.1371%2Fjournal.pone.0037494) measured direction judgments and actual movement in virtual rugby sidesteps. Experts waited longer to move and made fewer errors. A useful experimental precedent. Do not import rugby reaction times into Ultimate.

### Inferences
- Fit correlated sprint, braking, lateral and backward movement limits by current speed, heading, plant side, turn angle and recovery. Validate multi-step reversals and braking distance. Predict a distribution of arrival times and reachable hand positions, conditional on approach, facing, jump preparation and previous commitments. Resolve touch separately from control and legal landing. Reject ghosting through opponents, instant re-jumps, free layouts, simultaneous sprint and maximal sideways reach, legalizing a dangerous play because no collision resulted, and mark geometry exploits. Escalate critical cuts and reaches to measured motion or OpenSim reconstruction. A more detailed uncalibrated body can still cheat.
- Decentralized actors should receive delayed, noisy, view-dependent observations and bounded communication. Include coarse head, shoulder and hip orientation plus motion history. Perception uncertainty should grow through occlusion. Do not expose future intended cuts, queued throws, hidden velocities or global action timestamps. Keep any central critic privileged only during training. Test a hidden-intent swap with identical observable history. Action distributions must remain indistinguishable until cues diverge. Probe whether synthetic pose can signal a fake with no mechanical cost. Restrict cues to executable motion.

### Gaps
- Obtain measured approach and plant sequences for matched and deceptive cuts, attempted catches including misses and deflections at known arrival speed, height and pressure, and mark response data. A cohort’s selection test or an animation library supplies no direct catch probabilities.

## How could we prove a defence induces bad throws?

### Takeaway
Separate perceived opportunity, commitment, realized completion and eventual point value. Verify each using people. This is a proposed experiment motivated by [the deception experiment](https://journals.plos.org/plosone/article?id=10.1371%2Fjournal.pone.0037494) and the limited coverage of [observed UFA pass records](https://www.stat.cmu.edu/capstoneresearch/spring2024/460files/team16.html).

### Cited Findings
- [Iwashita et al.](https://arxiv.org/abs/2508.17611) explore altered cut timing with rule-based counterfactuals and spatial value. These are modeled alternatives. [Brault et al.](https://journals.plos.org/plosone/article?id=10.1371%2Fjournal.pone.0037494) distinguish judgment from actual commitment.

### Inferences
- Begin with a thrower, mark, two receivers and two defenders, one viable reset, and a real stall. Randomize truthful tight cover, genuinely conceded lane and the same early opening followed by a feasible late recovery. Cross early cue and recovery timing wherever physically possible. A defender must read visible commitment, not the target variable. Include fakes, hold, reset and non-throws. Log when the cue becomes visible, defender plant, release and closure. Use unseen players with counterbalanced trials and test repeated exposures for adaptation.
- First test thrower-view clips occluded before release, recording chosen option, predicted success and decision time. Repeat live free-choice drills with real throwers. Separately randomize assigned attempts in matched legal situations to estimate executability independent of who accepted the bait. Forced and voluntary throws are different estimands. Compare misses, drops, blocks, throw errors and recovery distributions. Include mark pressure and athlete differences.
- Compare the proportion taking the exposed lane, the proportion of all trials ending in that turnover, and the overall point value including reset, other lanes and stalls. Use matched conditions, intervals clustered by thrower and session, prospective minimum useful effect and fresh holdout opponents. A lower conditional completion rate alone is selection-biased. A difficult deep pass may still be a good choice. Reject any claim that disappears against human choices, experienced opponents, realistic cue delays, admissible uncertainty or a new team. Verify surviving ideas in full 7v7.

### Gaps
- Validation against adaptive self-play and realistic human mistakes answer different questions. Report them separately. Until human trials exist, label any deception finding as a hypothesis only.
