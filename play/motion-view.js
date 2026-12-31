import {
  csvFormat,
  extent,
  forceCollide,
  forceSimulation,
  forceX,
  forceY,
  line,
  mean,
  range,
  select,
  timer,
} from "d3";
import { motionReplay, passWindow } from "./motion-replay.js";
import { cameraStart, d10Approach } from "./d10.js";
import { positionStart } from "./approach-vector.js";

const $ = (id) => document.getElementById(id);
const fmt = (n) => (Number.isFinite(n) ? n.toFixed(2) : "—");
const velocity = (p) => p.velocityError;
const pair = (x, y) => (x == null ? "—" : fmt(x) + ", " + fmt(y));
const meanSpeedError = (rows) =>
  rows.every((p) => p.velocityError !== null)
    ? fmt(mean(rows, velocity)) + " m/s"
    : "Unavailable";
const teams = ["#78edd5", "#ffac86"];
const white = "#f6f9ed";

function fieldView(states, follow = false) {
  const [left, right] = extent(states.flatMap((p) => [p.x, p.simX]));
  const [top, bottom] = extent(states.flatMap((p) => [p.y, p.simY]));
  const aspect = 113.73 / 52.77;
  const width = Math.max(
    follow ? 34 : 58,
    right - left + 10,
    (bottom - top + 10) * aspect,
  );
  const height = width / aspect;
  return [
    (left + right - width) / 2,
    (top + bottom - height) / 2,
    width,
    height,
  ].join(" ");
}

export function pitch(selector = "#slicePitch", nagoya = false) {
  const svg = select(selector);
  const length = nagoya ? 94 : 109.73,
    width = nagoya ? 37 : 48.77,
    zone = nagoya ? 18 : 18.29;
  const field = svg
    .append("g")
    .attr("stroke", "#8bbab2")
    .attr("stroke-width", 0.14)
    .attr("fill", "none");
  for (const x of [0, length - zone])
    field
      .append("rect")
      .attr("x", x)
      .attr("width", zone)
      .attr("height", width)
      .attr("fill", "#194940");
  if (!nagoya)
    for (const x of range(1, 8))
      field
        .append("path")
        .attr("d", "M" + (18.29 + 9.144 * x) + " 0 v48.77")
        .attr("opacity", 0.36);
  field.append("rect").attr("width", length).attr("height", width);
  if (selector !== "#slicePitch") return svg.append("g");
  const defs = svg.append("defs");
  for (const [i, color] of [...teams, white].entries())
    defs
      .append("marker")
      .attr("id", "v" + i)
      .attr("markerWidth", 5)
      .attr("markerHeight", 5)
      .attr("refX", 4)
      .attr("refY", 2.5)
      .attr("orient", "auto")
      .append("path")
      .attr("d", "M0,0 L5,2.5 L0,5 L1,2.5 Z")
      .attr("fill", color);
  return svg.append("g");
}

function plot(layer, result, i, selected, side, focus, mark) {
  layer.selectAll("*").remove();
  const close = $("sliceZoom").value === "follow";
  const size = mark ? 0.26 : 1;
  const current = result.samples.get(i);
  const history = range(Math.max(i - 1.2 * result.hz, result.first), i + 1).map(
    (t) => result.samples.get(t).find((p) => p.id === selected),
  );
  const arrow = (g, dx, dy, k, color) => {
    if (dx == null || dy == null || Math.hypot(dx, dy) < 0.2) return;
    g.append("line")
      .attr("x2", dx * 0.4)
      .attr("y2", dy * 0.4)
      .attr("stroke", color)
      .attr("stroke-width", (close ? 0.12 : 0.19) * size)
      .attr("marker-end", "url(#v" + k + ")");
  };
  // The track and motor markers stay at their exact field positions. Only
  // the jersey labels can move to make a stack or a close mark legible.
  const pins = [],
    jerseys = [];
  const field = layer.node().ownerSVGElement;
  const scale = field.getScreenCTM()?.a || 1;
  const font = Math.max((close ? 0.95 : 1.15) * size, 10 / scale);
  const compact = field.clientWidth < 470 && !close;
  for (const recorded of [true, false]) {
    const x = (p) => (recorded ? p.x : p.simX),
      y = (p) => (recorded ? p.y : p.simY);
    const path = line().x(x).y(y);
    layer
      .append("path")
      .attr("d", path(history))
      .attr("fill", "none")
      .attr("stroke", recorded ? white : teams[side(selected)])
      .attr("stroke-width", 0.3 * size)
      .attr("stroke-dasharray", recorded ? (mark ? ".1 .1" : ".5 .32") : null);
    for (const p of current) {
      const active = p.id === selected;
      const tone = recorded ? 2 : side(p.id);
      const color = recorded ? white : teams[tone];
      const g = layer
        .append("g")
        .attr("class", "player")
        .attr("transform", "translate(" + x(p) + "," + y(p) + ")")
        .on("click", () => focus(p.id));
      g.append("circle")
        .attr("r", 1.35 * size)
        .attr("fill", "transparent");
      if (active)
        g.append("circle")
          .attr("r", (close ? 0.9 : 1.55) * size)
          .attr("fill", "none")
          .attr("stroke", color)
          .attr("stroke-width", 0.14 * size);
      arrow(
        g,
        recorded ? p.vx : p.simVx,
        recorded ? p.vy : p.simVy,
        tone,
        color,
      );
      g.append("circle")
        .attr(
          "r",
          size * (close ? (recorded ? 0.55 : 0.36) : recorded ? 0.86 : 0.58),
        )
        .attr("fill", recorded ? "none" : color)
        .attr("stroke", color)
        .attr("stroke-width", 0.14 * size);
      pins.push({ fx: x(p), fy: y(p), radius: (close ? 0.6 : 0.91) * size });
      if (!recorded) {
        const tag = (tone ? "D" : "O") + p.id;
        g.append("title").text(tag);
        if (compact && !active) continue;
        const preferred = y(p) + (tone ? 1 : -1) * (size + font);
        jerseys.push({
          tag,
          color,
          x: x(p),
          y: preferred,
          playerX: x(p),
          playerY: y(p),
          preferred,
          radius: font * (tag.length === 3 ? 1.23 : 0.97),
        });
      }
    }
  }
  forceSimulation([...pins, ...jerseys])
    .stop()
    .force(
      "x",
      forceX((d) => d.fx ?? d.playerX),
    )
    .force(
      "y",
      forceY((d) => d.fy ?? d.preferred),
    )
    .force("separation", forceCollide((d) => d.radius).iterations(2))
    .tick(18);
  const tags = layer.append("g").attr("pointer-events", "none");
  for (const j of jerseys) {
    if (Math.hypot(j.x - j.playerX, j.y - j.playerY) > 1.3 * size + font)
      tags
        .append("line")
        .attr("x1", j.playerX)
        .attr("y1", j.playerY)
        .attr("x2", j.x)
        .attr("y2", j.y)
        .attr("stroke", j.color)
        .attr("stroke-width", 0.07 * size)
        .attr("opacity", 0.75);
    tags
      .append("text")
      .style("font-size", font + "px")
      .attr("x", j.x)
      .attr("y", j.y)
      .attr("dy", "0.34em")
      .attr("text-anchor", "middle")
      .attr("fill", j.color)
      .attr("stroke", "#0c3935")
      .attr("paint-order", "stroke")
      .attr("stroke-width", 0.25 * font)
      .text(j.tag);
  }
  if (mark) {
    const p = history.at(-1);
    const overlay = layer.append("g").attr("pointer-events", "none");
    overlay
      .append("path")
      .attr(
        "d",
        line()
          .x((m) => m.gripX)
          .y((m) => m.gripY)(history),
      )
      .attr("stroke", "#ffde78")
      .attr("stroke-width", 0.035)
      .attr("fill", "none");
    if (p.drift != null)
      overlay
        .append("path")
        .attr("d", "M-.11,0 H.11 M0,-.11 V.11")
        .attr("transform", "translate(" + p.pivotX + "," + p.pivotY + ")")
        .attr("stroke", "#b5beff")
        .attr("stroke-width", 0.065);
    overlay
      .append("circle")
      .attr("cx", p.gripX)
      .attr("cy", p.gripY)
      .attr("r", 0.135)
      .attr("stroke", "#173d50")
      .attr("stroke-width", 0.035)
      .attr("fill", "#ffde78");
  }
  const cap = current.find((p) => p.capX != null);
  if (cap && selected === cap.id) {
    layer
      .append("path")
      .attr(
        "d",
        line()
          .defined((p) => p.capX != null)
          .x((p) => p.capX)
          .y((p) => p.capY)(history),
      )
      .attr("fill", "none")
      .attr("stroke", "#80cdff")
      .attr("stroke-width", 0.27);
    layer
      .append("path")
      .attr("d", "M0,-1.13 L1.13,0 L0,1.13 L-1.13,0 Z")
      .attr(
        "transform",
        "translate(" +
          cap.capX +
          "," +
          cap.capY +
          ")" +
          (close ? " scale(.62)" : ""),
      )
      .attr("fill", "none")
      .attr("stroke", "#80cdff")
      .attr("stroke-width", 0.22);
  }
  const pass = result.passes.findLast((p) => p.frame <= i);
  const measured = result.sites.filter(
    (p) => p.track <= i && p.track >= Math.max(result.first, i - 10),
  );
  const spot = measured.find((p) => p.track === i);
  if (measured.length)
    layer
      .append("g")
      .attr("pointer-events", "none")
      .selectAll("circle")
      .data(measured)
      .join("circle")
      .attr("cx", (p) => p.x)
      .attr("cy", (p) => p.y)
      .attr("r", (p) => (p === spot ? 0.78 : 0.19))
      .attr("fill", (p) => (p === spot ? "none" : "#94dcff"))
      .attr("stroke", "#94dcff")
      .attr("stroke-width", (p) => (p === spot ? 0.22 : 0.04));
  const info = $("sliceFlightSite");
  info.hidden = !measured.length;
  const exact = pass?.path.find((p) => Math.abs(p.t - i / 10) < 1e-8);
  info.textContent = spot
    ? "Blue ring · disc and shadow at camera frame " +
      spot.video +
      " · estimated height " +
      fmt(spot.height) +
      " m." +
      (exact
        ? " The trial is " +
          fmt(
            Math.hypot(
              exact.x - spot.x,
              exact.y - spot.y,
              exact.height - spot.height,
            ),
          ) +
          " m from this estimate."
        : " No trial disc in flight here.")
    : "Blue dots show recent camera estimates. No clear pair on this frame.";
  const arc = pass?.path.filter((p) => p.t <= i / 10);
  if (
    !mark &&
    arc?.length &&
    i / 10 <= Math.ceil(pass.path.at(-1).t * 10) / 10
  ) {
    layer
      .append("path")
      .attr(
        "d",
        line()
          .x((p) => p.x)
          .y((p) => p.y)(arc),
      )
      .attr("fill", "none")
      .attr("stroke", "#ffde78")
      .attr("stroke-width", 0.23);
    const d = arc.at(-1);
    layer
      .append("circle")
      .attr("cx", d.x)
      .attr("cy", d.y)
      .attr("r", 0.45)
      .attr("fill", "#ffde78");
  }
  return pass;
}

export async function recordedFrames(clip, scrimmage) {
  const data = await fetch(
    "data:application/gzip;base64," + (scrimmage?.data ?? TRACKS[clip - 1]),
  );
  return new Response(
    data.body.pipeThrough(new DecompressionStream("gzip")),
  ).json();
}

export function motionPanel() {
  const tracks = TRACKS;
  const nagoya = SCRIMMAGES;
  const clip = $("sliceClip"),
    first = $("sliceFirst"),
    last = $("sliceLast"),
    start = $("sliceStart");
  const cursor = $("sliceTime"),
    play = $("slicePlay"),
    orders = $("sliceOrders"),
    stance = $("sliceStance"),
    throws = $("sliceThrows");
  const selectedClip = () =>
    Object.hasOwn(nagoya, clip.value) ? clip.value : +clip.value;
  let layer, sequence;
  const offset = () => sequence?.first ?? 0;
  const rate = () => sequence?.hz ?? 10;
  const clock = (i) => (i / rate()).toFixed(sequence ? 3 : 1) + " s";
  let frames,
    result,
    selected = 10,
    animation,
    source;
  const side = (id) => frames[0].players.find((p) => p.id === id).team;
  const label = (id) => (side(id) ? "D" : "O") + id;
  function stop() {
    animation?.stop();
    animation = null;
    play.textContent = "Play";
  }
  function focus(id) {
    selected = id;
    draw();
  }
  function draw() {
    const i = +cursor.value - offset();
    const current = result.samples.get(i),
      runner = current.find((p) => p.id === selected);
    const holder = current.find((p) => p.id === 6 && p.gripX != null);
    const mark = holder && selected === 6 && $("sliceZoom").value === "follow";
    $("slicePitch").setAttribute(
      "viewBox",
      {
        field: sequence ? "-3 -3 100 43" : "-2 -2 113.73 52.77",
        shape: result.view,
        follow: mark ? "63 28.9 8.6 3.99" : fieldView([runner], true),
      }[$("sliceZoom").value],
    );
    const tag = frames[i].holder;
    $("sliceClock").textContent = "Frame " + (i + offset()) + " · " + clock(i);
    $("sliceTag").textContent = tag
      ? "Recorded tag " + label(tag)
      : "No holder tag";
    $("slicePrev").disabled = i === result.first;
    $("sliceNext").disabled = i === result.last;
    $("sliceError").textContent = meanSpeedError(current);
    $("sliceDistance").textContent =
      fmt(mean(current, (p) => p.positionError)) + " m";
    $("sliceName").textContent =
      label(selected) + " · " + fmt(runner.positionError) + " m apart";
    $("sliceVectors").textContent =
      (runner.requestMiss != null
        ? "Requested " +
          pair(runner.requestVx, runner.requestVy) +
          " m/s. " +
          (runner.startSeconds
            ? "Approach " +
              runner.startSeconds +
              " s · miss " +
              fmt(runner.requestMiss) +
              " m/s. "
            : "")
        : "") +
      (frames[i].excludedVelocity
        ? "Track velocity excluded · " + frames[i].excludedVelocity
        : "Speed · track " + fmt(Math.hypot(runner.vx, runner.vy)) + " m/s") +
      " · motor " +
      fmt(Math.hypot(runner.simVx, runner.simVy)) +
      " m/s. " +
      (runner.motionError == null
        ? "No centred velocity check at this edge."
        : "Adjacent positions give " +
          pair(runner.positionVx, runner.positionVy) +
          " m/s.");
    const rows = select("#sliceRows")
      .selectAll("tr")
      .data(current, (p) => p.id)
      .join((enter) => {
        const tr = enter.append("tr");
        tr.append("td").append("button");
        tr.append("td");
        tr.append("td");
        tr.append("td");
        return tr;
      })
      .attr("aria-current", (p) => (p.id === selected ? "true" : null))
      .on("click", (_, p) => focus(p.id));
    rows
      .select("button")
      .text((p) => label(p.id))
      .style("color", (p) => teams[side(p.id)]);
    const available = current.every((p) => p.requestMiss != null);
    $("sliceBasisLabel").hidden = !available;
    const requested = available && $("sliceBasis").value === "request";
    const error = (p) => (requested ? p.requestMiss : p.velocityError);
    $("sliceReference").textContent = requested ? "Request x, y" : "Track x, y";
    rows
      .select("td:nth-child(2)")
      .text((p) =>
        requested ? pair(p.requestVx, p.requestVy) : pair(p.vx, p.vy),
      );
    rows.select("td:nth-child(3)").text((p) => pair(p.simVx, p.simVy));
    rows
      .select("td:nth-child(4)")
      .text((p) => fmt(error(p)))
      .style("color", (p) => (error(p) > 0.5 ? "#ffcf8e" : null));
    const pass = plot(layer, result, i, selected, side, focus, mark);
    const note = $("slicePivotNote");
    note.hidden = !holder;
    if (holder)
      note.textContent = [
        mark
          ? "Gold disc · animated grip. Violet cross · motor pivot."
          : "Follow O6 for a close-up of the grip and pivot.",
        "Grip height " + fmt(holder.gripHeight) + " m.",
        holder.gripReview
          ? holder.gripReview + ". One edge of the hand spans " +
            (holder.handAcross * 100).toFixed(1) + " cm across both faces. Release blocked."
          : "",
        holder.carryAt != null
          ? "The disc jumps " + (holder.carryGap * 100).toFixed(1) +
            " cm in one step at " + holder.carryAt.toFixed(3) + " s."
          : "",
        holder.firstSlip != null
          ? "Pivot moved at " + fmt(holder.firstSlip) + " s."
          : holder.drift == null
            ? "Pivot pending."
            : "Motor pivot held.",
        holder.firstRigLoss != null
          ? "Animation lost the pivot at " + fmt(holder.firstRigLoss) + " s."
          : holder.rigLocked
            ? "Animation holds the foot."
            : "Animation has no locked foot.",
        holder.interruptedAt != null
          ? (holder.interruptedFoot === "L" ? "Left" : "Right") +
            " foot returned " +
            fmt(holder.interruptedGap) +
            " m to its old plant at " +
            fmt(holder.interruptedAt) +
            " s. Step needs review."
          : "",
      ].join(" ");
    $("sliceCamera").hidden = !(
      selected === 10 &&
      result.clip === 4 &&
      i >= 54 &&
      i <= 74
    );
    $("sliceCamera").textContent =
      runner.capX == null
        ? "D10’s shadow overlaps another runner. No camera position here."
        : "◇ D10’s cap above the field · " +
          fmt(runner.capTrackGap) +
          " m from track · " +
          fmt(runner.capMotorGap) +
          " m from motor. The estimate includes head movement and lean.";
    $("sliceDisc").textContent = pass
      ? "Trial at " +
        clock(pass.frame) +
        " · " +
        label(pass.thrower) +
        " · " +
        (pass.blocked ??
          (pass.event && i / 10 >= pass.event.t
            ? pass.event.kind +
              " " +
              (pass.event.ids ?? []).map(label).join(" / ") +
              " at " +
              fmt(pass.event.t) +
              " s"
            : i / 10 > pass.path.at(-1).t
              ? "No reach by end of trial"
              : "Free flight")) +
        (pass.blocked
          ? ". No flight credited."
          : ". Grip angle held, speed and spin assumed.") +
        " A later mock release is conditional on possession."
      : result.script === "coast"
        ? "Free running ignores holder tags. No disc, future targets or new decisions."
        : "Tags supply mock pivot constraints. The replay awards no catches.";
  }
  function setup() {
    stop();
    if (source !== selectedClip()) return;
    $("sliceResult").hidden = true;
    $("sliceSave").disabled = true;
    $("sliceProblem").textContent = "";
    const paired = d10Approach(source, +first.value);
    for (const option of start.options) {
      option.disabled = cameraStart(option.value)
        ? !!sequence || (!paired && !option.selected)
        : !!sequence && ["history", "five", "seven"].includes(option.value);
    }
    orders.disabled = !!sequence || cameraStart(start.value);
    if (orders.disabled) orders.value = "coast";
    orders.querySelector('[value="coast"]').disabled =
      start.value === "history";
    if (start.value === "history" && orders.value === "coast")
      orders.value = "history";
    const canThrow = start.value === "history" && !!passWindow(source);
    throws.disabled = !canThrow;
    if (!canThrow) throws.value = "tags";
    stance.parentElement.hidden = !(
      canThrow &&
      source === 5 &&
      throws.value !== "tags"
    );
    if (stance.parentElement.hidden) stance.value = "";
    $("sliceSetup").textContent =
      "Frames " +
      offset() +
      "–" +
      (frames.length - 1 + offset()) +
      " · " +
      rate() +
      " Hz · " +
      {
        history:
          "Retain the simulated strides and contact history from a frame-zero export start.",
        restart:
          "Prepare each player separately for 1.5 seconds using the exported velocity.",
        positions:
          "Use each player’s last three positions through the first frame. At frame " +
          (offset() + 1) +
          " use the single available interval.",
        lastStep:
          "Use displacement over the last " +
          (sequence ? "1/15" : "1/10") +
          " second for every runner.",
        stride3:
          "Allow a 3 second approach for runners who miss the exported velocity after 1.5 seconds.",
        stride45:
          "Allow a 4.5 second approach for runners who miss the exported velocity after 1.5 seconds.",
        five: "Fit five exported velocities through the first frame.",
        seven: "Fit seven exported velocities through the first frame.",
        camera:
          "Estimate D10’s location and velocity from the cap and its shadow. Keep the other 13 track starts.",
        cameraHistory:
          "Estimate D10’s location and velocity from five cap and shadow pairs. Use three positions through the start for the other 13.",
        cameraVelocity:
          "Fit D10’s incoming velocity to five cap positions. Keep all track positions.",
        cameraPosition: "Start D10 below the cap. Keep all track velocities.",
        rest: "Start every runner stationary to expose the effect of missing motion.",
      }[start.value] +
      (positionStart(start.value) || start.value === "cameraHistory"
        ? " The motor has up to 3 seconds to prepare each stride in isolation."
        : start.value !== "rest"
          ? " Retrospective replay. Exported velocities can include later positions."
          : "") +
      (orders.value === "coast"
        ? " No later targets."
        : " Movement orders use later targets.") +
      (sequence
        ? " Nagoya · 94 × 37 m. Exported velocities available at " +
          sequence.firstVector +
          "–" +
          sequence.lastVector +
          ". Free running only."
        : cameraStart(start.value)
          ? " Change Start state to compare the same free run."
          : canThrow
            ? " Pass trials use five inferred releases."
            : " Pass trials are available in sequences 2 and 5 with continuous history.");
  }
  function run() {
    if (source !== selectedClip()) return;
    setup();
    if (
      !first.checkValidity() ||
      !last.checkValidity() ||
      !first.value ||
      !last.value ||
      +first.value > +last.value
    ) {
      $("sliceProblem").textContent =
        "Choose whole frames from " +
        offset() +
        " to " +
        (frames.length - 1 + offset()) +
        ", with the first at or before the last.";
      return;
    }
    if (cameraStart(start.value) && !d10Approach(source, +first.value)) {
      $("sliceProblem").textContent =
        "D10 needs five visible pairs. Start at 58–65 or 73–74 in sequence 4, or choose a track start.";
      return;
    }
    if (positionStart(start.value) && +first.value === offset()) {
      $("sliceProblem").textContent =
        "Frame " +
        offset() +
        " has no earlier position. Start at frame " +
        (offset() + 1) +
        " or later, or choose an available export for retrospective replay.";
      return;
    }
    const openingFrame = frames[+first.value - offset()];
    if (
      openingFrame.excludedVelocity &&
      !positionStart(start.value) &&
      start.value !== "rest"
    ) {
      $("sliceProblem").textContent =
        "Exported velocities overlap " +
        openingFrame.excludedVelocity +
        ". Use earlier positions where available or choose frames " +
        sequence.firstVector +
        "–" +
        sequence.lastVector +
        ".";
      return;
    }
    const request = {
      clip: source,
      hz: rate(),
      first: +first.value - offset(),
      last: +last.value - offset(),
      start: start.value,
      script: orders.value,
      throws: throws.value,
      pivot: stance.value,
    };
    result = { ...request, ...motionReplay(frames, request) };
    result.sites = PASS_SITES.filter((s) => s.clip === result.clip);
    result.view = fieldView(result.states);
    cursor.min = first.value;
    cursor.max = last.value;
    cursor.value = first.value;
    cursor.disabled = play.disabled = result.first === result.last;
    const opening = result.samples.get(result.first);
    $("sliceOpening").textContent = meanSpeedError(opening);
    const length = opening[0].approachSamples;
    $("sliceCrosscheck").textContent = [
      length === 1 && !cameraStart(start.value)
        ? "Too little history for the fit. Using each recorded vector."
        : "",
      opening.every((p) => p.requestMiss != null)
        ? "Motor vs requested start " +
          fmt(mean(opening, (p) => p.requestMiss)) +
          " m/s."
        : "",
      opening[0].startSeconds
        ? "Longer approaches for " +
          opening.filter((p) => p.startSeconds > 1.5).length +
          " of 14. Prior contact and support are unknown."
        : "",
      opening[0].sourceDifference != null
        ? "Against adjacent positions at the opening, track and motor errors are " +
          fmt(mean(opening, (p) => p.sourceDifference)) +
          " and " +
          fmt(mean(opening, (p) => p.motionError)) +
          " m/s."
        : opening[0].motionError != null
          ? "Motor vs adjacent positions " +
            fmt(mean(opening, (p) => p.motionError)) +
            " m/s."
          : "An adjacent position check needs both neighbouring frames.",
    ]
      .filter(Boolean)
      .join(" ");
    const misses = opening
      .filter((p) => (p.requestMiss ?? velocity(p)) > 0.5)
      .map((p) => label(p.id));
    const c = result.contact;
    $("sliceReview").textContent = [
      sequence &&
      (+first.value < sequence.firstVector || +last.value > sequence.lastVector)
        ? "Some exported velocities overlap excluded samples. Missing vectors are blank. Earlier positions can still support a request."
        : "",
      result.clip === 4 && result.first <= 67 && result.last >= 59
        ? "D10’s apparent reversal conflicts with the cap and shadow. Select D10 to compare."
        : "",
      result.clip === 5 && result.first < 37 && result.last >= 16
        ? "O6's holder tag extends into the airborne pass. See Read the pass for the camera comparison."
        : "",
      result.clip === 5 && result.plan.origin === 0
        ? "Check O10 at frame zero. The source vector predicts " +
          Math.round(CAP_CHECK.predicted) +
          " px/s across the camera. The cap moves at " +
          Math.round(CAP_CHECK.observed) +
          " px/s."
        : "",
      misses.length
        ? "Check opening velocity for " + misses.join(", ") + "."
        : "",
      c
        ? "First contact for review · " +
          c.ids.map(label).join(" / ") +
          " at " +
          fmt(result.plan.origin / result.hz + c.t) +
          " s."
        : "No flagged contact in simulated time.",
      result.shifts ? result.shifts + " support shifts." : "",
      "Possession and tactics unverified.",
    ]
      .filter(Boolean)
      .join(" ");
    $("sliceResult").hidden = false;
    $("sliceSave").disabled = false;
    draw();
  }
  let requestNumber = 0;
  async function load(inspect = false) {
    stop();
    const serial = ++requestNumber;
    const requested = selectedClip();
    const incoming = nagoya[requested];
    $("sliceRun").disabled = true;
    $("sliceSave").disabled = true;
    $("sliceResult").hidden = true;
    $("sliceSetup").textContent = "Loading sequence " + requested + "…";
    try {
      const decoded = await recordedFrames(requested, incoming);
      if (serial !== requestNumber) return;
      const fromScrimmage = !!sequence;
      sequence = incoming;
      frames = decoded;
      select("#slicePitch").selectAll("*").remove();
      layer = pitch("#slicePitch", !!sequence);
      $("sliceHeading").textContent =
        "Ultimate  /  7 v 7  /  " +
        (sequence ? "Nagoya · 15 Hz" : "Q2 · 10 Hz");
      first.min = last.min = offset();
      first.max = last.max = frames.length - 1 + offset();
      stance.value = "";
      if (sequence) {
        first.value = inspect === "nagoya" ? 2 : 3;
        last.value = +first.value + 6;
        start.value = "positions";
        orders.value = "coast";
        $("sliceZoom").value = "shape";
        selected = 1;
      } else if (inspect === "pass" || inspect === "step") {
        const step = inspect === "step";
        first.value = step ? 0 : 14;
        last.value = step ? 37 : 71;
        start.value = "history";
        orders.value = "sprint";
        throws.value = "forehand";
        if (step) stance.value = "early";
        $("sliceZoom").value = step ? "follow" : "shape";
        selected = step ? 6 : 10;
      } else if (inspect === "sprint") {
        first.value = 11;
        last.value = 16;
        start.value = "stride3";
        orders.value = "coast";
        $("sliceZoom").value = "follow";
        selected = 9;
      } else if (inspect === "cap") {
        first.value = 61;
        last.value = 71;
        start.value = "cameraHistory";
        $("sliceZoom").value = "follow";
        selected = 10;
      } else if (source !== undefined) {
        if (fromScrimmage) {
          start.value = "positions";
          orders.value = "history";
        }
        if (cameraStart(start.value)) start.value = "restart";
        first.value = positionStart(start.value) ? 2 : 0;
        last.value = Math.min(40, frames.length - 1);
      }
      source = requested;
      $("sliceRun").disabled = false;
      run();
      if (inspect === "pass" || inspect === "step") {
        cursor.value = inspect === "step" ? 14 : 25;
        draw();
      }
    } catch (e) {
      if (serial !== requestNumber) return;
      $("sliceSetup").textContent = "Sequence unavailable. " + e.message;
      throw e;
    }
  }
  select(clip)
    .append("optgroup")
    .attr("label", "UFA · 10 Hz")
    .selectAll("option")
    .data(range(1, tracks.length + 1))
    .join("option")
    .attr("value", String)
    .text((n) => "Q2 · " + n);
  select(clip)
    .append("optgroup")
    .attr("label", "Nagoya · 15 Hz")
    .selectAll("option")
    .data(Object.keys(nagoya))
    .join("option")
    .attr("value", String)
    .text((n) => "Nagoya · " + n);
  clip.value = 5;
  clip.onchange = () => load();
  $("sliceNagoya").onclick = () => {
    clip.value = "2_1_2";
    load("nagoya");
  };
  $("sliceFast").onclick = () => {
    clip.value = 5;
    load("sprint");
  };
  $("sliceBasis").onchange = () => draw();
  $("sliceD10").onclick = () => {
    clip.value = 4;
    load("cap");
  };
  $("slicePass").onclick = () => {
    clip.value = 5;
    load("pass");
  };
  $("sliceStep").onclick = () => {
    clip.value = 5;
    load("step");
  };
  stance.onchange = () => {
    const at = cursor.value;
    run();
    if (!$("sliceResult").hidden) {
      cursor.value = at;
      draw();
    }
  };
  $("sliceZoom").onchange = () => draw();
  first.oninput = last.oninput = setup;
  orders.onchange = start.onchange = throws.onchange = run;
  $("sliceRun").onclick = run;
  $("slicePrev").onclick = () => {
    stop();
    cursor.stepDown();
    draw();
  };
  $("sliceNext").onclick = () => {
    stop();
    cursor.stepUp();
    draw();
  };
  cursor.oninput = () => {
    stop();
    draw();
  };
  $("sliceSpeed").onchange = stop;
  play.onclick = () => {
    if (animation) return stop();
    const from = +cursor.value === +cursor.max ? +cursor.min : +cursor.value;
    const speed = +$("sliceSpeed").value;
    cursor.value = from;
    draw();
    play.textContent = "Pause";
    animation = timer((elapsed) => {
      const at = Math.min(
        +cursor.max,
        from + Math.floor((elapsed * speed * result.hz) / 1000),
      );
      if (at !== +cursor.value) {
        cursor.value = at;
        draw();
      }
      if (at === +cursor.max) stop();
    });
  };
  $("sliceSave").onclick = () => {
    const sites = new Map(result.sites.map((p) => [p.track, p]));
    const name = sequence ? result.clip : "2_" + result.clip;
    const rows = result.states.map((s) => ({
      motor: REVISION,
      dataset: sequence?.dataset ?? "UFATrack",
      source: name,
      hz: result.hz,
      elapsed_s: (s.frame - result.first) / result.hz,
      excludedVelocity: frames[s.frame].excludedVelocity,
      start: result.start,
      origin: result.plan.origin + offset(),
      script: result.script,
      disc: result.throws,
      openingPivot: result.pivot,
      pivotReview:
        s.id === 6 && s.frame === 14 ? result.passes[0]?.blocked : undefined,
      cameraFrame: sites.get(s.frame)?.video,
      discEstimateX: sites.get(s.frame)?.x,
      discEstimateY: sites.get(s.frame)?.y,
      discEstimateHeight: sites.get(s.frame)?.height,
      player: label(s.id),
      ...s,
      frame: s.frame + offset(),
      latestInputFrame:
        s.latestInputFrame == null ? undefined : s.latestInputFrame + offset(),
    }));
    const url = URL.createObjectURL(
      new Blob([csvFormat(rows) + "\n"], { type: "text/csv" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download =
      name +
      "-" +
      (result.first + offset()) +
      "-" +
      (result.last + offset()) +
      ".csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  new ResizeObserver(() => {
    if (result && !$("sliceResult").hidden && !$("motionPanel").hidden) draw();
  }).observe($("slicePitch"));
  return {
    stop,
    show() {
      if (!frames) load();
    },
  };
}
