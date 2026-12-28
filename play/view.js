import { select, line, range } from "d3";
import play from "../examples/lane.json" with { type: "json" };
import { run, cover, withLeadIn } from "./run.js";
import prefix from "../examples/lead-in.json" with { type: "json" };
import { components, arrival, standing } from "./disc.js";
import { score } from "./score.js";
import { sprintStart } from "./o9.js";

const reference = REFERENCE;
const $ = (id) => document.getElementById(id);
let base, grade, scenario, initial, engine;
const label = (p) => (p.team ? "D" : "O") + p.id;
const color = (p) => (p.team ? "#ffac86" : "#78edd5");
const path = line()
  .x((p) => p.x)
  .y((p) => p.y);
const svg = select("svg");
const clock = (t) => (play.start / 10 + t).toFixed(2) + " s";
const summary = ({ event: e }) =>
  e.kind +
  (e.ids ? " · " + e.ids.join(" / ") : "") +
  (e.t ? " at " + clock(e.t) : "");
let sweep,
  variant,
  script,
  active = false,
  wide = false,
  timer;
function compare() {
  scenario = structuredClone(play);
  scenario.moves.find((m) => m[1] === 2)[4] = $("pace").value;
  const model = $("model").value;
  engine = {
    original: components,
    arrival,
    standing,
    early: arrival,
    isolated: standing,
    shared: standing,
  }[model];
  initial = model === "early" ? EARLY : reference[0];
  if (model === "early") scenario = withLeadIn(scenario, prefix);
  if (model === "isolated" || model === "shared") {
    ({ initial, scenario } = sprintStart(
      scenario,
      reference[0],
      PAUSE_LINEUP,
      model === "isolated",
    ));
  }
  base = run(initial, scenario, engine);
  grade = score(reference, base);
  $("runner").textContent =
    "O9 path error (95th percentile) · " +
    grade.rows.find((p) => p.id === 9).p95.toFixed(2) +
    " m";
  $("setup").textContent =
    model === "isolated"
      ? "O9 starts at 12.5 s. The other 13 wait at their 13 s locations. This isolates the start and mixes recording times."
      : model === "shared"
        ? "Everyone starts at their 12.5 s locations. Only O9 moves before 13 s."
        : "Players start at rest at " +
          (model === "early" ? "12" : "13") +
          " s.";
  sweep = range(18).map((i) => {
    const at = i / 10;
    return { at, event: run(initial, cover(scenario, at), engine).event };
  });
  select("#sweep")
    .selectAll("button")
    .data(sweep)
    .join("button")
    .attr("title", summary)
    .attr("class", (d) =>
      d.event.kind === "Defensive reach"
        ? "def"
        : d.event.kind === "Offensive reach"
          ? "off"
          : "",
    )
    .html(
      (d) =>
        (13 + d.at).toFixed(1) +
        "<br>" +
        ({ Ground: "G", "Offensive reach": "O", "Defensive reach": "D" }[
          d.event.kind
        ] ?? "?"),
    )
    .on("click", (_, d) => {
      $("delay").value = d.at;
      $("time").value = 0;
      change();
      $("toggle").click();
    });
  select("tbody").selectAll("tr").remove();
  $("warning").textContent = grade.flagged
    ? "Reconstruction failed · tactics unverified"
    : "Accuracy unresolved";
  $("baseline").textContent = "Inferred · " + summary(base);
  $("gap").textContent = grade.observed.toFixed(2) + " m nearest defender";
  $("match").textContent =
    "At 14.8 s O2 has possession. The inferred play gives a gap of " +
    grade.predicted.toFixed(2) +
    " m. " +
    (grade.consistent
      ? "First reach agrees in time and identity."
      : "First reach misses the recorded transfer.");
  for (const r of grade.rows) {
    const tr = select("tbody").append("tr");
    tr.selectAll("td")
      .data([label(r), r.median, r.p95, r.worst, r.at, r.first])
      .join("td")
      .text((v) => (typeof v === "number" ? v.toFixed(2) : (v ?? "—")));
  }
  change();
}

function draw() {
  const i = +$("time").value;
  const { frames, event } = active ? variant : base;
  const frame = frames[i];
  const observed = reference[i];
  const r = wide ? 0.79 : 0.39;
  svg.selectAll("*").remove();
  svg.attr("viewBox", wide ? "18 2 46 30" : "37 17 21 14");
  for (const x of range(18, 65, 2))
    svg
      .append("path")
      .attr("d", "M" + x + " 0V36 M18 " + (x - 18) + "H64")
      .attr("stroke", "#22534c")
      .attr("stroke-width", 0.03);
  function trail(points, stroke, dash) {
    svg
      .append("path")
      .attr("d", path(points))
      .attr("fill", "none")
      .attr("stroke", stroke)
      .attr("stroke-width", r * 0.18)
      .attr("stroke-dasharray", dash)
      .attr("opacity", 0.8);
  }
  for (const [track, recorded] of [
    [reference, true],
    [frames, false],
  ]) {
    const past = track.slice(0, i + 1);
    if (recorded && !observed) continue;
    for (const p of track[i].players) {
      trail(
        past.map((f) => f.players.find((q) => q.id === p.id)),
        color(p),
        recorded ? ".18 .14" : null,
      );
      const g = svg
        .append("g")
        .attr("transform", "translate(" + p.x + "," + p.y + ")");
      g.append("circle")
        .attr("r", r)
        .attr("fill", recorded ? "none" : color(p))
        .attr("stroke", recorded ? color(p) : "#103d39")
        .attr("stroke-width", 0.06);
      g.append("title").text(
        label(p) +
          (recorded
            ? " recorded"
            : " · " +
              p.speed.toFixed(2) +
              " m/s · " +
              p.stamina.toFixed(2) +
              " stamina"),
      );
      if (!recorded)
        g.append("text")
          .attr("font-size", r * 1.22)
          .attr("text-anchor", "middle")
          .attr("dy", ".35em")
          .attr("font-weight", 750)
          .attr("fill", "#122a2f")
          .text(p.id);
    }
  }
  const points = frames
    .slice(0, i + 1)
    .map((f) => f.disc)
    .filter(Boolean);
  if (event.t <= frame.t) points.push(event);
  trail(points, "#fff");
  const d = points.at(-1);
  svg
    .append("rect")
    .attr("width", r)
    .attr("height", r)
    .attr("fill", "white")
    .attr(
      "transform",
      "translate(" +
        d.x +
        "," +
        d.y +
        ") rotate(45) translate(" +
        -r / 2 +
        "," +
        -r / 2 +
        ")",
    );
  $("clock").textContent = clock(frame.t);
  $("live").textContent =
    (frame.t >= event.t
      ? summary({ event })
      : frame.t < play.pass.at
        ? "Held by O7"
        : "Flying · " + frame.disc.height.toFixed(2) + " m high") +
    "   /   D1 speed " +
    frame.players.find((p) => p.id === 1).speed.toFixed(2) +
    " m/s";
}
function pause() {
  clearInterval(timer);
  timer = null;
  $("toggle").textContent = "Play";
}
function show(alternative) {
  pause();
  active = alternative;
  select("#sweep")
    .selectAll("button")
    .attr("aria-pressed", (d) => active && d.at === +$("delay").value);
  $("base").setAttribute("aria-pressed", !active);
  $("alt").setAttribute("aria-pressed", active);
  $("time").max = (active ? variant : base).frames.length - 1;
  draw();
}
function change() {
  const delay = +$("delay").value;
  script = cover(scenario, delay);
  variant = run(initial, script, engine);
  $("when").textContent = clock(delay);
  $("variation").textContent = "Cover · " + summary(variant);
  $("orders").textContent = JSON.stringify(
    { ...scenario, alternative: script.moves.at(-1) },
    null,
    1,
  ).replace(
    /\[\s+([^\[\]]+)\s+\]/g,
    (_, v) => "[" + v.replace(/\s/g, "") + "]",
  );
  show(true);
}
$("base").onclick = () => show(false);
$("alt").onclick = () => show(true);
$("delay").oninput = change;
$("pace").onchange = () => {
  const was = active;
  compare();
  show(was);
};
$("model").onchange = () => {
  if (["isolated", "shared"].includes($("model").value)) {
    wide = true;
    $("zoom").textContent = "Zoom in";
  }
  $("pace").onchange();
};
$("zoom").onclick = () => {
  wide = !wide;
  $("zoom").textContent = wide ? "Zoom in" : "All 14";
  draw();
};
$("time").oninput = () => {
  pause();
  draw();
};
$("toggle").onclick = () => {
  if (timer) return pause();
  const slider = $("time");
  if (slider.value === slider.max) slider.value = 0;
  draw();
  $("toggle").textContent = "Pause";
  timer = setInterval(() => {
    slider.stepUp();
    draw();
    if (slider.value === slider.max) pause();
  }, 200);
};
$("save").onclick = () => {
  const data = {
    revision: REVISION,
    model: $("model").value,
    initial,
    seed: "0x10c05eed",
    play: scenario,
    script,
    reference,
    base,
    variant,
    grade,
    sweep,
  };
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(data)], { type: "application/json" }),
  );
  a.download = "lane.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
compare();
$("time").value = 16;
show(false);
