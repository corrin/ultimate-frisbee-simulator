import { csvFormat, extent, line, mean, range, select, timer } from "d3";
import { motionReplay, passWindow } from "./motion-replay.js";
import { cameraStart, d10Approach } from "./d10.js";
import { positionStart } from "./approach-vector.js";

const $ = (id) => document.getElementById(id);
const fmt = (n) => n.toFixed(2);
const velocity = (p) => p.velocityError;
const pair = (x, y) => fmt(x) + ", " + fmt(y);
const clock = (i) => (i / 10).toFixed(1) + " s";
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

export function pitch(selector = "#slicePitch") {
  const svg = select(selector);
  const field = svg
    .append("g")
    .attr("stroke", "#8bbab2")
    .attr("stroke-width", 0.14)
    .attr("fill", "none");
  for (const x of [0, 91.44])
    field
      .append("rect")
      .attr("x", x)
      .attr("width", 18.29)
      .attr("height", 48.77)
      .attr("fill", "#194940");
  for (const x of range(1, 8))
    field
      .append("path")
      .attr("d", "M" + (18.29 + 9.144 * x) + " 0 v48.77")
      .attr("opacity", 0.36);
  field.append("rect").attr("width", 109.73).attr("height", 48.77);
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
  const history = range(Math.max(i - 12, result.first), i + 1).map((t) =>
    result.samples.get(t).find((p) => p.id === selected),
  );
  const arrow = (g, dx, dy, k, color) => {
    if (Math.hypot(dx, dy) < 0.2) return;
    g.append("line")
      .attr("x2", dx * 0.4)
      .attr("y2", dy * 0.4)
      .attr("stroke", color)
      .attr("stroke-width", (close ? 0.12 : 0.19) * size)
      .attr("marker-end", "url(#v" + k + ")");
  };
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
      if (!recorded)
        g.append("text")
          .style("font-size", close ? (mark ? "0.29px" : "0.95px") : null)
          .attr("x", close ? size * (tone ? 1.16 : -1.16) : 0)
          .attr("y", close ? 0.34 * size : tone ? 2.2 : -1.12)
          .attr("text-anchor", close ? (tone ? "start" : "end") : "middle")
          .attr("fill", color)
          .attr("stroke", "#0c3935")
          .attr("paint-order", "stroke")
          .attr("stroke-width", 0.4 * size)
          .text((tone ? "D" : "O") + p.id);
    }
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

export function motionPanel() {
  const tracks = TRACKS;
  const clip = $("sliceClip"),
    first = $("sliceFirst"),
    last = $("sliceLast"),
    start = $("sliceStart");
  const cursor = $("sliceTime"),
    play = $("slicePlay"),
    orders = $("sliceOrders"),
    stance = $("sliceStance"),
    throws = $("sliceThrows");
  const layer = pitch();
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
    const i = +cursor.value;
    const current = result.samples.get(i),
      runner = current.find((p) => p.id === selected);
    const holder = current.find((p) => p.id === 6 && p.gripX != null);
    const mark = holder && selected === 6 && $("sliceZoom").value === "follow";
    $("slicePitch").setAttribute(
      "viewBox",
      {
        field: "-2 -2 113.73 52.77",
        shape: result.view,
        follow: mark ? "63 28.9 8.6 3.99" : fieldView([runner], true),
      }[$("sliceZoom").value],
    );
    const tag = frames[i].holder;
    $("sliceClock").textContent = "Frame " + i + " · " + clock(i);
    $("sliceTag").textContent = tag
      ? "Recorded tag " + label(tag)
      : "No holder tag";
    $("slicePrev").disabled = i === result.first;
    $("sliceNext").disabled = i === result.last;
    $("sliceError").textContent = fmt(mean(current, velocity)) + " m/s";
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
      "Speed · track " +
      fmt(Math.hypot(runner.vx, runner.vy)) +
      " m/s · motor " +
      fmt(Math.hypot(runner.simVx, runner.simVy)) +
      " m/s. " +
      (runner.sourceDifference == null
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
    if (source !== +clip.value) return;
    $("sliceResult").hidden = true;
    $("sliceSave").disabled = true;
    $("sliceProblem").textContent = "";
    const paired = d10Approach(source, +first.value);
    for (const option of start.options)
      if (cameraStart(option.value))
        option.disabled = !paired && !option.selected;
    orders.disabled = cameraStart(start.value);
    if (orders.disabled) orders.value = "coast";
    orders.querySelector('[value="coast"]').disabled =
      start.value === "history";
    if (start.value === "history" && orders.value === "coast")
      orders.value = "history";
    const canThrow = start.value === "history" && !!passWindow(+clip.value);
    throws.disabled = !canThrow;
    if (!canThrow) throws.value = "tags";
    stance.parentElement.hidden = !(
      canThrow &&
      source === 5 &&
      throws.value !== "tags"
    );
    if (stance.parentElement.hidden) stance.value = "";
    $("sliceSetup").textContent =
      "Frames 0–" +
      (frames.length - 1) +
      " · 10 Hz · " +
      {
        history:
          "Retain the simulated strides and contact history from a frame-zero export start.",
        restart:
          "Prepare each player separately for 1.5 seconds using the exported velocity.",
        positions:
          "Use each player’s last three positions through the first frame. At frame 1 use the single available interval.",
        lastStep:
          "Use displacement over the last 0.1 seconds for every runner.",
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
      (cameraStart(start.value)
        ? " Change Start state to compare the same free run."
        : canThrow
          ? " Pass trials use five inferred releases."
          : " Pass trials are available in sequences 2 and 5 with continuous history.");
  }
  function run() {
    if (source !== +clip.value) return;
    setup();
    if (
      !first.checkValidity() ||
      !last.checkValidity() ||
      !first.value ||
      !last.value ||
      +first.value > +last.value
    ) {
      $("sliceProblem").textContent =
        "Choose whole frames from 0 to " +
        (frames.length - 1) +
        ", with the first at or before the last.";
      return;
    }
    if (cameraStart(start.value) && !d10Approach(source, +first.value)) {
      $("sliceProblem").textContent =
        "D10 needs five visible pairs. Start at 58–65 or 73–74 in sequence 4, or choose a track start.";
      return;
    }
    if (positionStart(start.value) && +first.value === 0) {
      $("sliceProblem").textContent =
        "Frame 0 has no earlier position. Start at frame 1 or later, or choose an export for retrospective replay.";
      return;
    }
    const request = {
      clip: +clip.value,
      first: +first.value,
      last: +last.value,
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
    $("sliceOpening").textContent = fmt(mean(opening, velocity)) + " m/s";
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
      opening[0].motionError != null
        ? "Against adjacent positions at the opening, track and motor errors are " +
          fmt(mean(opening, (p) => p.sourceDifference)) +
          " and " +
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
          fmt(result.plan.origin / 10 + c.t) +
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
  async function load(inspect = false) {
    stop();
    const requested = +clip.value;
    $("sliceRun").disabled = true;
    $("sliceSave").disabled = true;
    $("sliceResult").hidden = true;
    $("sliceSetup").textContent = "Loading sequence " + requested + "…";
    try {
      const data = await fetch(
        "data:application/gzip;base64," + tracks[requested - 1],
      );
      const decoded = await new Response(
        data.body.pipeThrough(new DecompressionStream("gzip")),
      ).json();
      if (requested !== +clip.value) return;
      frames = decoded;
      first.max = last.max = frames.length - 1;
      stance.value = "";
      if (inspect === "pass" || inspect === "step") {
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
      $("sliceSetup").textContent = "Sequence unavailable. " + e.message;
      throw e;
    }
  }
  select(clip)
    .selectAll("option")
    .data(range(1, tracks.length + 1))
    .join("option")
    .attr("value", String)
    .text((n) => "Q2 · " + n);
  clip.value = 5;
  clip.onchange = () => load();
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
    const from = +cursor.value === result.last ? result.first : +cursor.value;
    const speed = +$("sliceSpeed").value;
    cursor.value = from;
    draw();
    play.textContent = "Pause";
    animation = timer((elapsed) => {
      const at = Math.min(
        result.last,
        from + Math.floor((elapsed * speed) / 100),
      );
      if (at !== +cursor.value) {
        cursor.value = at;
        draw();
      }
      if (at === result.last) stop();
    });
  };
  $("sliceSave").onclick = () => {
    const sites = new Map(result.sites.map((p) => [p.track, p]));
    const rows = result.states.map((s) => ({
      motor: REVISION,
      source: "2_" + result.clip,
      start: result.start,
      origin: result.plan.origin,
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
    }));
    const url = URL.createObjectURL(
      new Blob([csvFormat(rows) + "\n"], { type: "text/csv" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download =
      "2_" + result.clip + "-" + result.first + "-" + result.last + ".csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return {
    stop,
    show() {
      if (!frames) load();
    },
  };
}
