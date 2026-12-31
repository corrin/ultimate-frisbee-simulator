import { catchesPanel } from "./catches-view.js";
import { reactive } from "./sight.js";
import { motionPanel } from "./motion-view.js";
import { cutPanel } from "./cut-view.js";
import { flightPanel } from "./flight-view.js";
import { readPanel } from "./read-view.js";
import { stereoPanel } from "./stereo-view.js";
import { physicsPanel } from "./physics-view.js";
import { swingPanel } from "./swing-view.js";
import { gripRelease, gripStops, heldPlane, probeGrip } from "./hands.js";
import { releaseReview } from "./handoff.js";
import { orderCheck, reversedRun } from "./order-check.js";
import { select, line, range, quantile, extent } from "d3";
import { playMatchup, crossing, holdWidth } from "./spacing.js";
import { receiverRun } from "./receiver.js";
import play from "../examples/lane.json" with { type: "json" };
import { run, cover, withLeadIn } from "./run.js";
import prefix from "../examples/lead-in.json" with { type: "json" };
import { components, arrival, standing, settled } from "./disc.js";
import { score } from "./score.js";
import { sprintStart } from "./o9.js";
import { bodycam } from "./bodycam.js";
import bendOrders from "../examples/bend-orders.json" with { type: "json" };
import { laneTurns } from "./lane-turns.js";
import { route, bend } from "./bends.js";

import {
  possessionReview,
  retrySensitive,
  capturePass,
  catchSeeds,
  contest,
} from "./contest.js";
const reference = REFERENCE;
function trial(plan) {
  const trace = capturePass(initial, plan, engine);
  const ruling = contest(trace, catchSeeds(1)[0]);
  return {
    ...ruling,
    retryChanged: retrySensitive(trace, ruling),
    attempt: trace.attempt,
    releaseReview: releaseReview(trace.attempt),
    contact: trace.contact,
    firstShift: trace.firstShift,
    firstCutExit: trace.firstCutExit,
  };
}
function possessionAt(result, at, i) {
  const label = (id) =>
    id == null
      ? "none"
      : (initial.players.find((p) => p.id === id).team === 0 ? "O" : "D") + id;
  const r = result.trial;
  const tag = reference[i] ? label(reference[i].holder) : "outside clip";
  const status =
    at < (result.releaseTime ?? result.attempt?.t ?? Infinity)
      ? label(initial.holder)
      : r.t == null
        ? "unresolved"
        : at < r.t
          ? "in flight"
          : r.outcome + " at " + clock(r.t) + " / holder " + label(r.holder);
  const reason = result.orderCheck.unstable
    ? "order sensitive"
    : (possessionReview(r, r, at) ??
      (r.retryChanged && r.t <= at ? "retry timing" : undefined));
  return (
    "Recorded tag " +
    tag +
    " | Simulated " +
    (reason ? "unresolved / " + reason : status)
  );
}
const $ = (id) => document.getElementById(id);
let base, grade, scenario, initial, engine;
const label = (p) => (p.team ? "D" : "O") + p.id;
const color = (p) => (p.team ? "#ffac86" : "#78edd5");
const path = line()
  .x((p) => p.x)
  .y((p) => p.y);
const svg = select("#plan svg");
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
  const routeChoice = $("route").value;
  scenario = structuredClone(
    ["cutterTurn", "pairTurn"].includes(routeChoice)
      ? laneTurns(play, routeChoice === "pairTurn")
      : play,
  );
  if ($("route").value === "bend") scenario.moves = structuredClone(bendOrders);
  for (const m of scenario.moves) if (m[1] === 2) m[4] = $("pace").value;
  const model = $("model").value;
  engine = {
    heldPlane,
    grip: gripRelease,
    flightCue: probeGrip(reactive("round", undefined, false, "size")),
    original: components,
    arrival,
    standing,
    settled,
    early: gripRelease,
    movingStops: gripStops,
    defensiveStops: gripStops,
    stops: gripStops,
    isolated: standing,
    shared: standing,
  }[model];
  const leading = ["early", "movingStops", "defensiveStops"].includes(model);
  initial = leading ? EARLY : reference[0];
  if (leading)
    scenario = withLeadIn(
      scenario,
      model === "defensiveStops" ? DEFENSIVE_LEAD : prefix,
    );
  if (model === "isolated" || model === "shared") {
    ({ initial, scenario } = sprintStart(
      scenario,
      reference[0],
      PAUSE_LINEUP,
      model === "isolated",
    ));
  }
  base = run(initial, scenario, engine, { inspect: true });
  base.orderCheck = orderCheck(base, reversedRun(initial, scenario, engine));
  base.trial = trial(scenario);
  grade = score(reference, base);
  $("runner").textContent =
    "Path error (95th percentile) · " +
    [2, 1, 9]
      .map(
        (id) =>
          (id === 1 ? "D" : "O") +
          id +
          " " +
          grade.rows.find((p) => p.id === id).p95.toFixed(2) +
          " m",
      )
      .join(" · ");
  $("setup").textContent =
    model === "isolated"
      ? "O9 starts at 12.5 s. The other 13 wait at their 13 s locations. This isolates the start and mixes recording times."
      : model === "shared"
        ? "Everyone starts at their 12.5 s locations. Only O9 moves before 13 s."
        : "Players start at rest at " + (leading ? "12" : "13") + " s.";
  if (model === "flightCue")
    $("setup").textContent +=
      " O2 watches the disc grow relative to O7's jersey. Both must be visible in consecutive samples. The 0.2 s observation delay is assumed. This cue can trigger while the thrower still holds the disc.";
  if (leading)
    $("setup").textContent +=
      " The first second uses inferred orders before scoring starts at 13 s.";
  if (engine === gripStops)
    $("setup").textContent += " All runners request a stop at their targets.";
  if (model === "defensiveStops")
    $("setup").textContent += " D10 jogs during the lead-in.";
  if (model === "settled")
    $("setup").textContent +=
      " O2 is asked to slow to a stop at the target. The recording does not tell us whether O2 intended to stop.";
  sweep = range(18).map((i) => {
    const at = i / 10;
    const plan = cover(scenario, at);
    const result = run(initial, plan, engine);
    const check = orderCheck(result, reversedRun(initial, plan, engine));
    return {
      at,
      event: result.event,
      orderCheck: check,
      releaseReview: releaseReview(result.attempt),
    };
  });
  select("#sweep")
    .selectAll("button")
    .data(sweep)
    .join("button")
    .attr("title", (d) =>
      d.orderCheck.unstable
        ? "Unresolved · player order changes this simulation"
        : summary(d),
    )
    .attr("class", (d) =>
      d.orderCheck.unstable
        ? "orderRisk"
        : d.event.kind === "Defensive reach"
          ? "def"
          : d.event.kind === "Offensive reach"
            ? "off"
            : "",
    )
    .html(
      (d) =>
        (13 + d.at).toFixed(1) +
        "<br>" +
        (d.orderCheck.unstable
          ? "!"
          : ({
              Ground: "G",
              "Offensive reach": "O",
              "Defensive reach": "D",
              "Review contact": "R",
            }[d.event.kind] ?? "?")),
    )
    .on("click", (_, d) => {
      $("delay").value = d.at;
      $("time").value = 0;
      change();
      $("toggle").click();
    });
  select("#errors").selectAll("tr").remove();
  $("warning").textContent = grade.flagged
    ? "Reconstruction failed · tactics unverified"
    : "Accuracy unresolved";
  $("baseline").textContent = "Inferred · " + summary(base);
  $("gap").textContent = grade.observed.toFixed(2) + " m nearest defender";
  $("match").textContent =
    "At 14.8 s O2 has possession. The inferred play gives a gap of " +
    grade.predicted.toFixed(2) +
    " m. " +
    (base.orderCheck.unstable
      ? "Player order changes the simulation."
      : base.event.kind === "Review contact"
        ? "Contact leaves the transfer unresolved."
        : grade.consistent
          ? "First reach agrees in time and identity."
          : "First reach misses the recorded transfer.");
  for (const r of grade.rows) {
    const tr = select("#errors").append("tr");
    tr.selectAll("td")
      .data([label(r), r.median, r.p95, r.worst, r.at, r.first])
      .join("td")
      .text((v) => (typeof v === "number" ? v.toFixed(2) : (v ?? "—")));
  }
  change(false);
}

let lens = true,
  renderEye,
  yaw = 0,
  pitch = 0,
  drag;
for (const p of reference[0].players)
  $("viewer").add(new Option(label(p), p.id));
function mode(eye) {
  lens = eye;
  $("eye").setAttribute("aria-pressed", eye);
  $("map").setAttribute("aria-pressed", !eye);
  $("plan").hidden = eye;
  $("tools").hidden = $("lens").hidden = !eye;
  $("hint").textContent = eye
    ? "Drag to look around. Follow disc is a spectator aid. The thrower uses body heading."
    : "Solid trails show the simulation. Dashed trails show the recording through 14.8 s. Each grid square is 2 m.";
}
function recenter() {
  yaw = pitch = 0;
  draw();
}
$("eye").onclick = () => {
  mode(true);
  draw();
};
$("map").onclick = () => {
  mode(false);
  draw();
};
$("look").onchange = $("viewer").onchange = $("center").onclick = recenter;
$("camera").onpointerdown = (e) => {
  drag = [e.clientX, e.clientY, yaw, pitch];
  e.target.setPointerCapture(e.pointerId);
};
$("camera").onpointermove = (e) => {
  if (!drag) return;
  yaw = drag[2] + (e.clientX - drag[0]) * 0.005;
  pitch = drag[3] + (e.clientY - drag[1]) * 0.005;
  draw();
};
$("camera").onlostpointercapture = () => {
  drag = null;
};
$("expand").onclick = () =>
  document.fullscreenElement
    ? document.exitFullscreen()
    : $("lens").requestFullscreen();
$("expand").hidden = !document.fullscreenEnabled;
window.onresize = () => {
  if (!$("film").disabled) draw();
};
function playerView(at, id, filming = false) {
  return renderEye(
    active ? variant : base,
    initial,
    active ? script : scenario,
    engine,
    at,
    id,
    $("look").value,
    yaw,
    pitch,
    filming,
  );
}

function draw(at = +$("time").value / 10) {
  const i = +$("time").value;
  const { frames, event } = active ? variant : base;
  const frame = frames[i];
  if (lens) {
    try {
      renderEye ??= bodycam($("camera"));
      const id = +$("viewer").value;
      const p = playerView(at, id);
      $("hud").textContent = [
        $("viewer").selectedOptions[0].text,
        p.speed.toFixed(1) + " m/s",
        p.speed < 0.35 ? "Standing" : p.foot ? p.foot + " plant" : "No plant",
        clock(at),
      ].join("  ·  ");
    } catch (error) {
      console.error(error);
      mode(false);
      $("hint").textContent =
        "Player view unavailable. This view needs WebGL 2. " +
        $("hint").textContent;
    }
  }
  if (!lens) {
    const observed = reference[i];
    const r = frame.players[0].radius;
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
          .attr("stroke-width", recorded ? 0.04 : 0);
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
            .attr("font-size", wide ? 0.62 : r * 1.22)
            .attr("y", wide ? -0.68 : 0)
            .attr("text-anchor", "middle")
            .attr("dy", ".35em")
            .attr("font-weight", 750)
            .attr("fill", wide ? color(p) : "#122a2f")
            .text(p.id);
      }
    }
    const points = frames
      .slice(0, i + 1)
      .map((f) => f.disc)
      .filter(Boolean);
    if (event.t <= frame.t && event.x !== undefined) points.push(event);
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
  }
  $("clock").textContent = clock(at);
  $("possession").textContent = possessionAt(active ? variant : base, at, i);
  $("live").textContent =
    (at >= event.t
      ? summary({ event })
      : frame.t < play.pass.at
        ? "Held by O7"
        : "Flying · " + frame.disc.height.toFixed(2) + " m high") +
    "   /   D1 speed " +
    frame.players.find((p) => p.id === 1).speed.toFixed(2) +
    " m/s";
  if ($("model").value === "flightCue") {
    const order = (active ? variant : base).log.find(
      (r) => r.order && r.delivered <= at,
    );
    $("live").textContent += order
      ? " / O2 saw growth at " +
        clock(order.captured) +
        " and cut at " +
        clock(order.delivered)
      : " / O2 waiting for visible flight";
  }
}
function pause() {
  cancelAnimationFrame(timer);
  timer = null;
  $("toggle").textContent = "Play";
}
function plotRoutes(result) {
  const grid = select("#routes");
  grid.selectAll("*").remove();
  for (const player of reference[0].players) {
    const tracks = [
      route(reference, player.id),
      route(result.frames.slice(0, reference.length), player.id),
    ];
    const metric = tracks
      .map((points) => bend(points).offset)
      .map((v) => (v === null ? "—" : Math.abs(v).toFixed(2)));
    const card = grid
      .append("button")
      .text(label(player) + " · " + metric.join(" / "))
      .on("click", () => {
        $("viewer").value = player.id;
        mode(true);
        recenter();
        $("eye").scrollIntoView({ block: "start" });
      });
    const points = tracks.flat(),
      xs = points.map((p) => p.x),
      ys = points.map((p) => p.y);
    const left = Math.min(...xs),
      top = Math.min(...ys),
      w = Math.max(...xs) - left,
      h = Math.max(...ys) - top;
    const pad = Math.max(w, h, 1) * 0.1;
    const chart = card
      .append("svg")
      .attr(
        "viewBox",
        [left - pad, top - pad, w + 2 * pad, h + 2 * pad].join(" "),
      );
    for (const i of [1, 0])
      chart
        .append("path")
        .attr("d", path(tracks[i]))
        .attr("fill", "none")
        .attr("stroke", i ? color(player) : "white")
        .attr("stroke-width", i ? 3 : 2)
        .attr("vector-effect", "non-scaling-stroke")
        .attr("stroke-dasharray", i ? null : "4 3");
  }
}
function inspectContact({ review, event, impacts, releaseTime }) {
  $("contact").hidden = !review;
  if (!review) return;
  const { ticks, catchScreen, pickMatchups } = review;
  const first = ticks.findIndex((f) => f.t === event.t);
  const [a, b] = ticks[first].players;
  const pair = label(a) + " and " + label(b);
  const hits = impacts.filter(
    (h) => event.ids.includes(h.a) && event.ids.includes(h.b),
  );
  $("incident").textContent =
    pair + " · " + (event.t < releaseTime ? "before release" : "in flight");
  $("impact").textContent = hits.length
    ? "Closing speed at impact · " +
      hits.map((h) => h.impact.toFixed(2) + " m/s at " + clock(h.t)).join(", ")
    : "Overlap detected without a reported impact.";
  const notes = [];
  if (
    pickMatchups &&
    event.t < releaseTime &&
    event.ids.includes(1) &&
    event.ids.includes(2)
  )
    notes.push(
      pickMatchups.length
        ? "Possible pick if D1 guarded " +
            pickMatchups.map((n) => "O" + n).join(" or ") +
            "."
        : "No D1 matchup meets the pick test.",
    );
  if (catchScreen?.ifIncomplete)
    notes.push(
      "D" +
        catchScreen.defender +
        " and O" +
        catchScreen.receiver +
        " made contact " +
        Math.round(catchScreen.age * 1000) +
        " ms before first reach. This meets the receiving-foul threshold if the catch failed.",
    );
  notes.push("Possession unresolved.");
  $("ruling").textContent = notes.join(" ");
  const chart = select("#closeup");
  const cx = (a.x + b.x) / 2,
    cy = (a.y + b.y) / 2;
  const radius = Math.max(
    1,
    ...ticks.flatMap((f) =>
      f.players.map(
        (p) =>
          Math.max(Math.abs(p.x - cx) / 1.6, Math.abs(p.y - cy)) + p.radius,
      ),
    ),
  );
  chart.attr(
    "viewBox",
    [cx - radius * 1.6, cy - radius, 3.2 * radius, 2 * radius].join(" "),
  );
  const slider = $("tick");
  slider.max = ticks.length - 1;
  function paint() {
    const i = +slider.value,
      {
        players: [p, q],
        t,
      } = ticks[i];
    const space = Math.hypot(p.x - q.x, p.y - q.y) - p.radius - q.radius;
    $("separation").textContent =
      (play.start / 10 + t).toFixed(3) +
      " s · " +
      (space < 0 ? "Overlap " : "Clearance ") +
      Math.abs(space * 1000).toFixed(1) +
      " mm";
    chart.selectAll("*").remove();
    for (const j of [0, 1]) {
      const body = ticks[i].players[j];
      const trail = ticks.map((f) => f.players[j]);
      for (const future of [true, false])
        chart
          .append("path")
          .attr("d", path(future ? trail.slice(i) : trail.slice(0, i + 1)))
          .attr("fill", "none")
          .attr("stroke", color(body))
          .attr("stroke-width", 0.04)
          .attr("stroke-dasharray", future ? ".08 .08" : null);
      chart
        .append("circle")
        .attr("cx", body.x)
        .attr("cy", body.y)
        .attr("r", body.radius)
        .attr("fill", color(body));
      chart
        .append("text")
        .attr("x", body.x)
        .attr("y", body.y)
        .attr("dy", ".35em")
        .attr("text-anchor", "middle")
        .attr("font-size", 0.23)
        .attr("font-weight", 700)
        .attr("fill", "#10242b")
        .text(label(body));
    }
  }
  slider.oninput = paint;
  $("resetTick").onclick = () => {
    slider.value = first;
    paint();
  };
  $("resetTick").onclick();
}
function matchingTrials() {
  if ((active ? variant : base).orderCheck.unstable) return [];
  if (
    $("route").value !== "direct" ||
    !["standing", "settled", "grip"].includes($("model").value) ||
    $("pace").value !== "run"
  )
    return [];
  const key = active ? +$("delay").value : "base";
  const rows = {
    grip: GRIP_TRIALS,
    settled: SETTLED,
    standing: [...CONTEST, ...PAIR],
  };
  return rows[$("model").value].filter((r) => r.key === key);
}
function showContest(result) {
  const trials = matchingTrials();
  const grip = $("model").value === "grip";
  const routeChoice = $("route").value;
  const handoff =
    $("model").value === "heldPlane" &&
    routeChoice === "direct" &&
    $("pace").value === "run" &&
    !result.orderCheck.unstable;
  const cutterModel = grip
    ? { cutterTurn: "cutterTurn", pairTurn: "pairTurn" }[routeChoice]
    : $("model").value === "defensiveStops"
      ? {
          direct: "defensiveStops",
          cutterTurn: "movingTurn",
          pairTurn: "movingPair",
        }[routeChoice]
      : null;
  const cutter =
    cutterModel && $("pace").value === "run" && !result.orderCheck.unstable;
  const approachModel = {
    early: "approach",
    movingStops: "movingStops",
    stops: "stops",
  }[$("model").value];
  const approach =
    approachModel &&
    $("route").value === "direct" &&
    $("pace").value === "run" &&
    !result.orderCheck.unstable;
  const paired =
    handoff ||
    cutter ||
    approach ||
    (trials.length && (grip || $("model").value === "settled"));
  $("paired").hidden = !paired;
  if (paired) {
    const key = active ? +$("delay").value : "base";
    const models = (
      handoff
        ? HANDOFF_ROWS
        : cutter
          ? CUTTER_ROWS
          : approach
            ? APPROACH_ROWS
            : grip
              ? LANE_ROWS
              : POSSESSION_ROWS
    ).filter((r) => r.cue === key);
    const referenceRun = models.find(
      (r) =>
        r.model ===
        (handoff
          ? "heldPlane"
          : cutter
            ? cutterModel
            : approach
              ? approachModel
              : "champion"),
    );
    if (
      models.length !== (cutter ? 6 : approach ? 4 : grip ? 3 : 2) ||
      !referenceRun ||
      referenceRun.resolutionTime !== result.trial.t ||
      referenceRun.outcome !== result.trial.outcome ||
      referenceRun.holder !== result.trial.holder
    )
      throw Error("Rebuild possession results");
    select("#models")
      .selectAll("tr")
      .data(models)
      .join("tr")
      .selectAll("td")
      .data((r) => [
        handoff || grip || approach || cutter
          ? {
              command: "Command angle",
              heldPlane: "Grip angle",
              cutterTurn: "O2 turns",
              pairTurn: "O2 and D1 turn",
              defensiveStops: "Moving · original routes",
              movingTurn: "Moving · O2 turns",
              movingPair: "Moving · O2 and D1 turn",
              approach: "Moving start",
              stops: "Team stops",
              movingStops: "Moving + team stops",
              champion: "Champion",
              heading: "Defender heading",
              pace: "Inferred pace",
            }[r.model]
          : r.model === "champion"
            ? "Body centre (invalid)"
            : "Heading (invalid release)",
        r.reach,
        r.matched + " / " + r.trials,
        r.contactFlags,
        r.retryChanges ?? "n/a",
        r.pendingReview,
        r.undisputedMatches,
      ])
      .join("td")
      .text((d) => d);
  }
  const rows = select("#trials");
  rows.selectAll("*").remove();
  $("counts").hidden = !trials.length;
  $("caveat").hidden = !trials.length;
  $("decision").textContent = active
    ? "D1 switches at " + clock(+$("delay").value)
    : "Inferred play";
  if (!trials.length) {
    $("diagnostic").textContent = result.orderCheck.unstable
      ? "Catch counts withheld because player order affects this run."
      : handoff
        ? "Only the disc angle at release differs. Both launches assume the same exit speed and spin."
        : cutter
          ? "Moving rows use inferred defensive pace and team stops. Contact through the catch excludes the draw."
          : approach
            ? "The moving start adds one second before scoring. Team stops applies the same braking request to all runners."
            : $("model").value === "flightCue"
              ? "Experimental response. Compare the recorded gap and O2 path error with the scripted play."
              : "For paired trials choose original orders, O2 run and the grip angle.";
    return;
  }
  const first = trials[0];
  const reach = result.diagnosticReach ?? result.event;
  if (
    first.reach !== reach.kind ||
    first.reachTime !== reach.t ||
    first.review !== !!result.review
  )
    throw Error("Rebuild catch reports for this play");
  $("diagnostic").textContent =
    summary({ event: reach }) +
    ". " +
    (first.review ? "Contact leaves possession unresolved. " : "") +
    first.retries +
    " trials needed multiple rolls at 120 Hz. The most in one flight was " +
    first.maxRolls +
    ".";
  for (const row of trials.filter((r) => !r.offset)) {
    const lab = row.offset !== undefined;
    const changes = lab
      ? trials
          .filter((r) => r.offset !== undefined && r.hz === row.hz)
          .map((r) => r.changed)
      : [row.changed];
    const low = Math.min(...changes),
      high = Math.max(...changes);
    const changed = low === high ? low : low + "–" + high;
    const values = [
      (lab ? "Cutting Lab" : "disc") + " · " + row.hz + " Hz",
      row.completions,
      row.interceptions,
      row.blocks,
      row.drops,
      row.fouls,
      row.strips,
      changed,
    ];
    rows
      .append("tr")
      .selectAll("td")
      .data(values)
      .join("td")
      .text((v) => v ?? "—");
  }
  $("caveat").textContent =
    "Synthetic counts with fixed paths and stock skills. Changed counts outcomes that differ from the same model at 120 Hz. " +
    (trials.some((r) => r.offset !== undefined)
      ? "Cutting Lab tests only D1 and O2. Its counts use the release clock and the range covers other clock offsets. Dashes indicate unsupported outcomes. "
      : "") +
    "These experiments cannot rank tactics.";
}
function showPlants(result) {
  const panel = select("#footcheck");
  panel.selectAll("*").remove();
  const shifts = result.plants.filter((p) => p.shift > 0);
  panel.property("hidden", !shifts.length);
  if (!shifts.length) return;
  panel
    .append("b")
    .text("Unreliable footwork · " + (active ? "D1 cover" : "inferred play"));
  panel
    .append("p")
    .text(
      "The motor moved a supported foot in one physics step. Timing and possession remain unverified. Select a shift to inspect the surrounding steps.",
    );
  for (const p of shifts) {
    const name = label(reference[0].players.find((q) => q.id === p.id));
    panel
      .append("button")
      .text(
        name +
          " · " +
          p.foot +
          " foot · " +
          (100 * p.shift).toFixed(1) +
          " cm at " +
          clock(p.t),
      )
      .property("disabled", p.t < 0)
      .on("click", () => {
        pause();
        $("viewer").value = p.id;
        $("look").value = "feet";
        $("time").value = Math.round(p.t * 10);
        mode(true);
        recenter();
        $("eye").scrollIntoView({ block: "start" });
      });
  }
}
function show(alternative) {
  pause();
  active = alternative;
  const audit = (active ? variant : base).orderCheck;
  const attempt = (active ? variant : base).attempt;
  const h = attempt.handoff;
  $("handoff").textContent = h
    ? (h.gripReview ? "Hypothetical flight at " : "O7 releases at ") +
      clock(attempt.t) +
      " · angle change " +
      h.normalChange.toFixed(1) +
      "° · grip speed " +
      h.handSpeed.toFixed(3) +
      " m/s · commanded exit " +
      h.exitSpeed.toFixed(2) +
      " m/s. Possession unresolved — " +
      releaseReview(attempt) +
      "."
    : (attempt.blocked ?? "Invalid body-centre release. Diagnostic only.");
  $("orderRisk").hidden = !audit.unstable;
  if (audit.unstable) {
    const when = (t) => (t == null ? "" : " at " + (13 + t).toFixed(3) + " s");
    $("orderRisk").textContent =
      "Unresolved · Reversing player registration changes this simulation. Recorded order gives " +
      audit.reach +
      when(audit.time) +
      ". Reversed order gives " +
      audit.reverse +
      when(audit.reverseTime) +
      ". Largest sampled path change " +
      audit.change.toFixed(3) +
      " m.";
  }
  showPlants(active ? variant : base);
  inspectContact(active ? variant : base);
  showContest(active ? variant : base);
  plotRoutes(active ? variant : base);
  $("orders").textContent =
    JSON.stringify(active ? script.moves : scenario.moves).replaceAll(
      "],[",
      "],\n[",
    ) +
    "\n" +
    JSON.stringify(scenario.pass);
  select("#sweep")
    .selectAll("button")
    .attr("aria-pressed", (d) => active && d.at === +$("delay").value);
  $("base").setAttribute("aria-pressed", !active);
  $("alt").setAttribute("aria-pressed", active);
  $("time").max = (active ? variant : base).frames.length - 1;
  draw();
}
function change(display = true) {
  const delay = +$("delay").value;
  script = cover(scenario, delay);
  variant = run(initial, script, engine, { inspect: true });
  variant.trial = trial(script);
  variant.orderCheck = sweep.find((d) => d.at === delay).orderCheck;
  $("when").textContent = clock(delay);
  $("variation").textContent = "Cover · " + summary(variant);
  if (display) show(true);
}
$("base").onclick = () => show(false);
$("alt").onclick = () => show(true);
$("delay").oninput = change;
$("route").onchange = $("pace").onchange = () => {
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
  const start = performance.now(),
    from = +slider.value;
  function playback(now) {
    const cursor = Math.min(+slider.max, from + Math.max(0, now - start) / 200);
    slider.value = Math.floor(cursor);
    draw(cursor / 10);
    if (cursor >= +slider.max) pause();
    else timer = requestAnimationFrame(playback);
  }
  timer = requestAnimationFrame(playback);
};
import {
  Output,
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  WebMOutputFormat,
  canEncodeVideo,
  QUALITY_HIGH,
} from "mediabunny";

$("film").onclick = async () => {
  pause();
  const dialog = $("encoding");
  const id = +$("viewer").value;
  const count = +$("time").max * 6 + 1;
  $("progress").textContent = "Preparing player view...";
  $("closeFilm").textContent = "Cancel";
  dialog.showModal();
  $("film").disabled = true;
  let output;
  try {
    const mp4 = await canEncodeVideo("avc", { width: 960, height: 540 });
    output = new Output({
      format: mp4 ? new Mp4OutputFormat() : new WebMOutputFormat(),
      target: new BufferTarget(),
    });
    const video = new CanvasSource($("camera"), {
      codec: mp4 ? "avc" : "vp9",
      bitrate: QUALITY_HIGH,
    });
    output.addVideoTrack(video, { frameRate: 30 });
    await output.start();
    // Each simulated second occupies two seconds of playback.
    for (let i = 0; i < count; i++) {
      if (!dialog.open) return;
      $("progress").textContent = "Rendering frame " + (i + 1) + " of " + count;
      playerView(i / 60, id, true);
      await video.add(i / 30, 1 / 30);
    }
    await output.finalize();
    if (!dialog.open) return;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([output.target.buffer], {
        type: mp4 ? "video/mp4" : "video/webm",
      }),
    );
    link.download =
      "lane-" +
      $("viewer").selectedOptions[0].text +
      "-" +
      $("look").value +
      (mp4 ? ".mp4" : ".webm");
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    dialog.close();
  } catch (error) {
    $("progress").textContent = "Cannot save this view. " + error.message;
    $("closeFilm").textContent = "Close";
  } finally {
    try {
      if (output?.state === "started") await output.cancel();
    } finally {
      $("film").disabled = false;
      draw();
    }
  }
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
    releaseModel: base.attempt.handoff?.plane ?? "invalid body-centre release",
    catchTrials: matchingTrials(),
  };
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(data)], { type: "application/json" }),
  );
  a.download = "lane.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
import { matchesCard } from "./reception-card.js";
function compareReceivers(load = false) {
  const {
    audit,
    cue,
    frame,
    id,
    lead,
    targetX,
    targetZ,
    pair,
    extended,
    card,
    flaggedIds,
    conflicts,
    crossingHelp,
    reference: recorded,
  } = RECEIVERS[+$("receiverCase").value];

  $("receiverFlag").hidden = !(audit.fast || audit.edge);
  $("receiverFlag").textContent =
    "Tracking review · peak half-second speed " +
    audit.peak.toFixed(2) +
    " m/s. This sample remains in the comparison. Its distance and timing need independent confirmation.";
  const mode = $("receiverMode"),
    direction = $("receiverBend");
  $("trioResults").hidden = true;
  $("crossingChoice").hidden = true;
  if (load !== true && load?.target !== $("holdWidth"))
    $("holdWidth").checked = false;
  const compare = $("compareTrio");
  compare.hidden = !card;
  if (card) {
    compare.textContent =
      "Compare engines · O" +
      card.id +
      " + D" +
      card.defense +
      " + D" +
      card.third;
    if (load === true) {
      mode.value = "roster";
      direction.value = "bend";
      $("receiverBrake").value = "stop";
    }
  }
  const full = mode.value === "roster" && !!pair;
  for (const option of Array.from(mode.options).slice(1))
    option.disabled = !pair;
  if (!pair) mode.value = "solo";
  const paired = mode.value !== "solo";
  const motion = $("receiverStart"),
    brake = $("receiverBrake");
  brake.hidden = !paired;
  $("receiverExtra").hidden = !full;
  motion.options[1].disabled = full || !lead;
  motion.options[2].disabled = full || !paired || !extended;
  if (motion.selectedOptions[0].disabled) motion.value = "rest";
  const start = motion.value === "rest" ? null : lead;
  if (!lead) {
    $("receiverFlag").hidden = false;
    $("receiverFlag").textContent =
      "Lead-in unavailable. This receiver held the disc during the approach.";
  }

  for (const opt of Array.from(direction.options).slice(2))
    opt.disabled = !paired;
  if (!paired && direction.selectedIndex > 1) direction.value = "bend";
  const variant = direction.value === "bend" ? "turn" : direction.value;
  const turn = ["turn", "cutter"].includes(variant) ? cue : null;
  $("receiverPair").textContent = paired
    ? "Entry is the first sample within 0.82 m of the recorded transfer point. Times run from the start of scoring. Negative times fall in the lead-in. This tests spacing only. No disc is thrown."
    : "";
  $("receiverOrder").textContent =
    (turn
      ? "Aim at (" +
        turn.targetX +
        ", " +
        turn.targetZ +
        "), then at " +
        ((frame - 18 + turn.index) / 10).toFixed(1) +
        " s turn toward "
      : "Run directly toward ") +
    "(" +
    targetX +
    ", " +
    targetZ +
    ") m." +
    (!cue ? " The recorded bend stays within 0.5 m." : "");
  const order = { id, targetX, targetZ, mode: "run" };
  const stats = select("#receiverStats");
  stats.selectAll("*").remove();
  const tracks = [{ samples: recorded, color: "#fff" }];
  let replay, showCrossing;
  if (paired) {
    const label = (id) =>
      (pair.find((r) => r.order.id === id).samples[0].team ? "D" : "O") + id;
    let actors = motion.value === "long" ? extended : pair.slice(0, 2);
    if (full) {
      const extra = $("receiverExtra");
      if (extra.dataset.key !== $("receiverCase").value) {
        extra.dataset.key = $("receiverCase").value;
        extra.replaceChildren(new Option("All 14", "all"));
        for (const {
          order: { id },
        } of pair.slice(2)) {
          extra.add(new Option("Pair + " + label(id), String(id)));
          extra.add(new Option("All except " + label(id), String(-id)));
        }
      }
      if (load === true && card) extra.value = String(card.third);
      const pick = Number(extra.value);
      actors = pair.filter(
        (r, i) =>
          i < 2 ||
          extra.value === "all" ||
          (pick > 0 ? r.order.id === pick : r.order.id !== -pick),
      );
      $("receiverPair").textContent +=
        " Players start from rest. The thrower stays anchored when present. The order in which bodies enter the engine can affect close encounters. Treat the gap as diagnostic. Dashed paths show the recorded pair. Numbers identify simulated players.";
    }
    showCrossing =
      crossingHelp &&
      actors.length === 3 &&
      actors[2].order.id === card.third &&
      variant === "turn";
    const wide = showCrossing && $("holdWidth").checked;
    $("crossingChoice").hidden = !showCrossing;
    if (wide) actors[2] = holdWidth(actors[2]);
    replay = playMatchup(
      actors,
      variant,
      Boolean(start),
      mode.value === "sprint",
      brake.value,
    );
    const {
      recorded: a,
      simulated: b,
      contact,
      shifts,
      tracks: paths,
    } = replay;
    const d = pair[1],
      change = ["turn", "defender"].includes(variant) ? d.cue : null;
    $("receiverOrder").textContent =
      "O" +
      id +
      " · " +
      $("receiverOrder").textContent +
      " D" +
      d.order.id +
      " · " +
      (change
        ? "Aim at (" +
          change.targetX +
          ", " +
          change.targetZ +
          "), then at " +
          ((frame - 18 + change.index) / 10).toFixed(1) +
          " s turn toward "
        : "Run directly toward ") +
      "(" +
      d.order.targetX +
      ", " +
      d.order.targetZ +
      ") m.";
    const entry = (t) => (t == null ? "outside" : t.toFixed(1) + " s");
    const row = (color, label) =>
      stats.append("b").style("color", color).text(label);
    row(
      "#78edd5",
      "O" +
        id +
        " · " +
        brake.selectedOptions[0].text +
        " · entry " +
        entry(b.cutter) +
        " / recorded " +
        entry(a.cutter),
    );
    row(
      "#ffac86",
      "D" +
        d.order.id +
        " · arrival braking · entry " +
        entry(b.defender) +
        " / recorded " +
        entry(a.defender),
    );
    row(
      "#fff",
      "Gap at transfer " +
        b.gap.toFixed(2) +
        " m / recorded " +
        a.gap.toFixed(2) +
        " m · p95 gap error " +
        replay.p95.toFixed(2) +
        " m",
    );
    const selected = new Set(actors.map((r) => r.order.id));
    const conflict = conflicts
      .filter((r) => selected.has(r.a) && selected.has(r.b))
      .sort((a, b) => a.distance - a.minimum - (b.distance - b.minimum))[0];
    if (conflict) {
      const { a, b, frame, distance, minimum } = conflict;
      row(
        "#ffd68d",
        `Recording review · ${label(a)}/${label(b)} at frame ${frame} are ${distance.toFixed(3)} m apart. The ground model needs ${minimum.toFixed(3)} m. Exact replay blocked.`,
      );
    }
    if (full) {
      if (showCrossing) {
        const observed = crossing([recorded, d.samples, crossingHelp]);
        const actual = crossing(paths);
        const help = actors[2].cue;
        $("receiverOrder").textContent +=
          ` D5 aims at (${help.targetX}, ${help.targetZ}) m until ${((frame - 18 + help.index) / 10).toFixed(1)} s. The dashed path shows D5's recording in white.`;
        row(
          "#99d7ff",
          `D5 crosses both players along the field · ${actual.clearAt === null ? "never" : entry(actual.clearAt)} / recorded ${entry(observed.clearAt)}. At transfer ${Math.abs(actual.clearance).toFixed(2)} m ${actual.clearance > 0 ? "past" : "short of"} the pair / recorded ${observed.clearance.toFixed(2)} m past.`,
        );
      }
      if (!wide && matchesCard(card, actors, variant, brake.value, replay)) {
        $("trioResults").hidden = false;
        select("#trioRows")
          .selectAll("tr")
          .data(card.rows)
          .join("tr")
          .selectAll("td")
          .data((r) => [
            r.name,
            r.range.map((m) => m.toFixed(2)).join(" – "),
            r.entries + " / 6",
            r.gap.toFixed(2),
            r.nearest.toFixed(2),
            [
              r.unstable && "Order",
              r.contact && "Contact",
              r.cut === null ? "Cut unknown" : r.cut && "Cut impulse",
              r.shifted === null ? "Feet unknown" : r.shifted && "Foot shift",
            ]
              .filter(Boolean)
              .join(" · ") || "—",
            r.mean.toFixed(3),
            r.nearestMean.toFixed(3),
            r.misses + " / 22",
            r.tally,
          ])
          .join("td")
          .text((d) => d);
      }
      const solo = playMatchup(
        pair.slice(0, 2),
        variant,
        false,
        false,
        brake.value,
      );
      row(
        "#fff",
        "Pair alone · gap " +
          solo.simulated.gap.toFixed(2) +
          " m · cutter entry " +
          entry(solo.simulated.cutter),
      );
      const flagged = flaggedIds.filter((id) =>
        actors.some((r) => r.order.id === id),
      );
      if (flagged.length)
        row("#ffd68d", "Tracking review · " + flagged.map(label).join(", "));
    }
    const first = replay.shifted[0];
    if (replay.cutExits.length) {
      const cut = replay.cutExits[0];
      row("#ffd68d", "Review · " + label(cut.id) + " loses " + cut.delta.toFixed(2) +
        " m/s in one step at " + cut.t.toFixed(3) + " s. Withhold the result.");
    }
    if (contact || shifts)
      row(
        "#ffd68d",
        "Review · " +
          (contact
            ? "contact " +
              contact.ids.map(label).join("/") +
              " at " +
              contact.t.toFixed(3) +
              " s · "
            : "") +
          "foot shifts " +
          shifts +
          (first
            ? " · first " +
              label(first.id) +
              " at " +
              first.t.toFixed(3) +
              " s (" +
              (first.shift * 100).toFixed(1) +
              " cm)"
            : ""),
      );
    tracks.push(
      { samples: paths[1], color: "#ffac86" },
      { samples: paths[0], color: "#78edd5" },
      { samples: d.samples, color: "#ddd" },
    );
    if (showCrossing)
      tracks.push({ samples: crossingHelp, color: "#fff", recorded: true });
    if (full)
      for (const samples of paths.slice(2))
        tracks.push({
          samples,
          highlight: showCrossing,
          color: showCrossing
            ? "#99d7ff"
            : samples[0].team
              ? "#ffac86"
              : "#78edd5",
        });
  } else
    for (const [name, stop, color] of [
      ["Arrival braking", undefined, "#ffac86"],
      ["Stop at target", id, "#78edd5"],
    ]) {
      const { samples, shifts } = receiverRun(
        recorded[0],
        order,
        stop,
        start,
        turn,
      );
      const p95 = quantile(
        samples.map((p, i) =>
          Math.hypot(p.x - recorded[i].x, p.y - recorded[i].y),
        ),
        0.95,
      );
      stats
        .append("b")
        .style("color", color)
        .text(name + " · p95 " + p95.toFixed(2) + " m · foot shifts " + shifts);
      tracks.push({ samples, color });
    }
  const all = [...tracks.flatMap((t) => t.samples), { x: targetX, y: targetZ }];
  const [x, right] = extent(all, (p) => p.x),
    [y, bottom] = extent(all, (p) => p.y);
  const chart = select("#receiverPlot");
  chart.selectAll("*").remove();
  chart.attr(
    "viewBox",
    (full
      ? [x - 2, y - 2, right - x + 4, bottom - y + 4]
      : [x - 0.6, y - 0.6, right - x + 1.2, bottom - y + 1.2]
    ).join(" "),
  );
  if (full)
    for (const track of tracks.slice(4))
      chart
        .append("path")
        .attr("d", path(track.samples))
        .attr("fill", "none")
        .attr("stroke", track.color)
        .attr("stroke-dasharray", track.recorded ? "0.25 0.2" : null)
        .attr("stroke-opacity", track.recorded || track.highlight ? 1 : 0.45)
        .attr("stroke-width", 0.09);
  for (const i of paired ? [1, 2, 0, 3] : [1, 2, 0]) {
    chart
      .append("path")
      .attr("d", path(tracks[i].samples))
      .attr("stroke", tracks[i].color)
      .attr("stroke-width", i === 1 && !paired ? 7 : 2.5)
      .attr("vector-effect", "non-scaling-stroke")
      .attr("stroke-dasharray", i === 0 || i === 3 ? "6 5" : null)
      .attr("fill", "none");
  }
  chart
    .append("path")
    .attr("d", "M-.16 0H.16 M0 -.16V.16")
    .attr("transform", "translate(" + targetX + "," + targetZ + ")")
    .attr("stroke", "#ffdc80")
    .attr("stroke-width", 0.055);
  const dots = chart
    .selectAll("circle")
    .data(tracks)
    .join("circle")
    .attr("r", full ? 0.32 : 0.11)
    .attr("fill", (d) => d.color)
    .attr("stroke", "#10242b")
    .attr("stroke-width", 0.02);
  const numbers = chart
    .selectAll("text")
    .data(full ? replay.tracks : [])
    .join("text")
    .attr("font-size", showCrossing ? 0.39 : 1)
    .attr("font-weight", showCrossing ? 700 : null)
    .attr("text-anchor", "middle")
    .attr("fill", (d) =>
      showCrossing ? "#10242b" : d[0].team ? "#ffac86" : "#78edd5",
    )
    .text((d) => d[0].id);
  function scrub() {
    const i = +$("receiverTime").value;
    numbers
      .attr("x", (d) => d[i].x)
      .attr("y", (d) => d[i].y + (showCrossing ? 0.14 : -0.55));
    dots.attr("cx", (d) => d.samples[i].x).attr("cy", (d) => d.samples[i].y);
    $("receiverClock").textContent =
      ((frame - 18 + i) / 10).toFixed(1) +
      " s" +
      (paired
        ? " · gap " +
          replay.simulated.gaps[i].toFixed(2) +
          " m / recorded " +
          replay.recorded.gaps[i].toFixed(2) +
          " m"
        : "");
  }
  $("receiverTime").oninput = scrub;
  scrub();
}
RECEIVERS.forEach(({ clip, frame, id }, i) =>
  $("receiverCase").add(
    new Option(
      "Q2 · Clip " +
        clip +
        " · O" +
        id +
        " · " +
        (frame / 10).toFixed(1) +
        " s",
      i,
    ),
  ),
);
$("crossingCase").onclick = () => {
  $("receiverCase").value = String(RECEIVERS.findIndex((r) => r.crossingHelp));
  $("receiverTime").value = 8;
  $("holdWidth").checked = true;
  compareReceivers(true);
};
$("holdWidth").onchange = compareReceivers;
$("compareTrio").onclick = () => {
  $("holdWidth").checked = false;
  compareReceivers(true);
};
$("receiverExtra").onchange =
  $("receiverBrake").onchange =
  $("receiverMode").onchange =
  $("receiverBend").onchange =
  $("receiverCase").onchange =
  $("receiverStart").onchange =
    compareReceivers;
compareReceivers();
mode(true);
compare();
$("time").value = 0;
show(false);
const replays = {
  physics: physicsPanel(),
  catches: catchesPanel(),
  stereo: stereoPanel(),
  lane: { stop: pause },
  motion: motionPanel(),
  cut: cutPanel(),
  flight: flightPanel(),
  read: readPanel(),
  swing: swingPanel(),
};
function openReplay(name, preset) {
  for (const [key, replay] of Object.entries(replays)) {
    replay.stop();
    $(key + "Panel").hidden = key !== name;
    $(key + "Mode").setAttribute("aria-pressed", key === name);
  }
  replays[name].show?.(preset);
}
function linkedReplay() {
  const key = location.hash.slice(1);
  if (Object.hasOwn(replays, key)) return openReplay(key);
  if (["catch", "hands", "angles", "pincers"].includes(key)) {
    const hands = key !== "catch";
    $("physPlay").value = "2-4";
    $("physMethod").value = key === "pincers" ? "pincer" : hands ? "broadcast" : "pace";
    $("physHz").value = hands ? "240" : "120";
    $("physZoom").value = "288";
    return openReplay("physics", key === "pincers" ? "angles" : key);
  }
  if (key === "recovery" || key === "crossingCase") {
    openReplay("lane");
    if (key === "recovery") {
      $("delay").value = 0.5;
      $("time").value = 18;
      change();
    } else {
      $("receiverLab").open = true;
      $("crossingCase").click();
      $("receiverLab").scrollIntoView();
    }
    return;
  }
  openReplay("physics");
}
for (const key of Object.keys(replays))
  $(key + "Mode").onclick = () => {
    if (location.hash === "#" + key) openReplay(key);
    else location.hash = key;
  };
window.addEventListener("hashchange", linkedReplay);
linkedReplay();
