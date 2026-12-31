import { techniques } from "./catch-choice.js";
import { csvFormat, extent, forceCollide, forceSimulation, forceX, forceY, line, rollup, scaleLinear, select, timer } from "d3";
import { MathUtils } from "three";
import sight from "../examples/wrist-window.json" with { type: "json" };
import { reviewAngles } from "./review-angles.js";
import { referencePass } from "./rehearse.js";
import { cameras, checkReach, receptionView } from "./reception-view.js";
import { groundReview, surfaceFilm } from "./surface-film.js";
import { target, wholeScore } from "./whole-score.js";
import { liveStates } from "./whole-output.js";
import { lineupLimits } from "./lineup-limits.js";
import { strideWindows } from "./stride-windows.js";
import { sunSights, teamEvidence } from "./sun-throws.js";
import { throwView } from "./throw-view.js";
import { exposureTicks } from "./pass-clock.js";
import { pitch } from "./motion-view.js";
import { fieldFootage, fieldLens, fieldPixels } from "./field-view.js";
import { passViewer, sideline } from "./bodycam.js";
import lens from "../examples/field-view.json" with { type: "json" };

const cases = PLAY_EVIDENCE;
const reviews = SURFACE_RECORDS;
const passes = ["pace", "jump", "sky", ...cameras];
const estimated = ["chase", "opening", ...passes];
const catchHelp = {
  pincer: "O9 tries a two-handed rim catch. O11 turns at 1.05 s. Field lines set the camera scale.",
  "pincer-feet": "O9 tries the same grip with the second camera fit. The safety sphere flags O12 at release. The moving rim clears the forearm.",
  broadcast: "The two-camera estimate guides O9’s run. The score table keeps the original O9 track and disc reference.",
  "broadcast-feet": "The second calibration also uses player positions from another clip. The score table keeps the original O9 track and disc reference.",
  pace: "O9 runs without a jump request and misses the high pass.",
  jump: "O9 reaches up and asks to jump at 1.10 s on the same cut. The disc passes the receiver.",
  sky: "O9 approaches along a route estimated from the head and shadow, then requests the same jump. The position score still uses O9’s published track.",
};
const results = PLAY_RESULTS;
const shirts = SHIRT_ANGLES;
const $ = (id) => document.getElementById("phys" + id);
const cm = (m) => Number.isFinite(m) ? (m * 100).toFixed(1) + " cm" : "—";
const sec = (d) => d.toFixed(3) + " s";
const ms = (v) => v.toFixed(2) + " m/s";
const name = (p) => (p.team ? "D" : "O") + p.id;
const ink = (p) => p.team ? "#ffad89" : "#84f0d8";
const gold = "#ffdb86";
const key = (p) => p.clip + "-" + (p.number ?? p.pass);
const help = {
  "5-1": "The early disc misses its camera sightline. D8 and O14 then intersect. The last safe time differs between physics rates.",
  "2-4": "Published lineups. The track puts D1 several metres away from the defender on film. Try the camera estimate at the same instant.",
  "5-2": "O6 reaches the disc. D8 stays close to the track but misses the recorded velocity during the cut. Possession remains unresolved.",
  "5-4": "D2 misses the recorded turn by over 40 cm. The disc still reaches O6, so arrival alone would hide the error.",
};
const stopLabel = (row) => {
  if (!row.stop) return "No touch by tag";
  if (!row.ids) return row.stop;
  const { plan } = cases.find((c) => key(c.plan) === key(row));
  const players = String(row.ids).split(" ").map((id) => name(plan.orders.find((p) => p.id === +id)));
  return row.stop + " · " + players.join(" and ");
};
const isLive = (row, s) => row.clip === s.clip && row.pass === s.pass && row.hz === s.hz;

// A full-field camera for the coach. The two marks are on the same
// calibrated rays as the original exposures, including the crop offset.
function gameView() {
  const images = fieldFootage();
  // These guides only identify the photographed runners for the spectator.
  const heads = rollup(CHASE_GUIDE, (points) => {
    points.sort((a, b) => a[1] - b[1]);
    return scaleLinear().domain(points.map((p) => p[1])).range(points.map((p) => p.slice(2))).clamp(true);
  }, (p) => p[0]);
  const main = fieldLens();
  const [W, H] = lens.size;
  const still = $("Still");
  let viewer;
  return (view, result, s, tick, runner, miss, cropCentre, first, survey) => {
    viewer ??= passViewer($("Screen"), 1120);
    const id = runner.id;
    $("FilmLabel").hidden = $("SimLabel").hidden = true;
    const high = (view === "Broadcast" || view === "Angles") && survey?.image(result.history[tick].t);
    const angles = view === "Angles";
    const local = angles && !!images?.[s.clip];
    $("Guides").parentElement.hidden = !local;
    const marks = angles && $("Guides").checked;
    const rings = !angles || $("Rings").checked;
    $("Source").hidden = view === "Side" || (angles ? !local : !images?.[high ? "broadcast" : s.clip]);
    $("Other").hidden = !local;
    $("HighLeft").hidden = $("HighRight").hidden = true;
    $("CutIn").hidden = true;
    $("SimText").textContent = "Simulation · " + (angles ? (high ? "broadcast" : "sideline") : tick + " / " + s.hz + " Hz");
    if (view === "Side") {
      $("Disc").hidden = true;
      viewer(result, tick, id, sideline(result, tick, id));
      return name(runner) + " · Simulated sideline view";
    }
    const pass = lens.passes[key(s)];
    const period = lens.rate[1] / lens.rate[0];
    const frame = result.history[tick];
    const n = first + Math.round(frame.t / period);
    const offset = (n - first) * period - frame.t;
    const right = survey?.right ?? main;
    const full = high ? survey.high : right;
    const w = +$("Zoom").value, h = w * H / W;
    const reach = survey && id === 9 && w === 288 && tick >= survey.frames[0];
    const aim = survey ? [runner.x, reach ? 2.08 : 1.28, runner.y] : cropCentre ??
      [runner.x - (miss?.dx ?? 0), 1, runner.y - (miss?.dy ?? 0)];
    function framing(camera) {
      const [cx, cy] = fieldPixels(camera, aim);
      return {
        x: MathUtils.clamp(Math.round(cx - w / 2), 0, W - w),
        y: MathUtils.clamp(Math.round(cy - h / 2), 0, H - h),
      };
    }
    const viewBox = framing(full);
    const crop = full.clone();
    crop.setViewOffset(W, H, viewBox.x, viewBox.y, w, h);
    viewer(result, tick, id, crop, survey?.light ?? pass.light);
    const ring = (node, uv, { x, y } = viewBox) => {
      const u = (uv?.[0] + 0.5 - x) / w, v = (uv?.[1] + 0.5 - y) / h;
      node.hidden = !(u >= 0 && u <= 1 && v >= 0 && v <= 1);
      if (node.hidden) return;
      node.style.left = (100 * u) + "%";
      node.style.top = (100 * v) + "%";
    };
    ring($("Disc"), rings && fieldPixels(full, frame.disc));
    if (key(s) === "2-4" && $("Labels").checked && !angles) {
      for (const tag of [$("SimLabel"), $("FilmLabel")]) {
        tag.textContent = name(runner);
        tag.style.color = ink(runner);
      }
      ring($("SimLabel"), fieldPixels(full, frame.landmarks.get(id).head));
      const guides = heads.get(id);
      if (!high && images && guides && n >= guides.domain()[0] && n <= guides.domain().at(-1))
        ring($("FilmLabel"), guides(n));
    }
    function photograph(node, source, number, { x, y }) {
      const data = images[source][number];
      if (!data) throw Error("Missing original exposure " + number);
      if (node.dataset.frame !== source + "-" + number) {
        node.hidden = true;
        node.onload = () => { node.hidden = false; };
        node.src = "data:image/webp;base64," + data;
        node.dataset.frame = source + "-" + number;
      } else node.hidden = !node.complete;
      Object.assign(node.style, {
        width: (100 * W / w) + "%", left: (-100 * x / w) + "%", top: (-100 * y / h) + "%",
      });
    }
    if (angles) {
      if (!local) return "The local Review file adds the recordings. Gold follows the simulated disc. The map shows all 14 simulated runners.";
      const delta = (v) => (v >= 0 ? "+" : "−") + Math.abs(1000 * v).toFixed(1) + " ms";
      const lower = high ? framing(right) : viewBox;
      photograph($("OtherStill"), s.clip, n, lower);
      $("OtherText").textContent = "Sideline " + n + " · " + delta(offset);
      ring($("OtherPlate"), rings && pass.disc[n], lower);
      ring($("LowLeft"), marks && sight.right[n]?.[0], lower);
      ring($("LowRight"), marks && sight.right[n]?.[1], lower);
      const missing = !images.broadcast || !high;
      $("CutIn").hidden = !missing;
      $("SourceText").textContent = missing ? "Broadcast" : "Broadcast " + high.frame + " · " + delta(high.offset);
      if (missing) {
        still.onload = null;
        delete still.dataset.frame;
        still.hidden = $("Plate").hidden = true;
        $("CutIn").textContent = images.broadcast ?
          "Broadcast joins the play at " + sec(survey.firstTime) : "Broadcast footage unavailable";
      } else {
        photograph(still, "broadcast", high.frame, viewBox);
        ring($("Plate"), rings && ($("Bright").checked ? sight.bright[high.frame] : high.disc));
        ring($("HighLeft"), marks && sight.high[high.frame]?.[0]);
        ring($("HighRight"), marks && sight.high[high.frame]?.[1]);
      }
      return [rings && "White · observed disc   /   Gold · simulated disc",
        marks && "Mint · O9 left wrist   /   Orange · right",
        "Times relative to the simulation"].filter(Boolean).join("   ·   ");
    }
    if ($("Source").hidden) return (high ? "Broadcast angle" : "Fitted game camera") +
      " · Gold marks the simulated disc. Add the recording to the local Review file for comparison.";
    photograph(still, high ? "broadcast" : s.clip, high ? high.frame : n, viewBox);
    $("SourceText").textContent = high ? "Broadcast · " + high.frame : "Recording · " + n;
    ring($("Plate"), high ? high.disc : pass.disc[n]);
    return "White marks the sighting when available, gold the simulated disc. Estimated time difference " +
      (1000 * (high ? high.delta : Math.abs(offset))).toFixed(1) + " ms.";
  };
}

function chart({ summary: s, ticks, exposures, lineups }, jump, extra) {
  const svg = select("#physTrace").attr("viewBox", "0 0 680 108");
  svg.selectAll("*").remove();
  const x = scaleLinear([0, s.duration], [49, 670]);
  const top = Math.max(0.14, s.playerPeak, s.jointDiscPeak, s.sharedRayPeak, extra.peak ?? 0) * 1.12;
  const y = scaleLinear([0, top], [94, 4]);
  svg.append("rect").attr("x", x(s.through)).attr("width", 670 - x(s.through))
    .attr("height", 108).attr("fill", "#334555");
  for (const d of [0, target]) {
    svg.append("path").attr("d", "M49 " + y(d) + "H670")
      .attr("stroke", d ? "#b9cad7" : "#668595").attr("stroke-dasharray", d ? "5 5" : "none");
    svg.append("text").attr("x", 7).attr("y", y(d) + 4).attr("font-size", 12)
      .attr("fill", "#cbdee0").text(d ? "10 cm" : "0");
  }
  const path = line().x((d) => x(d.t));
  for (const [k, color] of [["disc", gold], ["playerError", "#82e9d4"]])
    svg.append("path").attr("fill", "none").attr("stroke", color).attr("stroke-width", 2)
      .attr("d", path.defined((d) => d[k] !== null).y((d) => y(d[k]))(ticks));
  svg.selectAll("circle").data([...lineups, ...exposures.filter((d) => d.shared)]).join("circle")
    .attr("cx", (d) => x(d.t)).attr("cy", (d) => y(d.playerError ?? d.miss))
    .attr("r", 2.6).attr("fill", (d) => d.frame ? "#82e9d4" : d.depth ? gold : "#ddbaff")
    .append("title").text((d) => (d.frame ? "Lineup" : d.depth ? "Disc" : "Minimum sightline miss") +
      " · " + sec(d.t) + " · " + cm(d.playerError ?? d.miss));
  svg.append("g").selectAll("path").data(extra.samples).join("path")
    .attr("d", "M-3,0L0,-3L3,0L0,3Z").attr("fill", "none")
    .attr("transform", (d) => "translate(" + x(d.t) + "," + y(d.miss) + ")")
    .attr("stroke", "#ff9d81").attr("stroke-width", 1.5)
    .append("title").text((d) => "Disc and shadow · frame " + d.video + " · " + cm(d.miss));
  const bar = svg.append("line").attr("y1", 4).attr("y2", 101).attr("stroke", "white");
  svg.on("click", (e) => {
    const rect = svg.node().getBoundingClientRect();
    jump(Math.round(s.hz * x.invert(680 * (e.clientX - rect.left) / rect.width)));
  });
  return (t) => bar.attr("x1", x(t)).attr("x2", x(t));
}

function overhead(run, onSelect) {
  select("#physField").selectAll("*").remove();
  const layer = pitch("#physField");
  const all = run.history.flatMap((f) => [...f.players, { x: f.disc[0], y: f.disc[2] }]);
  const [left, right] = extent(all, (p) => p.x);
  const [up, down] = extent(all, (p) => p.y);
  const width = Math.max(24, right - left + 6, (down - up + 6) * 1.6);
  const size = width / 57;
  select("#physField").attr("viewBox",
    [(left + right - width) / 2, (up + down - width / 1.6) / 2, width, width / 1.6].join(" "));
  const actors = layer.selectAll(".runner").data(run.history[0].players, (d) => d.id)
    .join("g").attr("class", "runner").on("click", (_, p) => onSelect(p.id));
  actors.append("circle").attr("r", size * 0.75).attr("class", "target")
    .attr("stroke", "#ddbaff").attr("fill", "none").attr("stroke-width", size * 0.115);
  actors.append("line").attr("class", "velocity").attr("stroke", ink).attr("stroke-width", size * 0.14);
  actors.append("circle").attr("r", size * 0.46).attr("fill", ink).attr("class", "body");
  actors.append("path").attr("class", "facing").attr("stroke", "#fff").attr("stroke-width", size * 0.085);
  const names = layer.append("g").attr("pointer-events", "none");
  const labels = names.selectAll("text").data(run.history[0].players).join("text")
    .attr("fill", ink).attr("text-anchor", "middle").attr("dominant-baseline", "central")
    .attr("font-weight", 720).attr("font-size", size * 1.02)
    .attr("stroke", "#102d30").attr("stroke-width", size * 0.32).attr("paint-order", "stroke").text(name);
  const disc = layer.append("circle").attr("fill", gold).attr("r", size * 0.39)
    .attr("stroke", "#1b2932").attr("stroke-width", size * 0.13);
  const seen = layer.append("circle").attr("fill", "none").attr("r", size * 0.67)
    .attr("stroke", "white").attr("stroke-width", size * 0.10);
  const arrange = forceSimulation().stop()
    .force("x", forceX((d) => d.preferredX).strength(0.55))
    .force("y", forceY((d) => d.preferredY).strength(0.55))
    .force("space", forceCollide((d) => size * (d.fx === undefined ? 1.06 : 0.65)).iterations(3));
  return (frame, errors, focus, measured) => {
    const runners = actors.data(frame.players, (d) => d.id)
      .attr("transform", (d) => "translate(" + d.x + "," + d.y + ")");
    runners.select(".velocity").attr("x2", (p) => p.vx / 5).attr("y2", (p) => p.vy / 5);
    runners.select(".facing").attr("d", (p) => "M0 0l" +
      (size * Math.sin(p.facing) * 0.8) + " " + (size * Math.cos(p.facing) * 0.8));
    runners.select(".target").attr("visibility", errors.size ? "visible" : "hidden")
      .attr("cx", (p) => -errors.get(p.id)?.dx || 0).attr("cy", (p) => -errors.get(p.id)?.dy || 0);
    runners.select(".body").attr("stroke", (p) => p.id === focus ? "#fff" : "none")
      .attr("stroke-width", size * 0.23);
    const [x,, y] = frame.disc;
    const positions = frame.players.map((p) => ({
      x: p.x, preferredX: p.x, preferredY: p.y + (p.team ? 1 : -1) * size * 1.48,
    }));
    // Resolve label collisions on copies. No display forces act on runners.
    const obstacles = [...frame.players, { x, y }].map((p) => ({
      fx: p.x, fy: p.y, preferredX: p.x, preferredY: p.y,
    }));
    for (const p of positions) p.y = p.preferredY;
    arrange.nodes([...positions, ...obstacles]).alpha(1).tick(14);
    labels.data(positions).attr("x", (p) => p.x).attr("y", (p) => p.y);
    disc.attr("cx", x).attr("cy", y);
    seen.attr("visibility", measured ? "visible" : "hidden")
      .attr("cx", measured?.[0]).attr("cy", measured?.[1]);
  };
}

export function physicsPanel() {
  const view3d = gameView();
  const throws = throwView();
  const cache = new Map();
  let method, photos, throwKey, centres, firstVideo, strides, survey, review;
  let run, current, score, field, pointer, focused, trackDisc, playback, serial = 0;
  let index = 0, end = 0, ready = false, shutters = [];
  let view = document.getElementById("ufaFootage") ? "Film" : "Map";
  const switches = ["Map", "Film", "Broadcast", "Angles", "Side"];
  const controls = [...switches, "Chase", "Go", "Back", "Next", "Earlier", "Later", "Scrub", "Download", "Jump"];
  function proof(s) {
    const rows = select("#physProof").selectAll("tr")
      .data(results.filter((r) => r.method === method)).join("tr");
    rows.attr("aria-current", (r) => isLive(r, s));
    rows.selectAll("td").data((r) => [
      r.clip + " · " + r.pass,
      r.hz, r.sharedFrom == null ? "—" : sec(r.sharedThrough - r.sharedFrom),
      cm(r.jointPlayerPeak), cm(r.jointDiscPeak), stopLabel(r),
    ]).join("td").text((d) => d);
    for (const id of ["PassLink", "SpeedsLink"]) {
      const link = $(id);
      const prefix = passes.includes(method) ? "sweep-" + method + "-2-4-" + s.hz + "-" + s.variant : method;
      link.href = new URL(prefix + (id === "PassLink" ? "-play.csv" : "-players.csv"), link.href).href;
    }
  }

  const pause = () => {
    playback?.stop();
    playback = undefined;
    $("Go").textContent = "Play";
  };
  function stop() {
    pause();
    throws.stop();
    serial++;
  }
  function locate(i) {
    pause();
    index = MathUtils.clamp(i, 0, end);
    render();
  }
  function selectPlayer(id) {
    focused = id;
    render();
  }
  function render() {
    if (!ready) return;
    const s = score.summary, tick = score.ticks[index], f = run.history[index];
    const runner = f.players.find((p) => p.id === focused);
    const errors = new Map(tick?.errors.map((e) => [e.id, e]));
    const { first, worst, sampled: measured, rolling } = strides.get(focused);
    const sampled = tick?.measuredLineup;
    if (passes.includes(method)) {
      const state = run.jumps[index].find((p) => p.id === 9);
      const action = state.airborne ? "Airborne" : state.state === "jump" ? "Gather" : "Running";
      const { low, ankle, stepL, stepR } = run.turf[index].find((p) => p.id === focused);
      const distance = state.wristGap > 1 ? state.wristGap.toFixed(2) + " m" : cm(state.wristGap);
      $("Leap").textContent = "O9 · " + action + " · rise " + cm(state.lift) +
        (state.technique ? " · " + techniques[state.technique] +
          (state.hands === "both" ? "" : state.hands === "L" ? " (left)" : " (right)") : "") +
        " · closer wrist to disc centre " + distance + (!tick ? " · Under review" : "");
      $("Turf").textContent = name(runner) + " · lowest point " + cm(Math.abs(low)) +
        (low < 0 ? " below the turf" : " above the turf") + " · lower ankle " +
        cm(Math.abs(ankle)) + (ankle < 0 ? " below" : " above") +
        (index ? " · ankle travel this step " + cm(Math.max(stepL, stepR)) : "");
      $("Turf").classList.toggle("error", low < 0);
    }
    const over = tick == null;
    const guide = !over && tick.disc != null ? trackDisc(f.t) : null;
    $("Scrub").value = index;
    $("When").textContent = sec(f.t) + " · tick " + index;
    $("Back").disabled = index === 0;
    $("Next").disabled = index === end;
    if ((view === "Angles" && !review) || (view === "Broadcast" && (!survey || index < survey.frames[0]))) view = "Film";
    const frames = view === "Angles" ? review.frames :
      view === "Broadcast" ? survey.frames.filter((k) => k <= end) : shutters;
    $("Earlier").disabled = index <= frames[0];
    $("Later").disabled = index >= frames.at(-1);
    $("Earlier").onclick = () => locate(frames.findLast((i) => i < index) ?? frames[0]);
    $("Later").onclick = () => locate(frames.find((i) => i > index) ?? frames.at(-1));
    pointer(f.t);
    if (centres) {
      const defender = f.players.find((p) => p.id === 1), receiver = f.players.find((p) => p.id === 9);
      const gap = Math.hypot(defender.x - receiver.x, defender.y - receiver.y);
      $("Separation").textContent = over ? "Separation under review" :
        "Simulated D1 to O9 · " + gap.toFixed(2) + " m";
    }
    for (const k of switches) $(k).setAttribute("aria-pressed", view === k);
    const map = view === "Map";
    const angles = view === "Angles";
    const film = view === "Film" || view === "Broadcast";
    $("ZoomControls").hidden = !film && !angles;
    $("Stages").hidden = false;
    $("Layout").classList.toggle("paired", angles || (film && !!fieldFootage()?.[view === "Broadcast" ? "broadcast" : s.clip]));
    $("Stages").classList.toggle("estimates", angles && !fieldFootage()?.[s.clip]);
    $("Events").hidden = $("Review").hidden = $("FieldText").hidden = !angles;
    $("Layout").closest("#physicsPanel").classList.toggle("angles", angles);
    $("Nothing").hidden = true;
    $("Pitch").hidden = !(map || angles);
    $("Model").hidden = map;
    $("Field").style.display = map || angles ? "block" : "none";
    if (map || angles) field(f, errors, focused, guide);
    if (angles) review.show(index, focused);
    let message;
    if (map) {
      $("Source").hidden = $("Other").hidden = true;
      message = (sampled ? "10 Hz lineup" : "Between lineups") +
        " · Violet rings show tracks, coloured lines show motion and white ticks show facing. Gold is the disc.";
    } else {
      try {
        message = view3d(view, run, s, index, runner, errors.get(focused), centres?.get(focused)?.(f.t), firstVideo, survey);
      } catch (e) {
        console.warn(e);
        view = "Map";
        render();
        $("Status").textContent = "Camera unavailable. Showing the field.";
        return;
      }
    }
    if (!over && view === "Film" && shutters.includes(index)) {
      const n = firstVideo + shutters.indexOf(index);
      const sample = score.exposures.find((v) => v.video === n && v.shared);
      if (sample) message += " Exposure " + n + " · " +
        (sample.depth ? "3D miss " : "minimum miss ") + cm(sample.miss) + ".";
    }
    $("Status").textContent = over ? "Disputed state · Scoring stops before this tick." + (angles ? " " + message : "") : message;
    const playerMiss = errors.get(focused);
    select("#physRoster").selectAll("button")
      .attr("aria-pressed", (d) => d.id === focused)
      .select("b").text((d) => cm(errors.get(d.id)?.miss))
      .classed("error", (d) => errors.get(d.id)?.miss > target);
    $("Runner").textContent = name(runner) + (over ? " · under review" : " · " + cm(playerMiss.miss));
    const yaw = Math.atan2(Math.cos(runner.facing), Math.sin(runner.facing));
    $("Kinematics").textContent = over ? "No accepted state." :
      "Position (" + runner.x.toFixed(2) + ", " + runner.y.toFixed(2) + ") m · velocity (" +
      runner.vx.toFixed(2) + ", " + runner.vy.toFixed(2) + ") m/s · facing " +
      Math.round(MathUtils.radToDeg(yaw)) + "° from +x towards +y.";
    $("Delta").textContent = over ? "" :
      "Miss along x and y (" + (100 * playerMiss.dx).toFixed(1) + ", " + (100 * playerMiss.dy).toFixed(1) + ") cm.";
    const views = photos.filter((p) => p.id === focused);
    const photo = views.find((r) => r.tick === index);
    const next = views.find((r) => r.tick > index) ?? views[0];
    $("Sighting").hidden = !next || (views.length === 1 && !!photo);
    $("Sighting").textContent = next ? "Next shirt view · " + sec(next.t) : "";
    $("Sighting").onclick = next ? () => locate(next.tick) : null;
    if (photo) {
      const v = method === "registered" ? "before" : "after";
      const what = photo.set === "check" ?
        (estimated.includes(method) && focused === 6 ? "Development frame" : "Held-out frame") :
        "Fitting frame";
      $("Shoulders").textContent = what + " " + photo.video + " · shirt estimate " +
        Math.round(photo.estimate) + "°, simulated shoulders " + Math.round(photo[v]) +
        "° · " + Math.round(photo[v + "Error"]) + "° apart.";
    } else $("Shoulders").textContent = views.length ?
      "Shirt direction available at " + views.length + (views.length === 1 ? " exposure." : " exposures.") :
      "No reliable shirt view for this player.";
    const gap = (p) => p ? ms(p.gap) : "unavailable";
    $("Velocity").textContent = worst ?
      "100 ms mean velocity error · first " + gap(first) + " · worst between lineups " + gap(measured) +
      " · worst on interpolated ticks " + gap(rolling) + "." : "No complete 100 ms comparison.";
    $("Velocity").classList.toggle("error", worst?.gap > 0.5);
    $("Stride").hidden = !worst;
    if (worst) {
      $("Stride").textContent = "See worst interval · " + sec(worst.start) + " to " + sec(worst.end);
      $("Stride").onclick = () => locate(Math.round(worst.start * s.hz));
    }
    $("Worst").textContent = cm(tick?.playerError);
    $("WorstWho").textContent = tick?.player ?? "Unscored";
    $("Flight").textContent = cm(tick?.disc);
    $("Height").textContent = over ? "Unscored" : f.disc[1].toFixed(2) + " m high" + (guide ? "" : " · no depth check");
    $("Lead").textContent = cm(tick?.leadError);
    $("Pair").textContent = "O" + s.receiver + " over D" + s.mark;
    for (const [k, v] of [["Worst", tick?.playerError], ["Flight", tick?.disc], ["Lead", tick?.leadError]])
      $(k).classList.toggle("error", Math.abs(v) > target);
  }

  function play() {
    if (playback) return pause();
    if (index === end) index = 0;
    const from = index;
    playback = timer((elapsed) => {
      const next = Math.min(end, from + Math.floor(elapsed * +$("Pace").value * score.summary.hz / 1000));
      if (next !== index) {
        index = next;
        render();
      }
      if (index === end) pause();
    });
    $("Go").textContent = "Pause";
  }
  async function show(preset) {
    stop();
    const token = serial;
    const which = $("Play").value, hz = +$("Hz").value;
    const attempt = cases.find((p) => key(p.plan) === which);
    $("Estimate").hidden = $("Estimate").disabled = !attempt.chase;
    $("Comparison").hidden = !attempt.chase;
    $("Opening").hidden = $("Opening").disabled = !attempt.opening;
    for (const name of passes) {
      const opt = $("Method").querySelector('option[value="' + name + '"]');
      opt.hidden = opt.disabled = !attempt[name];
    }
    if ((!attempt.chase && $("Method").value === "chase") ||
        (["opening", ...passes].includes($("Method").value) && !attempt[$("Method").value])) $("Method").value = "facing";
    method = $("Method").value;
    const choice = which + "-" + method + "-" + hz;
    const chapter = ["angles", "hands", "catch"].includes(preset);
    if (chapter) {
      view = preset === "angles" ? "Angles" : preset === "hands" ? "Broadcast" : "Film";
      focused = 9;
      $("Bright").checked = false;
      $("Guides").checked = $("Rings").checked = true;
    }
    if (current === choice && ready) {
      if (chapter) locate(review?.inspect ?? Math.round(sight.t * hz));
      else render();
      return;
    }
    const keep = score && key(score.summary) === which;
    const trial = passes.includes(method);
    const earlier = method === "opening" || trial;
    $("Catch").hidden = !trial;
    $("Arrival").disabled = true;
    $("Rim").disabled = true;
    $("Angles").hidden = $("Rim").hidden = $("Broadcast").hidden = $("Survey").hidden = !cameras.includes(method);
    $("Review").hidden = $("Events").hidden = true;
    $("Stride").hidden = true;
    $("VelocityCount").textContent = "";
    $("Leap").textContent = "";
    $("Turf").textContent = "";
    const plan = method === "registered" ? attempt.plan : attempt[method];
    const first = plan.releaseVideo ?? lens.passes[which].video;
    survey = receptionView(method, hz, first);
    if (survey) {
      $("Survey").textContent = "Two cameras at the last clear sighting · O9’s horizontal miss " +
        cm(survey.runner) + ". Largest disc miss across five paired views " + cm(survey.stereo) +
        ". Worst distance to the withheld sightlines · sideline " + cm(survey.rightHeld) +
        ", broadcast " + cm(survey.highHeld) + ". At " + sec(survey.through) +
        " the nearest finger is " + (survey.lastClear * 100).toFixed(2) +
        " cm from the simulated disc. At " + sec(survey.at) +
        " the surfaces overlap. Taking possession would shift the disc " + cm(survey.shift) + ".";
    }
    const shift = keep ? (firstVideo - first) * lens.rate[1] / lens.rate[0] : 0;
    const inspect = Math.round((438 - first) * lens.rate[1] * hz / lens.rate[0]);
    const start = chapter ? inspect : keep ? Math.max(0, Math.round((index / score.summary.hz + shift) * hz)) : 0;
    if (trial && !keep && !chapter) view = survey ? "Broadcast" : "Film";
    if (!keep || hz !== score.summary.hz) cache.clear();
    ready = false;
    const { check } = attempt;
    const fromFilm = method === "chase" || earlier;
    const chaseTrack = earlier ? attempt.earlyTrack : attempt.chaseTrack;
    const published = earlier ? attempt.earlyPublished : attempt.track;
    const track = fromFilm ? chaseTrack : published;
    centres = chaseTrack && new Map([1, 4, 6, 9].map((id) => [id,
      scaleLinear().domain(track.map((r) => r.t)).range(chaseTrack.map((r, i) => {
        const a = r.players.find((p) => p.id === id);
        const b = published[i].players.find((p) => p.id === id);
        return [(a.x + b.x) / 2, 1, (a.y + b.y) / 2];
      })).clamp(true),
    ]));
    $("Chase").textContent = fromFilm ? "D1 · Show published track" : "D1 · Show camera estimate";
    $("Separation").textContent = "";
    if (throwKey !== which + "-" + hz + "-" + first + "-" + method) {
      throws.show(plan, check, hz);
      throwKey = which + "-" + hz + "-" + first + "-" + method;
    }
    const s = results.find((r) => r.method === method && key(r) === which && r.hz === hz);
    photos = shirts.filter((r) => isLive(r, s) && r.source === (fromFilm ? method : "facing")).sort((a, b) => a.tick - b.tick);
    $("Notice").textContent = trial ?
      "Experimental moving surfaces · D7 brakes beside O11. D1, D4 and O6 use camera estimates. " + catchHelp[method] :
      earlier ?
      "O12 starts at frame " + first + " with the disc already free. D1, D4 and O6 use the camera estimate. The hand release is unverified." : fromFilm ?
      "Camera estimate for D1, D4 and O6. Errors use these estimates. Depth remains uncertain." : help[which];
    const clashes = lineupLimits(track, plan.frame - Number(plan.lineupLag > 0));
    const tight = clashes.reduce((a, r) => !a || r.required > a.required ? r : a, null);
    $("Space").hidden = !trial && !tight;
    $("Space").textContent = trial ?
      "Checking foot support across the lineup…" :
      tight ? "Across the full reference, " + tight.a + " and " + tight.b +
      " come within " + cm(tight.gap) + " at " + sec(tight.t) + ". With " + cm(tight.space) +
      " required in the engine, at least one must miss by " + cm(tight.required) + " or more." : "";
    proof(s);
    $("Span").textContent = s.lineups + " of " + s.expectedLineups + " lineups · " +
      s.sharedExposures + " of " + s.exposures + " 3D disc sightings · " +
      s.sharedRays + " of " + s.rays + " additional sightlines.";
    $("First").textContent = s.firstBreach == null ?
      (s.stop == null ? "Within 10 cm of the reference to the last lineup. The receiver misses the disc." :
        "Within 10 cm of the team reference so far. The pass is incomplete.") :
      "Team reference · first miss above 10 cm by " + s.offender + " at " + sec(s.firstBreach) + ".";
    const extra = teamEvidence(plan, hz, s.through);
    $("Evidence").textContent = "Disc and shadow check · " + cm(extra.peak) + " peak over " +
      extra.count + " exposures." + (extra.first != null ? " Over 10 cm at " + sec(extra.first) + "." : "") +
      (extra.before ? " The replay skips " + extra.before + " earlier sightings." : "") +
      " Team release point · " + s.releaseGap.toFixed(2) + " m from " + s.thrower + " horizontally.";
    $("End").textContent = sec(s.duration);
    $("Stop").textContent = s.stop == null ?
      "No possible touch through the tag at " + sec(s.through) + ". O9 misses the disc." :
      (s.reviewAt != null && s.reviewAt < s.stopAt ?
      "Possible contact between ticks at " + sec(s.reviewAt) + ". " : "") +
      stopLabel(s) + " at " + sec(s.stopAt) +
      ". Last scored tick at " + sec(s.through) + ".";
    for (const id of controls) $(id).disabled = true;
    $("Sighting").hidden = true;
    for (const id of ["Runner","Kinematics","Velocity","Delta","Worst","Flight","Lead","Height","Pair","WorstWho","When","Shoulders"])
      $(id).textContent = "";
    $("Roster").replaceChildren();
    $("Trace").replaceChildren();
    $("Scrub").value = 0;
    $("Field").style.display = "none";
    $("Stages").hidden = true;
    $("Nothing").hidden = false;
    $("Nothing").textContent = trial ? "Loading checked player poses…" : "Preparing fourteen approach runs…";
    $("Status").textContent = (trial ? "Loading the contact review at " : "Replaying the throw locally at ") + hz + " Hz.";
    try {
      await new Promise(requestAnimationFrame);
      const options = {
        hz, bake: true, inspectBody: !!attempt.chase,
        progress: async (t) => {
          if (serial !== token) throw Error("Cancelled");
          $("Nothing").textContent = "Simulating all fourteen and the disc · " + sec(t);
          await new Promise(requestAnimationFrame);
        },
      };
      const next = cache.get(choice) ?? (trial ?
        await surfaceFilm(method.startsWith("pincer") ? reviews.pincers[hz] : reviews[hz], method, hz) : await referencePass(plan, options));
      if (serial !== token) return;
      if (survey) checkReach(next, survey);
      const verified = wholeScore(plan, check, track, next, hz, s.reviewAt == null ? undefined : { t: s.reviewAt });
      const summary = verified.summary;
      if (summary.stop !== s.stop || String(s.ids) !== summary.ids ||
          ["stopAt", "through", "playerPeak", "jointDiscPeak"].some((k) => Math.abs(s[k] - summary[k]) > 1e-6))
        throw Error("Live motion differs from the stored review. Scores withheld.");
      cache.set(choice, next);
      run = next;
      score = verified;
      strides = new Map(run.history[0].players.map(({ id }) => [id, strideWindows(score, id)]));
      const timed = [...strides.values()].filter((p) => p.worst);
      if (timed.length === 14) {
        const close = (key) => timed.filter((p) => p[key]?.gap <= 0.5).length;
        $("VelocityCount").textContent = "Within 0.5 m/s of the reference · " + close("first") +
          " of 14 on the first 100 ms · " + close("worst") + " of 14 on every scored 100 ms window.";
      }
      if (trial) {
        const { below, lowest, worst, crossed, firstCross } = groundReview(run.turf, s.through, hz);
        const handCheck = firstCross ? " " + crossed + " players have fingers passing through their other hand. " +
          "First seen at " + sec(firstCross.tick / hz) + "." : "";
        const runner = run.history[worst.tick].players.find((p) => p.id === worst.id);
        $("Space").textContent = "Position comparison only. " + below + " of 14 players have a shoe below the turf by up to " +
          cm(-lowest) + ". " + name(runner) + "’s " + (worst.side === "L" ? "left" : "right") +
          " ankle moves " + cm(worst.step) + " in one step at " + sec(worst.tick / hz) +
          "." + handCheck + " Clearance, release and possession remain unverified. The usual 64 cm rule stops play at the start.";
      }
      if (run.supportFault) {
        const { id, t, gap, side } = run.supportFault;
        const runner = run.history[0].players.find((p) => p.id === id);
        $("Space").hidden = false;
        $("Space").textContent += " Reference only. " + name(runner) + "’s planted " +
          (side === "L" ? "left" : "right") + " foot shifts " + cm(gap) + " at " + sec(t) + ".";
      }
      if (run.turnFault) {
        const { id, t, joint, angle } = run.turnFault;
        const runner = run.history[0].players.find((p) => p.id === id);
        $("Space").hidden = false;
        $("Space").textContent += " Reference only. " + name(runner) + " turns the " +
          joint + " joint " + Math.round(angle * 180 / Math.PI) + "° in one step at " + sec(t) + ".";
      }
      if (run.handFault) {
        const { id, t } = run.handFault;
        const runner = run.history[0].players.find((p) => p.id === id);
        $("Space").hidden = false;
        $("Space").textContent += " Reference only. " + name(runner) + "’s hands intersect at " +
          sec(t) + ". Later play is unverified.";
      }
      current = choice;
      firstVideo = first;
      end = score.ticks.length - Number(s.stop == null);
      shutters = exposureTicks(hz, end, lens.rate);
      review = survey && reviewAngles(run, method, hz, survey, shutters, (i, id) => {
        focused = id;
        locate(i);
      }, { $, cm, sec, name });
      index = Math.min(start, end);
      if (!keep) focused = trial ? 9 : which === "2-4" ? 7 : which === "5-4" ? 2 : which === "5-1" ? 8 : s.receiver;
      field = overhead(run, selectPlayer);
      const roster = [...run.history[0].players].sort((a, b) => a.team - b.team || a.id - b.id);
      const buttons = select("#physRoster").selectAll("button")
        .data(roster.slice(0, 7).flatMap((p, i) => [p, roster[i + 7]])).join("button")
        .on("click", (_, p) => selectPlayer(p.id));
      buttons.append("span").classed("off", (d) => !d.team).classed("def", (d) => d.team).text(name);
      buttons.append("b");
      pointer = chart(score, locate, extra);
      const paired = earlier && sunSights(plan, first).filter((row) => row.depth);
      trackDisc = earlier ? scaleLinear().domain(paired.map((p) => p.t))
        .range(paired.map((p) => [p.target.x, p.target.z])) :
        scaleLinear().domain(check.pairs.map((p) => p.t - plan.frame / 10))
        .range(check.pairs.map((p) => [p.x, p.y]));
      $("Nothing").textContent = "Disputed state · switch to a camera for inspection";
      $("Scrub").max = end;
      for (const id of controls) $(id).disabled = false;
      const breach = Math.min(s.firstBreach ?? Infinity, extra.first ?? Infinity);
      $("Rim").disabled = !survey;
      $("Rim").onclick = survey ? () => {
        focused = 9;
        view = "Broadcast";
        $("Zoom").value = "288";
        locate(end);
      } : null;
      $("Arrival").disabled = !trial;
      $("Arrival").onclick = () => {
        focused = 9;
        view = survey ? "Broadcast" : "Film";
        $("Zoom").value = survey ? "576" : "288";
        locate(inspect);
      };
      $("Jump").textContent = Number.isFinite(breach) ? "Inspect first miss" :
        s.stop == null ? "Inspect the last lineup" : "Inspect the stop";
      $("Jump").onclick = () => locate(Math.min(end, Math.ceil(breach * hz)));
      ready = true;
      render();
    } catch (e) {
      if (serial !== token) return;
      ready = false;
      $("Nothing").textContent = "Replay unavailable";
      $("Status").textContent = e.message;
      console.error(e);
    }
  }
  $("Chase").onclick = () => {
    if (!ready || !centres) return;
    focused = 1;
    view = "Film";
    $("Zoom").value = "576";
    $("Method").value = estimated.includes(method) ? "facing" : "chase";
    show();
  };
  $("Download").onclick = () => {
    pause();
    const link = document.createElement("a");
    const data = liveStates(run, score).map((r) => ({ ...r, orders: method,
      reference: estimated.includes(method) ? "crossing estimate" : "published" }));
    link.href = URL.createObjectURL(new Blob([csvFormat(data) + "\n"], { type: "text/csv" }));
    link.download = "UFA-" + current + "Hz.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  for (const k of switches) $(k).onclick = () => { view = k; render(); };
  $("Scrub").oninput = () => locate(+$("Scrub").value);
  $("Next").onclick = () => locate(index + 1);
  $("Back").onclick = () => locate(index - 1);
  $("Broadcast").onclick = () => {
    if (!survey || !ready) return;
    view = "Broadcast";
    locate(Math.max(index, survey.frames[0]));
  };
  $("Angles").onclick = () => {
    if (!ready || !review) return;
    view = "Angles";
    focused = 9;
    $("Zoom").value = "288";
    locate(review.inspect);
  };
  $("Guides").onchange = $("Rings").onchange = $("Bright").onchange = render;
  $("Go").onclick = play;
  $("Zoom").onchange = render;
  $("Labels").onchange = render;
  $("Pace").onchange = pause;
  $("Play").onchange = $("Hz").onchange = $("Method").onchange = show;
  return { show, stop };
}
