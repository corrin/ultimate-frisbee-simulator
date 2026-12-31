import {
  axisBottom, axisLeft, extent, greatestIndex, line, max, scaleLinear, select, timer,
} from "d3";
import lens from "../examples/cross-view.json" with { type: "json" };
import { crossingOrder, crossingPeaks, crossingReplay, sides } from "./cross-throw.js";
import { fieldFootage } from "./field-view.js";
import { releaseDetails } from "./throw-order.js";
import { savedThrow, saveOrder } from "./throw-choices.js";

const el = (name) => document.getElementById("stereo" + name);
const gold = "#ffce63";
const length = (m) => !Number.isFinite(m) ? "—" : m < 1 ? (m * 100).toFixed(1) + " cm" : m.toFixed(2) + " m";
const spot = (layer, colour, size) => layer.append("circle").attr("r", size)
  .attr("fill", "none").attr("stroke", colour).attr("stroke-width", 1.45);

function angle(side, rows, images) {
  const [x, y, w, h] = lens[side].crop;
  const name = side === "left" ? "Left" : "Right";
  const box = select(el("Film")).append("figure").attr("id", "stereo" + name);
  const caption = box.append("figcaption");
  caption.append("b").text(name + " camera");
  const score = caption.append("span");
  const stage = box.append("div").attr("class", "camera");
  const photo = images && stage.append("img").attr("alt", name + " side of midfield, Q2");
  const graph = stage.append("svg").attr("viewBox", [x - 0.5, y - 0.5, w, h].join(" "));
  const badge = stage.append("span").attr("class", "badge");
  const warning = stage.append("span").attr("class", "prompt");
  const track = line().defined(Boolean);
  const marks = ["game", "spot"].map((key) => {
    const colour = key === "game" ? gold : "#fff";
    const tail = graph.append("path").attr("fill", "none").attr("stroke", colour)
      .attr("stroke-width", 1.15).attr("stroke-linecap", "round").attr("opacity", 0.8);
    const dots = rows.map((row) => row[side + "Camera"][key]);
    const dot = spot(graph, colour, key === "game" ? 9 : 6);
    return { key, tail, dots, dot };
  });
  const preload = images && new Image();
  return (i) => {
    const row = rows[i];
    const { frame, game } = row[side + "Camera"];
    if (photo) {
      if (!images[frame]) throw Error("Missing midfield exposure");
      photo.attr("src", "data:image/webp;base64," + images[frame]);
      const next = rows[i + 1]?.[side + "Camera"].frame;
      if (next) preload.src = "data:image/webp;base64," + images[next];
    }
    score.text(!row.shot ? "On ground" : row[side] == null ? "No centre marked" : length(row[side]) + " to sightline");
    badge.text((photo ? "Frame " : "Sightlines only · ") + frame);
    const edge = game && (game[0] < x ? "← Left of crop" : game[0] >= x + w ? "Right of crop →" :
      game[1] < y ? "Above crop ↑" : game[1] >= y + h ? "Below crop ↓" : "");
    warning.property("hidden", !edge).text(edge || "");
    for (const { tail, dots, dot } of marks) {
      const d = dots[i];
      tail.attr("d", track(dots.slice(0, i + 1)));
      dot.attr("visibility", d ? "visible" : "hidden");
      if (d) dot.attr("cx", d[0]).attr("cy", d[1]);
    }
  };
}

function profile(id, replay, height) {
  const { frames, rows } = replay;
  const svg = select(el(id)).attr("viewBox", "0 0 660 168");
  svg.selectAll("*").remove();
  const timing = el("Timing").checked;
  const fields = ["site", timing ? "earlier" : "shot"];
  const points = rows.flatMap((r) => fields.map((k) => r[k]).filter(Boolean));
  const down = height ? [0, frames.at(-1).time] : extent(points, (p) => p[2]).reverse();
  const up = height ? [0, max(points, (p) => p[1]) + 0.15] : extent(points.map((p) => p[0]).concat([51, 57]));
  const x = scaleLinear().domain(down).range([51, 626]);
  if (!height) x.nice(6);
  const y = scaleLinear().domain(up).nice(4).range([135, 12]);
  const fmt = (u) => (n) => n + " " + u;
  svg.append("g").attr("transform", "translate(0,135)").call(
    axisBottom(x).ticks(6).tickSize(4).tickPadding(6).tickFormat(fmt(height ? "s" : "m")));
  svg.append("g").attr("transform", "translate(51,0)").call(
    axisLeft(y).ticks(4).tickSize(-575).tickPadding(6).tickFormat(fmt("m")));
  svg.selectAll(".domain").remove();
  svg.selectAll(".tick text").attr("fill", "#c5dce6").attr("font-size", 13);
  svg.selectAll(".tick line").attr("stroke", "#314956");
  if (!height) {
    const mid = y(54.864);
    svg.append("path").attr("d", "M51," + mid + "h575").attr("stroke", "#8cead0")
      .attr("stroke-dasharray", "5 5").attr("opacity", 0.6);
  }
  const first = rows.find((d) => !d.fit);
  if (first && height && !timing) {
    svg.append("rect").attr("x", x(first.time)).attr("y", 12).attr("width", 626 - x(first.time))
      .attr("height", 123).attr("fill", "#d0bcff").attr("opacity", 0.09);
  }
  const marks = fields.map((key) => {
    const X = (r) => x(height ? r.time : r[key][2]);
    const Y = (r) => y(r[key][height ? 1 : 0]);
    const colour = key === "site" ? "#fff" : timing ? "#dbacff" : gold;
    const pair = key !== "shot";
    if (pair) svg.append("g").selectAll("circle").data(rows.filter((r) => r[key])).join("circle")
      .attr("cx", X).attr("cy", Y).attr("fill", colour).attr("r", 2.25).attr("opacity", 0.85);
    const trace = line().defined((r) => Boolean(r[key])).x(X).y(Y);
    const tail = pair ? null : svg.append("path").attr("fill", "none").attr("stroke", colour)
      .attr("stroke-width", 2.5);
    const dot = spot(svg, colour, pair ? 5 : 7).attr("stroke-width", 2.5);
    return { key, X, Y, dot, tail, trace };
  });
  return (i) => {
    const frame = frames[i];
    for (const { key, X, Y, dot, tail, trace } of marks) {
      const shown = frame[key];
      tail?.attr("d", trace(rows.filter((r) => r.i <= frame.i)));
      dot.attr("visibility", shown ? "visible" : "hidden");
      if (shown) dot.attr("cx", X(frame)).attr("cy", Y(frame));
    }
  };
}

function results(plan, replay, loaded) {
  const body = select(el("Score"));
  body.selectAll("*").remove();
  for (const fit of [true, false]) {
    const peak = crossingPeaks(replay, fit);
    if (!peak) continue;
    const tr = body.append("tr");
    tr.append("td").text(fit ? (loaded ? "Replay" : el("Range").value === "early" ? "Opening" : "Whole") : "Later");
    if (peak.ground != null) {
      tr.append("td").attr("colspan", 3).text("Ground at " + peak.ground.toFixed(3) + " s");
    } else {
      for (const key of [...sides, "space"]) tr.append("td").text(length(peak[key]));
    }
  }
  const { launch } = plan;
  const { speed, type, rpm, hand, elevationDeg } = releaseDetails(launch);
  const [x, h, y] = launch.position;
  el("Command").textContent = (hand === "R" ? "Right " : "Left ") + type + " · " +
    speed.toFixed(2) + " m/s · " + rpm.toFixed(0) + " rpm · " + elevationDeg.toFixed(1) +
    "° elevation. Start at " + x.toFixed(2) + " m along the field, " + y.toFixed(2) +
    " m across and " + h.toFixed(2) + " m high.";
  el("Reset").hidden = !loaded;
  el("FileStatus").textContent = loaded ? "Loaded order. The selected fit supplies the release point." :
    "An order contains the throw parameters. The starting point belongs to the simulation.";
  const single = sides.includes(el("Method").value);
  const transfer = (el("Fit").value === "TDisc") !== (el("Hz").value === "TDisc");
  el("Note").textContent = loaded ? "Loaded orders run in the game. Switch the release point to see how the same order travels." :
    transfer ? "The same launch runs in a different flight model. No parameters were fitted again." :
    single ? "The other camera checks the result. Check whether the fitted release could have come from O2." :
    el("Range").value === "early" ? "Only the first 0.98 s inform this order. The shaded interval tests the prediction." :
    "Both cameras inform this fit through the end of the pass. Select First second to withhold the finish.";
}

export function stereoPanel() {
  let replay, plan, updates, player, file, current = 0;
  function stop() {
    player?.stop();
    player = null;
    el("Go").textContent = "Play";
  }
  function display(i) {
    const row = replay.frames[i];
    current = i;
    el("Step").value = i;
    el("Back").disabled = i === 0;
    el("Next").disabled = i === replay.frames.length - 1;
    el("Time").textContent = row.time.toFixed(3) + " s / " + replay.frames.at(-1).time.toFixed(3) + " s";
    el("Phase").textContent = !row.shot ? "Disc on ground" : file ? "Loaded order" :
      i === 0 ? "Release estimate" : !row.fit ? "Forecast · later sightings withheld" : "Used for fitting";
    const timing = el("Timing").checked;
    el("Space").textContent = timing ? row.shift != null ? length(row.shift) + " shift" : "No paired sighting" :
      row.space != null ? length(row.space) + " apart" :
      row.shot ? "No paired sighting" : "Ground reached";
    el("Height").textContent = [row.site ? length(row.site[1]) + " estimated" : "",
      timing ? row.earlier ? length(row.earlier[1]) + " shifted" : "" : row.shot ? length(row.shot[1]) + " simulated" : ""].filter(Boolean).join("  ·  ");
    for (const render of updates) render(i);
  }
  function show() {
    stop();
    plan = crossingOrder(el("Method").value, el("Range").value === "early", el("Fit").value);
    el("Hz").querySelector('[value="TDisc"]').disabled = Boolean(file);
    if (file && el("Hz").value === "TDisc") el("Hz").value = "120";
    if (file) plan.launch = savedThrow(plan, file);
    const motor = el("Hz").value;
    replay = crossingReplay(plan, motor === "TDisc" ? motor : +motor);
    const photos = fieldFootage()?.cross;
    el("Film").replaceChildren();
    updates = sides.map((side) => angle(side, replay.frames, photos?.[side]));
    updates.push(profile("Map", replay, false), profile("Arc", replay, true));
    el("Step").max = replay.frames.length - 1;
    results(plan, replay, Boolean(file));
    const timing = el("Timing").checked;
    el("Key").textContent = timing ?
      "White uses the board timing. Purple pairs each right image with the preceding left exposure, 1/60 s earlier. The film and scores keep their original timing." :
      "Each white dot uses a paired sighting. Gold follows the simulated throw until it reaches the ground or the film ends.";
    const metric = timing ? "shift" : "space";
    const worst = greatestIndex(replay.frames, (f) => f[metric] ?? -1);
    el("Worst").textContent = timing ? "Peak timing shift" : "Peak 3D error";
    el("Worst").disabled = replay.frames[worst]?.[metric] == null;
    el("Worst").onclick = () => { stop(); display(worst); };
    display(current);
  }
  el("Fit").onchange = () => {
    el("Hz").value = !file && el("Fit").value === "TDisc" ? "TDisc" : "120";
    show();
  };
  el("Timing").onchange = el("Method").onchange = el("Range").onchange = el("Hz").onchange = show;
  el("Step").oninput = () => { stop(); display(+el("Step").value); };
  el("Rate").onchange = stop;
  el("Go").onclick = () => {
    if (player) return stop();
    if (current === replay.frames.length - 1) display(0);
    const start = current;
    el("Go").textContent = "Pause";
    player = timer((elapsed) => {
      const i = Math.min(replay.frames.length - 1, start + Math.floor(elapsed * +el("Rate").value / (2000 * lens.tick)));
      if (i !== current) display(i);
      if (i === replay.frames.length - 1) stop();
    });
  };
  el("Back").onclick = () => { stop(); display(current - 1); };
  el("Next").onclick = () => { stop(); display(current + 1); };
  el("Save").onclick = () => saveOrder({ clip: 1, number: 5 }, plan.launch);
  el("Load").onclick = () => el("File").click();
  el("Reset").onclick = () => { file = null; el("Fit").onchange(); };
  el("File").onchange = async () => {
    const [picked] = el("File").files;
    el("File").value = "";
    if (!picked) return;
    stop();
    try {
      if (picked.size > 4096) throw Error("Oversize throw order");
      const input = await picked.text();
      savedThrow(plan, input);
      file = input;
    } catch {
      el("FileStatus").textContent = "Couldn’t read this order. Use the JSON from Save order.";
      return;
    }
    show();
  };
  return { stop, show };
}
