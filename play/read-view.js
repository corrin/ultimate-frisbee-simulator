import {
  csvFormat,
  extent,
  group,
  line,
  select,
  timer,
  mean,
  interpolateArray,
} from "d3";
import { openPass, readPass } from "./read-pass.js";
import { scoreRead, reads } from "./read-score.js";
import { approaches, o10Start, throughApproach } from "./receiver-start.js";
import { positionFrame } from "./approach-vector.js";
import { lookOptions } from "./early-look.js";
import { jumpOptions, reviewJump } from "./receiver-jump.js";
import early from "../examples/early-openings.json" with { type: "json" };
import { pitch } from "./motion-view.js";
import { passEyes } from "./bodycam.js";
import { pixels } from "./pass-camera.js";

const $ = (id) => document.getElementById(id);
const time = (t) => t.toFixed(2) + " s";
const distance = (d) => d.toFixed(2) + " m";
const kit = ["#78edd5", "#ffac86"];
const gold = "#ffd68d";
const sites = ARC_SITES;
const receiverSites = O10_CHECK;
const runup = receiverSites.filter((d) => d.clear);
const atTag = receiverSites.filter((d) => d.video === 333);
const headInk = "#dfb5ff";
const label = (p) => (p.team ? "D" : "O") + p.id;
const move = (action) =>
  action.reach
    ? "Reach for the disc"
    : action.move === "pursue"
      ? "Pursue the pass"
      : action.look === "disc"
        ? "Track the disc"
        : action.look === "hold"
          ? "Hold course"
          : "Check " + action.look;
const path = line()
  .x((p) => p.x)
  .y((p) => p.y);

function fieldFrame(
  layer,
  active,
  current,
  history,
  track,
  estimates,
  selectPlayer,
  zoom,
) {
  const pitch = $("readPitch");
  const trail = history.slice(0, current + 1);
  const { players, disc } = history[current];
  const runner = players.find((p) => p.id === active);
  const past = trail.map((f) => f.players.find((p) => p.id === active));
  const measured = track.map((f) => f.players.find((p) => p.id === active));
  const discTrail = trail.map((f) => ({ x: f.disc[0], y: f.disc[2] }));
  const compare = active === 10 && zoom;
  const showTag = compare && history[current].t >= track.at(-1).t - 1e-9;
  const tagged = { x: atTag[0].discX, y: atTag[0].discY };
  const points = zoom
    ? [
        ...history.flatMap((f) =>
          f.players.filter((p) => p.id === active || p.id === 9 || p.id === 10),
        ),
        ...history.map((f) => ({ x: f.disc[0], y: f.disc[2] })),
        ...measured,
        ...estimates,
        ...receiverSites,
        tagged,
      ]
    : [...players, ...measured, ...discTrail, ...estimates];
  const [l, r] = extent(points, (p) => p.x),
    [a, b] = extent(points, (p) => p.y);
  const narrow = matchMedia("(max-width:560px)").matches;
  const aspect = narrow ? 1 : 16 / 9;
  const padding = zoom ? 4 : 8;
  const w = Math.max(
      zoom ? 14 : narrow ? 42 : 56,
      r - l + padding,
      (b - a + padding) * aspect,
    ),
    h = w / aspect;
  const scale = zoom ? w / (narrow ? 35 : 52) : 1;
  pitch.setAttribute(
    "viewBox",
    [(l + r - w) / 2, (a + b - h) / 2, w, h].join(" "),
  );
  layer.selectAll("*").remove();
  for (const [route, color, dash] of [
    [measured, "#fff", ".45 .46"],
    [past, kit[runner.team], null],
    [discTrail, gold, null],
  ]) {
    layer
      .append("path")
      .attr("d", path(route))
      .attr("fill", "none")
      .attr("stroke", color)
      .attr("stroke-width", 0.28 * scale)
      .attr("stroke-dasharray", dash);
  }
  layer
    .selectAll("circle.shadow")
    .data(estimates)
    .join("circle")
    .attr("class", "shadow")
    .attr("cx", (d) => d.x)
    .attr("cy", (d) => d.y)
    .attr("r", 0.13 * scale)
    .attr("stroke", "#103d39")
    .attr("stroke-width", 0.065 * scale)
    .attr("fill", gold);
  for (const p of players) {
    if (zoom && p.id !== active && p.id !== 9 && p.id !== 10) continue;
    const g = layer
      .append("g")
      .attr("class", "player")
      .attr(
        "transform",
        "translate(" + p.x + "," + p.y + ") scale(" + scale + ")",
      )
      .on("click", () => selectPlayer(p.id));
    const color = kit[p.team];
    g.append("circle").attr("r", 1.4).attr("fill", "transparent");
    g.append("line")
      .attr("x2", (p.vx * 0.33) / scale)
      .attr("y2", (p.vy * 0.33) / scale)
      .attr("stroke", color)
      .attr("stroke-width", 0.21);
    if (p.id === active)
      g.append("circle")
        .attr("r", 1.6)
        .attr("fill", "none")
        .attr("stroke", "#fff")
        .attr("stroke-width", 0.17);
    g.append("circle")
      .attr("r", 0.7)
      .attr("fill", color)
      .attr("stroke", "#113234")
      .attr("stroke-width", 0.12);
    g.append("text")
      .attr("text-anchor", "middle")
      .attr("fill", color)
      .attr("y", p.team ? 3.2 : showTag ? -3.4 : -2)
      .attr("font-size", narrow ? 1.8 : 1.32)
      .attr("font-weight", "700")
      .attr("paint-order", "stroke")
      .attr("stroke", "#103d39")
      .attr("stroke-width", 0.27)
      .text(label(p));
  }
  const plate = layer
    .append("g")
    .attr("transform", "translate(" + disc[0] + "," + disc[2] + ")");
  plate
    .append("circle")
    .attr("fill", gold)
    .attr("r", 0.57 * scale)
    .attr("stroke", "#103d39")
    .attr("stroke-width", 0.1 * scale);
  if (compare) {
    layer
      .selectAll("circle.head-site")
      .data(runup)
      .join("circle")
      .attr("class", "head-site")
      .attr("cx", (r) => r.x)
      .attr("cy", (r) => r.y)
      .attr("r", 0.22 * scale)
      .attr("stroke", "#352042")
      .attr("stroke-width", 0.07 * scale)
      .attr("fill", headInk)
      .attr("pointer-events", "none");
  }
  if (showTag) {
    for (const [p, colour, size] of [
      [measured.at(-1), "white", 0.55],
      [tagged, gold, 0.56],
      ...atTag.map((p) => [p, headInk, 0.3]),
    ])
      layer
        .append("circle")
        .attr("class", "tag-site")
        .attr("cx", p.x)
        .attr("cy", p.y)
        .attr("r", size * scale)
        .attr("fill", "none")
        .attr("stroke", colour)
        .attr("stroke-width", 0.15 * scale)
        .attr("pointer-events", "none");
  }
}

export function readPanel() {
  const pitches = ARC_STARTS,
    reference = ARC_TRACK,
    approachFrames = ARC_PREFIX;
  let track = reference.slice(7),
    estimates,
    jump;
  const plan = $("readPlan"),
    mode = $("readModeChoice"),
    opening = $("readOpening"),
    shoulder = $("readShoulder"),
    at = $("readJumpAt"),
    approach = $("readStartO10"),
    flight = $("readFlight"),
    speed = $("readHz"),
    choice = $("readPlayer"),
    clock = $("readClock");
  const scores = $("readStatus"),
    toggle = $("readToggle");
  const layer = pitch("#readPitch");
  for (const [id, r] of Object.entries(reads)) plan.add(new Option(r.name, id));
  for (const [id, name] of Object.entries(approaches))
    approach.add(new Option(name, id));
  plan.value = "left";
  const players = track[0].players;
  for (const p of players) choice.add(new Option(label(p), p.id));
  choice.value = "9";
  let result,
    logs,
    metrics,
    hz,
    viewer,
    animation,
    working = false,
    serial = 0,
    eye = false,
    zoom = true,
    runKey;
  const controls = [mode, plan, speed, flight, approach, opening, shoulder, at];
  const startFrame = () => (mode.value === "look" ? +opening.value : 25);
  const key = () =>
    mode.value === "regular"
      ? [flight.value, plan.value, speed.value, approach.value].join("-")
      : [
          flight.value,
          mode.value,
          startFrame(),
          shoulder.value,
          speed.value,
          ...(mode.value === "jump" ? [at.value || "none"] : []),
        ].join("-");
  function settings() {
    const regular = mode.value === "regular",
      bidding = mode.value === "jump";
    plan.parentElement.hidden = approach.parentElement.hidden = !regular;
    opening.parentElement.hidden = mode.value !== "look";
    shoulder.parentElement.hidden = regular;
    at.parentElement.hidden = !bidding;
    for (const option of flight.options)
      option.disabled = !regular && !Object.hasOwn(early[25], option.value);
    for (const option of shoulder.options)
      option.disabled =
        bidding && !["firstRight", "left"].includes(option.value);
    if (flight.selectedOptions[0].disabled) flight.value = "forehand";
    if (shoulder.selectedOptions[0].disabled) shoulder.value = "firstRight";
  }
  const who = () => players.find((p) => p.id === +choice.value);
  function stop() {
    animation?.stop();
    animation = undefined;
    toggle.textContent = "Play";
  }
  function setBusy(busy) {
    working = busy;
    for (const el of [...controls, $("readRun")]) el.disabled = busy;
    $("seeTag").disabled =
      busy ||
      !result ||
      result.history.at(-1).t < track.at(-1).t - 1e-9 ||
      !!result.contact ||
      !!result.shift;
    for (const id of [
      "readClock",
      "readToggle",
      "readPrev",
      "readNext",
      "readSave",
      "readPlayer",
      "readField",
      "readZoom",
      "readEye",
    ])
      $(id).disabled = busy || !result;
  }
  function renderLog() {
    const events = logs.get(+choice.value) ?? [];
    const visible = events.filter((d) => d.visual.disc);
    $("readFirst").textContent = visible.length
      ? time(visible[0].delivered)
      : "None";
    $("readPursue").textContent = events.filter(
      (d) => d.action.move === "pursue",
    ).length;
    select("#readPulses")
      .selectAll("button")
      .data(events)
      .join("button")
      .attr("aria-label", (d) => time(d.delivered) + " " + move(d.action))
      .attr("title", (d) => time(d.delivered) + " · " + move(d.action))
      .attr("class", (d) =>
        d.action.move === "pursue" ? "close" : d.visual.disc ? "seen" : "",
      )
      .on("click", (_, d) => {
        stop();
        clock.value = Math.round(d.delivered * hz);
        draw();
      });
    const rows = select("#readLog").selectAll("tr").data(events).join("tr");
    rows
      .selectAll("td")
      .data((d) => [
        time(d.delivered),
        label(who()),
        d.visual.disc ? d.visual.disc.span + " mrad" : "No cue",
        move(d.action),
      ])
      .join("td")
      .text(String);
  }
  function choose(id) {
    choice.value = id;
    renderLog();
    draw();
  }
  function draw() {
    if (!result) return;
    const index = +clock.value;
    const { t } = result.history[index],
      id = +choice.value;
    const event = logs.get(id)?.findLast((e) => e.delivered <= t + 1e-9);
    const cue = event?.visual.disc;
    $("readTime").textContent = time(t);
    if (jump) {
      const runner = result.jumps[index].find((p) => p.id === 10);
      $("readJumpCurrent").textContent =
        t > jump.through + 1e-9
          ? "Disputed frame. Distance withheld."
          : "O10 · " +
            (runner.airborne ? "airborne" : runner.state) +
            " · Hip lift " +
            distance(runner.lift) +
            " · Wrist to disc centre " +
            distance(runner.wristGap);
    }
    $("readWho").textContent =
      label(who()) +
      " · " +
      (event
        ? "decision at " + time(event.delivered)
        : "before first delivery");
    $("readIntent").textContent = event
      ? move(event.action)
      : "Continue the opening run";
    $("readPacket").textContent = cue
      ? "Disc at " + cue.x + ", " + cue.y + " px · " + cue.span + " mrad"
      : event
        ? "Disc unidentified"
        : "View pending";
    $("readDelay").textContent = event
      ? "Captured at " +
        time(event.captured) +
        ", delivered 0.10 s later. No calls."
      : "The first sample reaches the player after 0.10 s.";
    select("#readPulses")
      .selectAll("button")
      .attr("aria-pressed", (d) => d === event);
    if (eye && event) {
      try {
        viewer ??= passEyes($("readScreen"), result.lineup);
        viewer(result, Math.round(event.captured * hz), id);
      } catch (e) {
        eye = false;
        scores.textContent = "3D unavailable. Showing overhead.";
        console.warn(e);
      }
    }
    const showEye = !!(eye && event);
    $("readField").setAttribute("aria-pressed", !eye && !zoom);
    $("readZoom").setAttribute("aria-pressed", !eye && zoom);
    $("readEye").setAttribute("aria-pressed", eye);
    $("readPitch").toggleAttribute("hidden", showEye);
    $("readScreen").hidden = !showEye;
    const cursor = $("readCursor").style;
    cursor.display = showEye && cue ? "block" : "none";
    if (showEye && cue) {
      cursor.left = ((cue.x + 0.5) * 100) / pixels.width + "%";
      cursor.top = ((cue.y + 0.5) * 100) / pixels.height + "%";
    }
    if (!showEye)
      fieldFrame(
        layer,
        id,
        index,
        result.history,
        track,
        estimates,
        choose,
        zoom,
      );
    $("readKey").textContent = showEye
      ? "Image from " +
        time(event.captured) +
        ". " +
        (cue
          ? "The ring marks the disc cue."
          : "No complete disc cue in this image.")
      : eye
        ? "Overhead until the first observation arrives."
        : "Disc height " +
          distance(result.history[index].disc[1]) +
          ". White dashes trace the recorded run. Gold dots show shadow estimates. The gold line traces the simulated flight." +
          (id === 10 && zoom
            ? t >= track.at(-1).t - 1e-9
              ? " At frame 333 the rings mark the tracked player in white, the disc in gold and possible head positions in violet."
              : " Violet dots show O10’s estimated head positions before the jump."
            : "");
  }
  async function run() {
    stop();
    const stamp = ++serial;
    const frame = startFrame(),
      type = flight.value;
    const rate = +speed.value;
    const regular = mode.value === "regular",
      bidding = mode.value === "jump";
    const duration = (37 - frame) / 10;
    const config = bidding
      ? jumpOptions(shoulder.value, at.value ? +at.value : null, rate)
      : {
          ...(regular ? reads[plan.value] : lookOptions(shoulder.value)),
          duration,
          dt: 1 / rate,
        };
    setBusy(true);
    scores.textContent = "Preparing 14 moving starts…";
    try {
      await new Promise(requestAnimationFrame);
      const request = regular
        ? o10Start(approachFrames.slice(-5), approach.value)
        : positionFrame(approachFrames.slice(frame - 18, frame - 15), 2);
      const trial = await readPass(
        openPass(request, regular ? pitches[type] : early[frame][type]),
        {
          ...config,
          bake: true,
          progress: async (t) => {
            if (stamp !== serial) throw Error("Cancelled");
            scores.textContent =
              t > duration
                ? "Checking the landing…"
                : "Simulating " + time(t) + " of " + time(duration);
            await new Promise(requestAnimationFrame);
          },
        },
      );
      if (stamp !== serial) return;
      track = reference.slice(frame - 18).map((f, i) => ({ ...f, t: i / 10 }));
      estimates = sites
        .filter((s) => regular || s.video >= 298)
        .map((s) => ({ ...s, t: s.t + (25 - frame) / 10 }));
      jump = bidding ? reviewJump(trial, request, track) : undefined;
      result = bidding
        ? {
            ...trial,
            history: trial.history.slice(0, Math.round(duration * rate) + 1),
            decisions: trial.decisions.filter(
              (d) => d.delivered <= duration + 1e-9,
            ),
            ground: trial.ground <= duration ? trial.ground : undefined,
            contact: trial.contact?.t <= duration ? trial.contact : undefined,
            shift: trial.shift?.t <= duration ? trial.shift : undefined,
            touch: trial.touch?.t <= duration ? trial.touch : undefined,
          }
        : trial;
      $("readSpan").textContent = (frame / 10).toFixed(1) + "–3.7 s";
      if (!regular) choice.value = "10";
      $("readJumpCurrent").hidden = !bidding;
      $("readTestNote").hidden = regular;
      $("readTestNote").textContent = jump
        ? (jump.takeoff != null
            ? "Takeoff " +
              time(jump.takeoff) +
              (jump.land != null
                ? " · Landing " + time(jump.land)
                : " · Landing unresolved")
            : at.value
              ? "Jump requested. Takeoff unresolved."
              : "No jump requested.") +
          " · Closest wrist " +
          distance(jump.minWrist) +
          " at " +
          time(jump.closest) +
          "." +
          (jump.contact != null
            ? " Contact under review at " + time(jump.contact) + "."
            : "")
        : "O10 uses the selected glance. The other 13 players check left after two misses. Compare the same flight and opening at both rates.";
      hz = rate;
      runKey = key();
      logs = group(result.decisions, (d) => d.id);
      metrics = scoreRead(result, track, request).metrics;
      const vector = (frame) => {
        const { vx, vy } = frame.players.find((p) => p.id === 10);
        return "(" + vx.toFixed(2) + ", " + vy.toFixed(2) + ")";
      };
      $("receiverVelocity").textContent =
        "Opening velocity in m/s · requested " +
        vector(request) +
        " · achieved " +
        vector(result.history[0]) +
        ".";
      const clear = throughApproach(
        result.history
          .filter(
            (f) => f.t < (result.contact?.t ?? result.shift?.t ?? Infinity),
          )
          .slice(Math.round(((25 - frame) * rate) / 10))
          .map((f, i) => ({ ...f, t: i / rate })),
        runup,
      ).slice(1);
      $("receiverError").textContent = clear.length
        ? "Over 0.8 s from 2.5 s, O10 averages " +
          distance(mean(clear, (d) => d.trackGap)) +
          " from the track and " +
          distance(mean(clear, (d) => d.headGap)) +
          " from the camera estimate."
        : "Play stopped before the full approach could be compared.";
      const [low, high] = extent(atTag, (r) => r.toHeadXY);
      $("receiverSite").textContent =
        "At frame 333, the filmed disc is " +
        distance(atTag[0].toTrackXY) +
        " from the tracked position horizontally. The head and shadow suggest " +
        low.toFixed(2) +
        "–" +
        distance(high) +
        ". The overlapping shadows leave the catch unresolved.";
      clock.max = result.history.length - 1;
      const firstMove = logs
        .get(+choice.value)
        ?.find((d) => d.action.move === "pursue");
      clock.value = Math.round(
        rate * (jump?.closest ?? firstMove?.delivered ?? 0.1),
      );
      scores.textContent =
        "Simulated " + result.decisions.length + " decisions";
      $("readPath").textContent = distance(metrics.path);
      $("readGap").textContent = distance(metrics.gap);
      const misses = estimates
        .filter(
          (p) =>
            p.t <= result.history.at(-1).t &&
            p.t <
              (result.contact?.t ??
                result.shift?.t ??
                result.ground ??
                result.touch?.t ??
                Infinity),
        )
        .map((p) => {
          const tick = p.t * hz;
          const [x, h, y] = interpolateArray(
            result.history[Math.floor(tick)].disc,
            result.history[Math.ceil(tick)].disc,
          )(tick % 1);
          return Math.hypot(p.x - x, p.y - y, p.height - h);
        });
      const mismatch = misses.length
        ? "At " +
          misses.length +
          " later samples the disc differs from the shadow estimate by " +
          distance(mean(misses)) +
          " on average. "
        : "";
      $("readVerdict").textContent =
        mismatch +
        "At +" +
        time(metrics.through) +
        " the recorded gap was " +
        distance(metrics.observedGap) +
        ". O10 is " +
        distance(metrics.o10Position) +
        " from the recorded position.";
      $("readEnd").textContent = result.touch
        ? "Possible touch. Play stopped."
        : result.ground != null
          ? "Disc grounded. Play stopped."
          : result.contact || result.shift
            ? "Contact or support requires review."
            : "No confirmed catch. Flight and starting gaze are estimates.";
      renderLog();
      draw();
    } catch (e) {
      if (stamp === serial) {
        scores.textContent = "Cannot run this play. " + e.message;
        throw e;
      }
    } finally {
      if (stamp === serial) setBusy(false);
    }
  }
  choice.onchange = () => choose(choice.value);
  $("readField").onclick = () => {
    eye = false;
    zoom = false;
    draw();
  };
  $("readZoom").onclick = () => {
    eye = false;
    zoom = true;
    draw();
  };
  $("readEye").onclick = () => {
    eye = true;
    draw();
  };
  clock.oninput = () => {
    stop();
    draw();
  };
  for (const [id, step] of [
    ["readPrev", -1],
    ["readNext", 1],
  ])
    $(id).onclick = () => {
      stop();
      clock.value = +clock.value + (step * hz) / 20;
      draw();
    };
  toggle.onclick = () => {
    if (animation) return stop();
    if (+clock.value === +clock.max) clock.value = 0;
    const from = +clock.value;
    toggle.textContent = "Pause";
    animation = timer((ms) => {
      clock.value = Math.min(+clock.max, from + Math.round((ms * hz) / 4000));
      draw();
      if (+clock.value === +clock.max) stop();
    });
  };
  $("readRun").onclick = run;
  $("seeTag").onclick = () => {
    stop();
    eye = false;
    zoom = true;
    clock.value = clock.max;
    choose(10);
  };
  settings();
  for (const input of controls)
    input.onchange = () => {
      stop();
      settings();
      scores.textContent =
        runKey === key() ? "Showing this run" : "Run play to apply changes";
    };
  $("readSave").onclick = () => {
    const data = result.decisions.map(
      ({ id, captured, delivered, visual, action }) => ({
        run: runKey,
        player: label(players.find((p) => p.id === id)),
        captured,
        delivered,
        x: visual.disc?.x,
        y: visual.disc?.y,
        spanMrad: visual.disc?.span,
        look: action.look,
        move: action.move,
        reach: !!action.reach,
      }),
    );
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([csvFormat(data) + "\n"], { type: "text/csv" }),
    );
    link.download = "pass-" + runKey + ".csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  setBusy(false);
  matchMedia("(max-width:560px)").addEventListener("change", () => {
    if (!$("readPanel").hidden) draw();
  });
  return {
    stop() {
      stop();
      if (working) {
        serial++;
        setBusy(false);
        scores.textContent = "Run interrupted";
      }
    },
    show() {
      if (!result) run();
      else draw();
    },
  };
}
