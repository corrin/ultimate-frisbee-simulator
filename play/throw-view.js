import { axisBottom, axisLeft, line, max, scaleLinear, select, timer } from "d3";
import { MathUtils, Vector3 } from "three";
import { saveOrder, savedThrow, sameStateTrials, throwChoices } from "./throw-choices.js";
import { fittedLaunch, isolatedThrow, observations, releaseDetails } from "./throw-order.js";
import { shutterFlight, throwCamera } from "./throw-camera.js";
import { splitMiss, sunSights, timedReleases } from "./sun-throws.js";

const el = (key) => document.getElementById("throw" + key);
const degrees = (angle) => angle.toFixed(1) + "°";
const cm = (d) => Number.isFinite(d) ? (100 * d).toFixed(1) + " cm" : "—";
const gold = "#ffdb86";
const green = "#84f0d8";

// Both plots share the shutter clock. A single ray cannot locate the
// centre in depth and therefore has no mark on the height plot.
function arcPlot({ ticks, exposures }, error, reference, through) {
  const canvas = select(error ? "#throwError" : "#throwHeight");
  canvas.selectAll("*").remove();
  const high = error ? Math.max(12, 100 * (max(exposures, (e) => e.miss) ?? 0)) :
    Math.max(max(ticks, (p) => p.height) ?? 0, max(exposures, (e) => e.measured),
      max(reference?.TDisc.height ?? []) ?? 0);
  const x = scaleLinear([0, exposures.at(-1).t], [45, 498]);
  if (through != null) {
    const cut = x(exposures.find((e) => e.video === through).t);
    canvas.append("rect").attr("x", cut).attr("width", 498 - cut).attr("y", 32)
      .attr("height", 142).attr("fill", "#bb9aff").attr("opacity", 0.15);
    canvas.append("path").attr("d", "M" + cut + ",32V174").attr("stroke", "#cfbaff")
      .attr("stroke-dasharray", "4 4");
    canvas.append("text").attr("x", 498).attr("y", 21).attr("text-anchor", "end")
      .attr("style", "fill:#d8c9ff").text("Later frames");
  }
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
  const audit = () => el("Basis").value === "lines";
  const stop = () => {
    play?.stop();
    play = undefined;
    el("Start").textContent = "Throw at ¼ speed";
  };
  function choose(id) {
    const { plan } = clock;
    el("SiteLabel").hidden = el("Transfer").hidden = audit();
    el("Audit").hidden = !audit();
    el("ShadowLabel").hidden = !audit() || !document.getElementById("ufaFootage");
    if (audit()) {
      selection = timedReleases(plan);
      const tests = selection.filter((r) => r.method);
      const through = tests.find((r) => r.early).through;
      el("Cutoff").textContent = "Early orders use observations through frame " + through +
        ". The shaded part of each plot shows frames left out of the early fit. Full orders use all frames.";
      const rows = select("#throwTests").selectAll("tr").data(tests).join("tr");
      rows.selectAll("*").remove();
      rows.append("th").attr("scope", "row").append("button").text((r) => r.label)
        .on("click", (_, r) => { stop(); el("Choice").value = r.id; simulate(); });
      rows.selectAll("td").data((r) => {
        const { exposures, ground } = isolatedThrow(r.launch, sunSights(plan, r.video), clock.hz);
        const { fit, later } = splitMiss(exposures, r.through);
        return [cm(fit), ground != null ? "Ground" : cm(later)];
      }).join("td").text((d) => d);
    } else {
      selection = throwChoices(plan, el("Site").value);
      const trials = sameStateTrials(plan);
      selection[0].trial = trials.find((r) => r.fit === "game");
      const trial = trials.find((r) => r.fit === "TDisc");
      selection.push({ id: "tdisc", launch: fittedLaunch(trial.order), label: "TDisc fit", trial });
    }
    if (file) {
      const base = audit() ? selection[0] : plan;
      selection.push({ id: "file", launch: savedThrow(base, file), video: base.video, label: "Loaded" });
    }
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
      "Only the throw parameters come from your file. " +
      (audit() ? "The full midpoint fit supplies the release site." : "The team replay supplies the release site.") : "";
    const sight = audit() ? sunSights(plan, entry.video) : observations(plan, check);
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
    const lead = audit() ? selection.find((r) => r.id === "team").video - entry.video : 0;
    const when = lead > 0 ? Math.round(lead * 1001 / 30) + " ms before the team replay starts. " :
      cm(offset) + " from the team release point. ";
    el("Origin").textContent = "Release at (" + x.toFixed(2) + ", " + y.toFixed(2) + ") m, " +
      h.toFixed(2) + " m high · " + when + "Heading runs from +x toward +y. " +
      "Spin sign gives direction around the plate normal. The saved order excludes the starting position.";
    const peak = (depth) => max(exposures.filter((e) => e.depth === depth), (e) => e.miss);
    el("Readout").textContent = ground == null ? audit() ?
      "Peak miss " + cm(max(exposures, (r) => r.miss)) + " · disc line " + cm(max(exposures, (r) => r.plate)) +
      " · shadow line " + cm(max(exposures, (r) => r.shade)) + " · midpoint " + cm(max(exposures, (r) => r.point)) :
      "Peak 3D miss " + cm(peak(true)) + " · largest sightline miss " + cm(peak(false)) +
      " · " + exposures.length + " exposures at " + hz + " Hz physics" :
      "Ground at " + ground.toFixed(3) + " s · " + exposures.filter((e) => e.miss != null).length +
      " of " + exposures.length + " exposures reached.";
    const { trial } = entry;
    select("#throwTests").selectAll("tr").classed("picked", (r) => r === entry);
    if (audit()) {
      const start = selection[0].video;
      const earlier = sunSights(plan, start).length - sight.length;
      const split = entry.early && splitMiss(exposures, entry.through);
      const tail = split ? " Fit through frame " + entry.through + " · later peak " + cm(split.later) + "." : "";
      el("Limits").textContent = "From frame " + entry.video + " · " + sight.length + " exposures" +
        (entry.gap != null ? " · " + cm(entry.gap) + " horizontally from the tracked thrower" : "") +
        "." + tail + (earlier ? " This order starts after " + earlier + " earlier sightings." : "") +
        " The physical release is unverified.";
    } else el("Limits").textContent = "Using the team’s observation window and image-derived positions. " +
      "Switch to Disc and shadow for the extended checks.";
    el("Second").hidden = !trial;
    select("#throwCompare").selectAll("tr").classed("picked", (r) => r === trial);
    el("Cross").textContent = trial ?
      "The blue line joins TDisc’s heights at camera exposures, computed offline. " +
      "The gold curve runs locally at " + hz + " Hz. Both fits use the team reference." :
      "The table compares the two reference releases. Select one to see TDisc’s height on the chart.";
    const cut = entry.early ? entry.through : null;
    const height = arcPlot(result, false, trial, cut), error = arcPlot(result, true, null, cut);
    const shade = audit() && el("Shadow").checked;
    const views = shutterFlight(plan, release, exposures, trial, hz, entry.video, shade);
    const display = throwCamera(views, plan, (sample) => { height(sample); error(sample); });
    el("Observed").hidden = el("Movie").hidden;
    el("ShadeKey").hidden = !shade || el("Movie").hidden;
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
  el("Basis").onchange = () => { stop(); choose(); };
  el("Shadow").onchange = () => {
    const frame = +el("Frame").value;
    stop();
    simulate();
    replay(frame);
  };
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
  el("Save").onclick = () => saveOrder(clock.plan, release);
  return {
    stop,
    show(plan, check, hz) {
      stop();
      clock = { plan, check, hz };
      el("Basis").disabled = plan.releaseVideo !== undefined;
      if (el("Basis").disabled) el("Basis").value = "lines";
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
