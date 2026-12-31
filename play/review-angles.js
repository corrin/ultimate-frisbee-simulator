import { select } from "d3";
import sight from "../examples/wrist-window.json" with { type: "json" };

export function reviewAngles(run, method, hz, survey, shutters, locate, { $, cm, sec, name }) {
  const evidence = sight.readings[method][hz];
  const distances = sight.estimates[method];
  const at = (t) => Math.round(t * hz);
  const last = at(survey.at);
  const frames = [...new Set([...shutters, ...survey.frames])].filter((i) => i <= last).sort((a, b) => a - b);
  const feet = run.turf.map((players) => players.find((p) => p.id === 9));
  const steps = feet.slice(0, last).map((p) => Math.max(p.stepL, p.stepR));
  const stops = {
    Free: 0, Gather: run.jumps.findIndex((players) => players.find((p) => p.id === 9).state === "jump"),
    Takeoff: steps.indexOf(Math.max(...steps)), Reach: at(evidence.hands.find((p) => p.camera === "high").t),
    Wrist: at(sight.t), Before: at(survey.through), Overlap: last,
  };
  if (stops.Gather < 0 || survey.image(stops.Wrist / hz)?.frame !== sight.frame ||
      !shutters.includes(stops.Wrist) || last !== run.history.length - 1)
    throw Error("Incomplete O9 comparison");
  for (const [key, i] of Object.entries(stops)) $(key).onclick = () => locate(i, key === "Free" ? 12 : 9);
  const { models } = sight;
  $("Limits").textContent = "With the same two photographs, " + models.count +
    " pose models put the right wrist nearer in " + models.rightNearer + " of " + models.trials +
    " combinations of crop, lens, pan and rim. They place the wrists " + cm(models.low) + " to " +
    cm(models.high) + " apart. The hand marks give " + cm(distances[142].between) +
    " for this camera calibration. The combinations share images and are not independent votes.";
  const table = [
    ["Wider rim", 142], ["Brighter rim", 165], ["Simulation", hz],
  ];
  const rows = select("#physArms").selectAll("tr").data(table).join("tr");
  rows.selectAll("td").data(([name, key]) =>
    [name, ...["left", "right", "between"].map((k) => cm(distances[key][k]))]).join("td").text((v) => v);
  return {
    frames, inspect: stops.Wrist,
    show(index, active) {
      for (const [key, i] of Object.entries(stops)) $(key).setAttribute("aria-current", index === i);
      const exact = index === stops.Wrist;
      const paired = evidence.paired.find((p) => at(p.t) === index);
      const hands = evidence.hands.filter((p) => at(p.t) === index);
      const sky = survey.image(index / hz);
      const tick = run.jumps[index].find((p) => p.id === 9);
      const rim = $("Bright").checked ? 165 : 142;
      const evidenceAt = distances[rim];
      const lead = (r) => (r.left < r.right ? "left" : "right") + " wrist is " + cm(Math.abs(r.left - r.right)) + " nearer";
      $("Bright").disabled = !sky?.disc;
      $("Compare").hidden = !exact;
      $("Period").textContent = sec(index / hz) + " · " + hz + " Hz" + (active !== 9 ? " · following " +
        name(run.history[index].players.find((p) => p.id === active)) : "");
      let title, text, note;
      if (exact) {
        title = "Which wrist is nearer the disc?";
        text = (rim === 142 ? "Wider rim" : "Brighter rim") + " · the " + lead(evidenceAt) +
          ". In the simulation the " + lead(distances[hz]) + ".";
        note = "Changing just the broadcast disc mark moves the 3D centre " + cm(distances.separation) +
          ". Both estimates fit the two sightlines within " + cm(Math.max(distances[142].discRay, distances[165].discRay)) +
          ". First contact is unresolved.";
        $("CompareText").textContent = "At " + sec(sight.t) + " · sideline " + sight.video + " + broadcast " + sight.frame;
        rows.attr("aria-current", ([, k]) => k === rim);
      } else if (index === stops.Free) {
        title = "Did the disc leave O12’s hand here?";
        text = "The disc starts in free flight. Its nearest surface is already " + cm(evidence.free) +
          " from O12. This starting pose cannot demonstrate a release.";
        note = survey.envelope ?
          "The safety sphere flags O12 at release. The moving plate clears the forearm." :
          "The camera fit supplies a launch for the flight test. A player still has to produce that launch.";
      } else if (index === stops.Takeoff) {
        title = "Does the takeoff hold together?";
        const shoe = feet[index];
        text = "O9’s " + (shoe.stepL > shoe.stepR ? "left" : "right") + " ankle moves " + cm(steps[index]) +
          " in " + (1000 / hz).toFixed(2) + " ms. Step back one tick to see the change.";
        note = "Lowest point " + cm(Math.abs(shoe.low)) + (shoe.low < 0 ? " below" : " above") +
          " the turf. Foot support and jump timing remain unverified.";
      } else if (index === last) {
        title = "Did O9 take possession?";
        const touched = survey.leftGap === 0 ? "left" : "right";
        const clear = Math.max(survey.leftGap, survey.rightGap);
        text = (clear ? "The " + touched + " fingers overlap the disc. The other hand is " +
          (100 * clear).toFixed(2) + " cm clear." : "Both hands overlap the disc.") +
          " Attaching the disc to the proposed grip would move it " + cm(survey.shift) + ".";
        note = feet.some((p) => p.crossing) ?
          "O9’s hands cross earlier in this run. The approach fails the physical check." :
          "The hands stay separate on approach. Control of the spinning disc remains unverified. No catch awarded.";
      } else if (index === stops.Before) {
        title = "How close do the fingers get?";
        text = "The simulated hand is still " + (100 * survey.lastClear).toFixed(2) + " cm clear of the disc surface.";
        note = "The next pose overlaps. The recordings have already lost the separate disc.";
      } else if (hands.length) {
        title = "Does the simulated reach match the footage?";
        text = hands.map((p) => (p.camera === "high" ? "Broadcast " : "Sideline ") + p.frame +
          " · left " + cm(p.left) + " · right " + cm(p.right)).join("   /   ");
        note = "These are minimum wrist misses at each exposure. A single view cannot measure depth.";
      } else if (paired && rim === 142) {
        title = "Where is the disc in depth?";
        text = "Simulated centre to the two-camera estimate · " + cm(paired.stereo) + " at " + sec(paired.t) + ".";
        note = "This estimate depends on the clock, lens and disc mark. Each camera can agree more closely in projection.";
      } else {
        title = tick.airborne ? "O9 reaches for the pass" : tick.state === "jump" ? "O9 gathers for the jump" : "O9 runs under the pass";
        text = $("Leap").textContent;
        note = "Use the frame buttons for camera exposures or step one physics tick. Ground support remains unverified.";
      }
      $("Question").textContent = title;
      $("Reply").textContent = text;
      $("Confidence").textContent = note;
    },
  };
}
