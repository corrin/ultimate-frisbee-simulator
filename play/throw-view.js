import { axisBottom, axisLeft, line, max, scaleLinear, select, timer } from "d3";
import { MathUtils, Vector3 } from "three";
import { savedThrow, sameStateTrials, throwChoices } from "./throw-choices.js";
import { fittedLaunch, isolatedThrow, observations, releaseDetails } from "./throw-order.js";
import { shutterFlight, throwCamera } from "./throw-camera.js";

const el = (key) => document.getElementById("throw" + key);
const degrees = (angle) => angle.toFixed(1) + "°";
const cm = (d) => (100 * d).toFixed(1) + " cm";
const gold = "#ffdb86";
const green = "#84f0d8";

// Both plots share the shutter clock. A single ray cannot locate the
// centre in depth and therefore has no mark on the height plot.
function arcPlot({ ticks, exposures }, error, reference) {
  const canvas = select(error ? "#throwError" : "#throwHeight");
  canvas.selectAll("*").remove();
  const high = error ? Math.max(12, 100 * (max(exposures, (e) => e.miss) ?? 0)) :
    Math.max(max(ticks, (p) => p.height) ?? 0, max(exposures, (e) => e.measured),
      max(reference?.TDisc.height ?? []) ?? 0);
  const x = scaleLinear([0, exposures.at(-1).t], [45, 498]);
  const y = scaleLinear([0, high * 1.06], [174, 32]).nice(5);
  canvas.append("g").attr("transform", "translate(0 174)").call(axisBottom(x).ticks(6)
    .tickFormat((t) => t.toFixed(1) + " s"));
  const left = canvas.append("g").attr("transform", "translate(45 0)").call(axisLeft(y).ticks(5)
    .tickSize(-453).tickPadding(7));
  left.selectAll("line").attr("opacity", 0.14);
  canvas.selectAll(".domain").attr("opacity", 0.35);
  canvas.append("text").attr("x", 15).attr("y", 21).attr("font-weight", 650)
    .text(error ? "Miss at each exposure · cm" : "Height above grass · m");
  if (error)
    canvas.append("path").attr("d", "M45," + y(10) + "H498").attr("stroke", "#ff9e85")
      .attr("stroke-dasharray", "5 4");
  else canvas.append("path").datum(ticks).attr("d", line().x((d) => x(d.t)).y((d) => y(d.height)))
    .attr("fill", "none").attr("stroke", gold).attr("stroke-width", 2.6);
  if (reference && !error)
    canvas.append("path").datum(reference.TDisc.height)
      .attr("d", line().x((_, i) => x(reference.clock[i])).y(y))
      .attr("fill", "none").attr("stroke", "#87c9ff").attr("stroke-width", 2.3)
      .attr("stroke-dasharray", "6 4");
  const marks = exposures.filter((e) => error ? e.miss != null : e.depth);
  canvas.append("g").selectAll("path").data(marks).join("path")
    .attr("d", (d) => d.depth ? "M-3,0A3,3 0 1,0 3,0A3,3 0 1,0 -3,0" : "M0,-4L4,0L0,4L-4,0Z")
    .attr("fill", (d) => d.depth ? green : "none")
    .attr("stroke", (d) => d.depth ? "#143e3c" : "#c9b2ff")
    .attr("stroke-width", (d) => d.depth ? 0.75 : 1.8)
    .attr("transform", (d) => "translate(" + x(d.t) + "," + y(error ? 100 * d.miss : d.measured) + ")")
    .append("title").text((d) => "Exposure " + d.video + " · " + d.t.toFixed(4) + " s · " +
      (error ? (d.depth ? "" : "at least ") + cm(d.miss) : d.measured.toFixed(3) + " m"));
  const guide = canvas.append("line").attr("y1", 32).attr("y2", 174).attr("stroke", "#fff")
    .attr("opacity", 0.65).attr("stroke-dasharray", "3 3");
  const dot = error ? null : canvas.append("circle").attr("fill", gold).attr("stroke", "#122632")
    .attr("stroke-width", 2).attr("r", 6);
  return (sample) => {
    guide.attr("x1", x(sample.t)).attr("x2", x(sample.t));
    dot?.attr("cx", x(sample.t)).attr("cy", y(sample.height))
      .attr("visibility", sample.height == null ? "hidden" : "visible");
  };
}

export function throwView() {
  let play, selection, release, clock, replay, file;
  const stop = () => {
    play?.stop();
    play = undefined;
    el("Start").textContent = "Throw at ¼ speed";
  };
  function choose(id) {
    const { plan } = clock;
    selection = throwChoices(plan, el("Site").value);
    const trials = sameStateTrials(plan);
    selection[0].trial = trials.find((r) => r.fit === "game");
    const trial = trials.find((r) => r.fit === "TDisc");
    selection.push({ id: "tdisc", launch: fittedLaunch(trial.order), label: "TDisc fit", trial });
    if (file) selection.push({ id: "file", launch: savedThrow(plan, file), label: "Loaded" });
    select("#throwChoice").selectAll("option").data(selection).join("option")
      .attr("value", (f) => f.id).text(({ label, launch: { order } }) =>
        (order.hand === "R" ? "Right " : "Left ") + order.type + (label ? " · " + label : ""));
    el("Choice").value = selection.find((r) => r.id === id)?.id ?? selection[0].id;
    simulate();
  }
  function simulate() {
    const { plan, check, hz } = clock;
    const entry = selection.find((f) => f.id === el("Choice").value);
    release = entry.launch;
    el("Site").disabled = entry.id === "file" || entry.id === "tdisc";
    el("LoadStatus").textContent = entry.id === "file" ?
      "Your order runs from this replay’s release point. Only the throw parameters come from the file." : "";
    const sight = observations(plan, check);
    const result = isolatedThrow(release, sight, hz);
    const { ground, exposures, ticks } = result;
    const params = releaseDetails(release);
    const values = [
      ["Speed", params.speed.toFixed(2) + " m/s"], ["Spin", Math.round(params.rpm) + " rpm"],
      ["Heading", degrees(MathUtils.euclideanModulo(params.headingDeg, 360))],
      ["Elevation", degrees(params.elevationDeg)], ["Bank trim", degrees(params.bankDeg)],
      ["Nose trim", degrees(params.noseDeg)],
    ];
    const numbers = select("#throwNumbers").selectAll("div").data(values).join("div");
    numbers.selectAll("small").data(([k]) => [k]).join("small").text((d) => d);
    numbers.selectAll("b").data(([, v]) => [v]).join("b").text((d) => d);
    const [x, h, y] = release.position;
    const offset = new Vector3(...release.position).distanceTo(new Vector3(...plan.launch.position));
    el("Origin").textContent = "Release at (" + x.toFixed(2) + ", " + y.toFixed(2) + ") m, " +
      h.toFixed(2) + " m high · " + cm(offset) + " from the team replay. Heading runs from +x toward +y. " +
      "Spin sign gives direction around the plate normal. The saved order excludes the starting position.";
    const peak = (depth) => max(exposures.filter((e) => e.depth === depth), (e) => e.miss);
    el("Readout").textContent = ground == null ?
      "Peak 3D miss " + cm(peak(true)) + " · largest sightline miss " + cm(peak(false)) +
      " · " + exposures.length + " exposures at " + hz + " Hz physics" :
      "Ground at " + ground.toFixed(3) + " s · " + exposures.filter((e) => e.miss != null).length +
      " of " + exposures.length + " exposures reached.";
    const { trial } = entry;
    el("Second").hidden = !trial;
    select("#throwCompare").selectAll("tr").classed("picked", (r) => r === trial);
    el("Cross").textContent = trial ?
      "The blue line joins TDisc’s heights at camera exposures, computed offline. " +
      "The gold curve runs locally at " + hz + " Hz. Both fits use the whole recording." :
      "The table compares the two reference releases. Select one to see TDisc’s height on the chart.";
    const height = arcPlot(result, false, trial), error = arcPlot(result, true);
    const views = shutterFlight(plan, release, exposures, trial, hz);
    const display = throwCamera(views, plan, (sample) => { height(sample); error(sample); });
    el("Observed").hidden = el("Movie").hidden;
    replay = (i) => {
      display(MathUtils.clamp(i, 0, views.length - 1));
      return i >= views.length - 1;
    };
    replay(0);
  }
  el("Start").onclick = () => {
    if (play) return stop();
    simulate();
    el("Start").textContent = "Stop throw";
    play = timer((ms) => {
      if (replay(Math.floor(ms * 30000 / (4000 * 1001)))) stop();
    });
  };
  el("Choice").onchange = () => { stop(); simulate(); };
  el("Frame").oninput = () => { stop(); replay(+el("Frame").value); };
  el("Prev").onclick = () => { stop(); replay(+el("Frame").value - 1); };
  el("Next").onclick = () => { stop(); replay(+el("Frame").value + 1); };
  el("Site").onchange = () => { stop(); choose(el("Choice").value); };
  el("Load").onclick = () => el("File").click();
  el("File").onchange = async () => {
    const [picked] = el("File").files;
    el("File").value = "";
    if (!picked) return;
    stop();
    try {
      if (picked.size > 4096) throw Error("Oversize throw order");
      const input = await picked.text();
      savedThrow(clock.plan, input);
      file = input;
    } catch {
      el("LoadStatus").textContent = "Couldn’t read that order. Use the JSON from Save order.";
      return;
    }
    choose("file");
  };
  el("Save").onclick = () => {
    const link = document.createElement("a");
    const file = JSON.stringify(release.order, null, 2) + "\n";
    link.href = URL.createObjectURL(new Blob([file], { type: "application/json" }));
    link.download = "UFA-" + clock.plan.clip + "-" + clock.plan.number + "-" +
      release.order.hand + "-" + release.order.type + ".json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  return {
    stop,
    show(plan, check, hz) {
      stop();
      clock = { plan, check, hz };
      el("Site").value = "shared";
      const rows = select("#throwCompare").selectAll("tr").data(sameStateTrials(plan)).join("tr");
      rows.selectAll("*").remove();
      rows.append("th").attr("scope", "row").append("button")
        .text((r) => r.fit === "game" ? "Game" : "TDisc")
        .on("click", (_, row) => { stop(); choose(row.fit === "game" ? selection[0].id : "tdisc"); });
      rows.selectAll("td").data((r) => [r.game, r.TDisc]).join("td")
        .text((run) => run.ground == null ? cm(run.peak) : "Ground at " + run.ground.toFixed(3) + " s");
      choose();
    },
  };
}
