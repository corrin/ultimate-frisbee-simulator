import { csvFormat, extent, forceCollide, forceSimulation, forceX, forceY, line, rollup, scaleLinear, select, timer } from "d3";
import { MathUtils } from "three";
import { rehearse } from "./rehearse.js";
import { target, wholeScore } from "./whole-score.js";
import { liveStates } from "./whole-output.js";
import { throwView } from "./throw-view.js";
import { exposureTicks } from "./pass-clock.js";
import { pitch } from "./motion-view.js";
import { fieldFootage, fieldLens, fieldPixels } from "./field-view.js";
import { passViewer, sideline } from "./bodycam.js";
import lens from "../examples/field-view.json" with { type: "json" };

const cases = PLAY_EVIDENCE;
const results = PLAY_RESULTS;
const speeds = PLAY_SPEEDS;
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
  const full = fieldLens(), crop = full.clone();
  const [W, H] = lens.size;
  const still = $("Still");
  let viewer;
  return (view, result, s, tick, runner, miss, cropCentre) => {
    viewer ??= passViewer($("Screen"), 1120);
    const id = runner.id;
    $("FilmLabel").hidden = $("SimLabel").hidden = true;
    $("Source").hidden = view !== "Film" || !images;
    $("SimText").textContent = "Simulation · " + tick + " / " + s.hz + " Hz";
    if (view === "Side") {
      $("Disc").hidden = true;
      viewer(result, tick, id, sideline(result, tick, id));
      return name(runner) + " · Simulated sideline view";
    }
    const pass = lens.passes[key(s)];
    const period = lens.rate[1] / lens.rate[0];
    const frame = result.history[tick];
    const n = pass.video + Math.round(frame.t / period);
    const difference = Math.abs((n - pass.video) * period - frame.t);
    // The comparison keeps both possible tracks in the same crop.
    const [cx, cy] = fieldPixels(full, cropCentre ??
      [runner.x - (miss?.dx ?? 0), 1, runner.y - (miss?.dy ?? 0)]);
    const w = +$("Zoom").value, h = w * H / W;
    const x = MathUtils.clamp(Math.round(cx - w / 2), 0, W - w);
    const y = MathUtils.clamp(Math.round(cy - h / 2), 0, H - h);
    crop.setViewOffset(W, H, x, y, w, h);
    viewer(result, tick, id, crop, pass.light);
    const ring = (node, uv) => {
      const u = (uv?.[0] + 0.5 - x) / w, v = (uv?.[1] + 0.5 - y) / h;
      node.hidden = !(u >= 0 && u <= 1 && v >= 0 && v <= 1);
      if (node.hidden) return;
      node.style.left = (100 * u) + "%";
      node.style.top = (100 * v) + "%";
    };
    ring($("Disc"), fieldPixels(full, frame.disc));
    if (key(s) === "2-4" && $("Labels").checked) {
      for (const tag of [$("SimLabel"), $("FilmLabel")]) {
        tag.textContent = name(runner);
        tag.style.color = ink(runner);
      }
      ring($("SimLabel"), fieldPixels(full, frame.landmarks.get(id).head));
      if (images && heads.has(id)) ring($("FilmLabel"), heads.get(id)(n));
    }
    if (!images) return "Fitted game camera · Gold marks the simulated disc. Original footage is in the local Review file.";
    if (!images[s.clip]?.[n]) throw Error("Missing original exposure " + n);
    if (still.dataset.frame !== s.clip + "-" + n) {
      still.hidden = true;
      still.onload = () => { still.hidden = false; };
      still.src = "data:image/webp;base64," + images[s.clip][n];
      still.dataset.frame = s.clip + "-" + n;
    }
    Object.assign(still.style, {
      width: (100 * W / w) + "%", left: (-100 * x / w) + "%", top: (-100 * y / h) + "%",
    });
    $("SourceText").textContent = "Recording · " + n;
    ring($("Plate"), pass.disc[n]);
    return "White marks the sighting when available, gold the simulated disc. Estimated time difference " +
      (1000 * difference).toFixed(1) + " ms.";
  };
}

function chart({ summary: s, ticks, exposures, lineups }, jump) {
  const svg = select("#physTrace").attr("viewBox", "0 0 680 108");
  svg.selectAll("*").remove();
  const x = scaleLinear([0, s.duration], [49, 670]);
  const top = Math.max(0.14, s.playerPeak, s.jointDiscPeak, s.sharedRayPeak) * 1.12;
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
  let method, photos, throwKey, centres;
  let run, current, score, field, pointer, focused, trackDisc, playback, serial = 0;
  let index = 0, end = 0, ready = false, shutters = [];
  let view = document.getElementById("ufaFootage") ? "Film" : "Map";
  const switches = ["Map", "Film", "Side"];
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
      link.setAttribute("href", link.getAttribute("href").replace(/(facing|registered|chase)-/, method + "-"));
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
    const evidence = speeds.find((p) => p.method === method && isLive(p, s) && p.id === focused);
    const sampled = tick?.measuredLineup;
    const over = tick == null;
    const guide = !over && tick.disc != null ? trackDisc(f.t) : null;
    $("Scrub").value = index;
    $("When").textContent = sec(f.t) + " · tick " + index;
    $("Back").disabled = index === 0;
    $("Next").disabled = index === end;
    $("Earlier").disabled = index === 0;
    $("Later").disabled = index >= shutters.at(-1);
    pointer(f.t);
    if (centres) {
      const defender = f.players.find((p) => p.id === 1), receiver = f.players.find((p) => p.id === 9);
      const gap = Math.hypot(defender.x - receiver.x, defender.y - receiver.y);
      $("Separation").textContent = over ? "Separation under review" :
        "Simulated D1 to O9 · " + gap.toFixed(2) + " m";
    }
    for (const k of switches) $(k).setAttribute("aria-pressed", view === k);
    const map = view === "Map";
    $("ZoomControls").hidden = view !== "Film";
    $("Stages").hidden = map;
    $("Layout").classList.toggle("paired", view === "Film" && !!document.getElementById("ufaFootage"));
    $("Nothing").hidden = true;
    $("Field").style.display = map ? "block" : "none";
    let message;
    if (map) {
      field(f, errors, focused, guide);
      message = (sampled ? "10 Hz lineup" : "Between lineups") +
        " · Violet rings show tracks, coloured lines show motion and white ticks show facing. Gold is the disc.";
    } else {
      try {
        message = view3d(view, run, s, index, runner, errors.get(focused), centres?.get(focused)?.(f.t));
      } catch (e) {
        console.warn(e);
        view = "Map";
        render();
        $("Status").textContent = "Camera unavailable. Showing the field.";
        return;
      }
    }
    if (!over && view === "Film" && shutters.includes(index)) {
      const n = lens.passes[key(s)].video + shutters.indexOf(index);
      const sample = score.exposures.find((v) => v.video === n && v.shared);
      if (sample) message += " Exposure " + n + " · " +
        (sample.depth ? "3D miss " : "minimum miss ") + cm(sample.miss) + ".";
    }
    $("Status").textContent = over ? "Disputed state · Scoring stops before this tick." : message;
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
        (method === "chase" && focused === 6 ? "Development frame" : "Held-out frame") :
        "Fitting frame";
      $("Shoulders").textContent = what + " " + photo.video + " · shirt estimate " +
        Math.round(photo.estimate) + "°, simulated shoulders " + Math.round(photo[v]) +
        "° · " + Math.round(photo[v + "Error"]) + "° apart.";
    } else $("Shoulders").textContent = views.length ?
      "Shirt direction available at " + views.length + (views.length === 1 ? " exposure." : " exposures.") :
      "No reliable shirt view for this player.";
    $("Velocity").textContent = Number.isFinite(evidence.worstObserved100ms) ?
      "Worst 100 ms velocity error between lineups · " + ms(evidence.worstObserved100ms) : "No complete 100 ms comparison.";
    $("Velocity").classList.toggle("error", evidence.worstObserved100ms > 0.5);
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
  async function show() {
    stop();
    const token = serial;
    const which = $("Play").value, hz = +$("Hz").value;
    const attempt = cases.find((p) => key(p.plan) === which);
    $("Estimate").hidden = $("Estimate").disabled = !attempt.chase;
    $("Comparison").hidden = !attempt.chase;
    if (!attempt.chase && $("Method").value === "chase") $("Method").value = "facing";
    method = $("Method").value;
    const choice = which + "-" + method + "-" + hz;
    if (current === choice && ready) return render();
    const keep = score && key(score.summary) === which;
    const start = keep ? Math.round(index * hz / score.summary.hz) : 0;
    if (!keep || hz !== score.summary.hz) cache.clear();
    ready = false;
    const { check, chaseTrack } = attempt;
    const fromFilm = method === "chase";
    const track = fromFilm ? chaseTrack : attempt.track;
    const plan = method === "registered" ? attempt.plan : attempt[method];
    centres = chaseTrack && new Map([1, 4, 6].map((id) => [id,
      scaleLinear().domain(track.map((r) => r.t)).range(chaseTrack.map((r, i) => {
        const a = r.players.find((p) => p.id === id);
        const b = attempt.track[i].players.find((p) => p.id === id);
        return [(a.x + b.x) / 2, 1, (a.y + b.y) / 2];
      })).clamp(true),
    ]));
    $("Chase").textContent = fromFilm ? "D1 · Show published track" : "D1 · Show camera estimate";
    $("Separation").textContent = "";
    if (throwKey !== which + "-" + hz) {
      throws.show(plan, check, hz);
      throwKey = which + "-" + hz;
    }
    const s = results.find((r) => r.method === method && key(r) === which && r.hz === hz);
    photos = shirts.filter((r) => isLive(r, s) && r.source === (fromFilm ? "chase" : "facing")).sort((a, b) => a.tick - b.tick);
    $("Notice").textContent = fromFilm ?
      "Camera estimate for D1, D4 and O6. Errors use these estimates. Depth remains uncertain." : help[which];
    proof(s);
    $("Span").textContent = s.lineups + " of " + s.expectedLineups + " lineups · " +
      s.sharedExposures + " of " + s.exposures + " 3D disc sightings · " +
      s.sharedRays + " of " + s.rays + " additional sightlines.";
    $("First").textContent = s.firstBreach == null ?
      "No position breach in the scored part. This pass is incomplete." :
      "First miss above 10 cm · " + s.offender + " at " + sec(s.firstBreach) + ".";
    $("End").textContent = sec(s.duration);
    $("Stop").textContent = (s.reviewAt != null && s.reviewAt < s.stopAt ?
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
    $("Nothing").textContent = "Preparing fourteen approach runs…";
    $("Status").textContent = "Replaying the throw locally at " + hz + " Hz.";
    try {
      await new Promise(requestAnimationFrame);
      const next = cache.get(choice) ?? await rehearse(plan, {
        hz, bake: true, inspectBody: !!attempt.chase,
        progress: async (t) => {
          if (serial !== token) throw Error("Cancelled");
          $("Nothing").textContent = "Simulating all fourteen and the disc · " + sec(t);
          await new Promise(requestAnimationFrame);
        },
      });
      if (serial !== token) return;
      const verified = wholeScore(plan, check, track, next, hz, s.reviewAt == null ? undefined : { t: s.reviewAt });
      const summary = verified.summary;
      if (summary.stop !== s.stop || String(s.ids) !== summary.ids ||
          ["stopAt", "through", "playerPeak", "jointDiscPeak"].some((k) => Math.abs(s[k] - summary[k]) > 1e-6))
        throw Error("Live motion differs from the stored review. Scores withheld.");
      cache.set(choice, next);
      run = next;
      score = verified;
      current = choice;
      end = score.ticks.length;
      shutters = exposureTicks(hz, end, lens.rate);
      index = Math.min(start, end);
      if (!keep) focused = which === "2-4" ? 7 : which === "5-4" ? 2 : which === "5-1" ? 8 : s.receiver;
      field = overhead(run, selectPlayer);
      const roster = [...run.history[0].players].sort((a, b) => a.team - b.team || a.id - b.id);
      const buttons = select("#physRoster").selectAll("button")
        .data(roster.slice(0, 7).flatMap((p, i) => [p, roster[i + 7]])).join("button")
        .on("click", (_, p) => selectPlayer(p.id));
      buttons.append("span").classed("off", (d) => !d.team).classed("def", (d) => d.team).text(name);
      buttons.append("b");
      pointer = chart(score, locate);
      trackDisc = scaleLinear().domain(check.pairs.map((p) => p.t - plan.frame / 10))
        .range(check.pairs.map((p) => [p.x, p.y]));
      $("Nothing").textContent = "Disputed state · switch to a camera for inspection";
      $("Scrub").max = end;
      for (const id of controls) $(id).disabled = false;
      $("Jump").textContent = s.firstBreach == null ? "Inspect the stop" : "Inspect first miss";
      $("Jump").onclick = () => locate(s.firstBreach == null ? end : Math.ceil(s.firstBreach * hz));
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
    $("Method").value = method === "chase" ? "facing" : "chase";
    show();
  };
  $("Download").onclick = () => {
    pause();
    const link = document.createElement("a");
    const data = liveStates(run, score).map((r) => ({ ...r, orders: method,
      reference: method === "chase" ? "crossing estimate" : "published" }));
    link.href = URL.createObjectURL(new Blob([csvFormat(data) + "\n"], { type: "text/csv" }));
    link.download = "UFA-" + current + "Hz.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  for (const k of switches) $(k).onclick = () => { view = k; render(); };
  $("Scrub").oninput = () => locate(+$("Scrub").value);
  $("Next").onclick = () => locate(index + 1);
  $("Back").onclick = () => locate(index - 1);
  $("Earlier").onclick = () => locate(shutters.findLast((i) => i < index) ?? 0);
  $("Later").onclick = () => locate(shutters.find((i) => i > index) ?? end);
  $("Go").onclick = play;
  $("Zoom").onchange = render;
  $("Labels").onchange = render;
  $("Pace").onchange = pause;
  $("Play").onchange = $("Hz").onchange = $("Method").onchange = show;
  return { show, stop };
}
