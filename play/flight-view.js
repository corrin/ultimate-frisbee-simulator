import {
  axisBottom,
  axisLeft,
  bisector,
  csvFormat,
  extent,
  format,
  line,
  pointer,
  scaleLinear,
  select,
  timer,
} from "d3";
import { Vector3 } from "three";
import take from "../examples/observed-throw.json" with { type: "json" };
import matches from "../examples/game-flights.json" with { type: "json" };
import { predictThrow, scoreThrow, models } from "./flight-lab.js";
import { predictGame, scoreGame } from "./game-flight.js";

const $ = (id) => document.getElementById(id);
const cm = (n) => (!Number.isFinite(n) ? "—" : (n * 100).toFixed(1) + " cm");
const angle = (n) => (Number.isFinite(n) ? n.toFixed(1) + "°" : "—");
const predicted = "#8cead0",
  measured = "#ffd68d";

export function flightPanel() {
  const play = $("flightPlay"),
    recording = $("flightRecording"),
    axis = $("flightAxis"),
    style = $("flightStyle"),
    speed = $("flightSpeed"),
    motion = $("flightMotion"),
    launch = $("flightLaunch"),
    start = $("flightStart"),
    fit = $("flightFit"),
    seek = $("flightSeek");
  const svg = select("#flightPlot");
  const explanation = $("flightExplanation").textContent;
  for (const m of matches)
    recording.add(
      new Option(
        "Clip " +
          m.clip +
          " · Pass " +
          m.pass +
          " · O" +
          m.thrower +
          " → O" +
          m.receiver,
        m.clip + "-" + m.pass,
      ),
    );
  let model = "disc120",
    match,
    dt,
    head,
    tail,
    comparison,
    run,
    mark,
    animation;
  $("flightSource").href = take.source;
  $("throwLicense").textContent = take.license;
  function stop() {
    animation?.stop();
    animation = undefined;
    play.textContent = +seek.value === +seek.max ? "Replay" : "Play";
  }
  function sample(i) {
    const s = comparison[model].rows[i];
    const k = axis.value;
    const delta = s.pos && s.obs ? s.pos[k] - s.obs.pos[k] : undefined;
    seek.value = i;
    if (!animation) stop();
    const t = i * dt;
    $("flightTime").textContent = "+" + t.toFixed(2) + " s";
    seek.setAttribute(
      "aria-valuetext",
      "Frame " + s.frame + ", " + t.toFixed(2) + " seconds after start",
    );
    $("flightHeight").textContent = s.pos ? s.pos[k].toFixed(3) + " m" : "—";
    $("flightObserved").textContent = s.obs
      ? s.obs.pos[k].toFixed(3) + " m"
      : "—";
    $("flightMiss").textContent = s.obs ? cm(s.miss) : "—";
    $("flightAngle").textContent = match
      ? cm(Math.abs(delta ?? NaN))
      : s.obs
        ? angle(s.tilt)
        : "—";
    const note = s.pending
      ? "Prediction begins at frame " +
        run.cutAt +
        ", the last pair in the fit."
      : !s.pos
        ? "The prediction landed. No further airborne score."
        : match && s.fit
          ? s.obs
            ? "Used for the launch estimate. Excluded from the score."
            : "No clear pair in the launch window."
          : match && !s.obs
            ? "Disc or shadow obscured. This frame has no 3D estimate."
            : s.obs
              ? k !== "y"
                ? "Prediction minus camera estimate along this axis is " +
                  cm(delta) +
                  "."
                : "Prediction is " +
                  cm(Math.abs(s.vertical)) +
                  (s.vertical >= 0 ? " above" : " below") +
                  (match ? " the camera estimate." : " the measured height.")
              : i === 0
                ? "All models start from the same measured position and estimated velocity."
                : s.frame < 171
                  ? "Scoring starts at frame 171."
                  : "Tracking gap. Only the model position is available.";
    $("flightNote").textContent = "Frame " + s.frame + " · " + note;
    mark(s);
  }
  function draw() {
    if (!comparison || $("flightPanel").hidden) return;
    const k = axis.value;
    const quantity = { x: "field x", y: "height", z: "field y" }[k];
    const label = { x: "Field x", y: "Height", z: "Field y" }[k];
    $("flightPrediction").textContent = "Predicted " + quantity;
    $("flightHeightLabel").textContent =
      (match ? "Camera " : "Measured ") + quantity;
    $("flightAngleLabel").textContent = match
      ? label + " error"
      : "Disc tilt error";
    svg.attr("aria-label", "Prediction and recording over time, " + quantity);
    const { rows } = comparison[model];
    const width = Math.max(
        300,
        Math.round(svg.node().getBoundingClientRect().width),
      ),
      compact = width < 510;
    const height = compact ? 284 : 342,
      left = 46,
      right = width - 22,
      top = 46,
      base = height - 42;
    const x = scaleLinear().domain([head, tail]).range([left, right]);
    const y = scaleLinear()
      .domain(
        extent(
          Object.values(comparison).flatMap((d) =>
            d.rows.flatMap((s) => [s.pos?.[k], s.obs?.pos[k]]),
          ),
        ),
      )
      .nice(5)
      .range([base, top]);
    svg.selectAll("*").remove();
    svg.attr("viewBox", [0, 0, width, height].join(" "));
    const caption = (u, v, text, anchor = "start") =>
      svg
        .append("text")
        .attr("x", u)
        .attr("y", v)
        .attr("text-anchor", anchor)
        .attr("fill", "#c3d4dd")
        .attr("font-size", 12)
        .text(text);
    caption(13, 21, label + " (m)");
    caption(right, height - 9, "Elapsed time (s)", "end");
    const grid = svg
      .append("g")
      .attr("transform", `translate(${left},0)`)
      .call(
        axisLeft(y)
          .ticks(5)
          .tickFormat(format(".2f"))
          .tickSize(left - right)
          .tickPadding(8),
      );
    grid.select(".domain").remove();
    grid.selectAll("line").attr("stroke", "#324755");
    grid.selectAll("text").attr("font-size", 11).attr("fill", "#b1c5d0");
    const timeAxis = svg
      .append("g")
      .attr("transform", `translate(0,${base})`)
      .call(
        axisBottom(x.copy().domain([0, (tail - head) * dt]))
          .ticks(compact ? 4 : 8)
          .tickFormat(format(".2f")),
      );
    timeAxis.attr("color", "#94aebb").attr("font-size", 11);
    const a = match ? head : 190.5,
      b = match ? match.cut + 0.5 : 198.5;
    svg
      .append("rect")
      .attr("x", x(a))
      .attr("width", x(b) - x(a))
      .attr("y", top)
      .attr("height", base - top)
      .attr("fill", "#d4e9fd")
      .attr("opacity", 0.07);
    caption(
      x((a + b) / 2),
      top - 12,
      match
        ? compact
          ? "Fit"
          : "Launch fit"
        : compact
          ? "Gap"
          : "Tracking gap",
      "middle",
    );
    if (match)
      caption(
        (x(b) + right) / 2,
        top - 12,
        compact ? "Score" : "Prediction",
        "middle",
      );
    svg
      .append("path")
      .attr(
        "d",
        line()
          .defined((s) => !!s.pos)
          .x((s) => x(s.frame))
          .y((s) => y(s.pos[k]))(rows),
      )
      .attr("fill", "none")
      .attr("stroke", predicted)
      .attr("stroke-width", 3);
    svg
      .selectAll(".measured")
      .data(rows.filter((s) => s.obs))
      .join("circle")
      .attr("class", "measured")
      .attr("cx", (s) => x(s.frame))
      .attr("cy", (s) => y(s.obs.pos[k]))
      .attr("r", compact ? 2.5 : 3.4)
      .attr("fill", measured);
    const cursor = svg.append("g");
    cursor
      .append("line")
      .attr("y1", top)
      .attr("y2", base)
      .attr("stroke", "#e5ecf5")
      .attr("stroke-dasharray", "3 4")
      .attr("opacity", 0.7);
    const point = (colour) =>
      cursor
        .append("circle")
        .attr("r", 6)
        .attr("fill", colour)
        .attr("stroke", "#10232e")
        .attr("stroke-width", 2);
    const dot = point(predicted),
      ref = point(measured);
    mark = (s) => {
      cursor.attr("transform", `translate(${x(s.frame)},0)`);
      dot
        .attr("display", s.pos ? null : "none")
        .attr("cy", s.pos ? y(s.pos[k]) : 0);
      ref
        .attr("display", s.obs ? null : "none")
        .attr("cy", s.obs ? y(s.obs.pos[k]) : 0);
    };
    svg.on("click", (event) => {
      stop();
      const [u] = pointer(event, svg.node());
      sample(bisector((s) => s.frame).center(rows, x.invert(u)));
    });
    sample(+seek.value);
  }
  function selectModel(name) {
    stop();
    model = name;
    $("flightModel").textContent = models[name];
    select("#flightRows")
      .selectAll("tr")
      .classed("active", (d) => d === name)
      .select("button")
      .attr("aria-pressed", (d) => d === name);
    const last = comparison[model].rows.at(-1);
    $("flightVerdict").textContent = !last.pos
      ? models[model] +
        " lands before the last scoring frame. The full-window score is unavailable."
      : (match ? "At the last camera pair, " : "At the final measurement, ") +
        models[model] +
        " misses by " +
        cm(last.miss) +
        ", including " +
        cm(Math.abs(last.vertical)) +
        (last.vertical > 0 ? " high." : " low.");
    draw();
  }
  function load() {
    const later = match && motion.value !== "first";
    const source = match?.free && speed.value === "free" ? match.free : match;
    launch.parentElement.hidden = !match || later;
    run = match
      ? later
        ? source.slices.find(
            (s) => s.type === style.value && s.motion === motion.value,
          )
        : source.runs.find(
            (s) => s.type === style.value && s.fit === launch.value,
          )
      : take.runs.find(
          (s) => s.start === +start.value && s.degree === +fit.value,
        );
    dt = match?.dt ?? 0.01;
    head = match?.start ?? run.start;
    tail = match?.end ?? 202;
    const { velocity, omega } = run.opening;
    $("flightSetup").textContent =
      (later
        ? "Game pose at frame " + run.cutAt + " · Speed "
        : match
          ? "Estimated speed "
          : "Speed ") +
      new Vector3().fromArray(velocity).length().toFixed(2) +
      " m/s · Spin " +
      omega[2].toFixed(2) +
      " rad/s" +
      (match && !run.converged
        ? " · Fit did not converge"
        : match && run.bound
          ? " · Fit reached a limit"
          : "");
    comparison = Object.fromEntries(
      Object.keys(models).map((name) => [
        name,
        match
          ? scoreGame(predictGame(run, name, head, tail, dt), match)
          : scoreThrow(predictThrow(run, name), take),
      ]),
    );
    seek.max = tail - head;
    seek.value = seek.max;
    $("flightWindow").textContent = match
      ? "Score · " + comparison.disc120.scored + " later pairs"
      : "Scored window · 24 measured samples";
    const table = select("#flightRows");
    table.selectAll("*").remove();
    for (const name of Object.keys(models)) {
      const { rms, normalRMS, heightRMS, worst } = comparison[name];
      const row = table.append("tr").datum(name);
      row
        .append("td")
        .append("button")
        .text(models[name])
        .on("click", () => selectModel(name));
      for (const value of [
        cm(rms),
        match ? cm(heightRMS) : angle(normalRMS),
        cm(worst),
      ])
        row.append("td").text(value);
    }
    selectModel(model);
  }
  play.onclick = () => {
    if (animation) return stop();
    const from = +seek.value === +seek.max ? 0 : +seek.value;
    play.textContent = "Pause";
    const ms = 1000 * dt * (match ? 3 : 10);
    animation = timer((t) => {
      const next = Math.min(from + Math.floor(t / ms), +seek.max);
      sample(next);
      if (next === +seek.max) stop();
    });
  };
  seek.oninput = () => {
    stop();
    sample(+seek.value);
  };
  $("flightEnd").onclick = () => {
    stop();
    sample(+seek.max);
  };
  start.onchange =
    fit.onchange =
    style.onchange =
    speed.onchange =
    launch.onchange =
    motion.onchange =
      load;
  axis.onchange = draw;
  recording.onchange = () => {
    match = matches.find((d) => d.clip + "-" + d.pass === recording.value);
    speed.parentElement.hidden = !match?.free;
    start.parentElement.hidden =
      fit.parentElement.hidden =
      $("indoorNotes").hidden =
        !!match;
    motion.parentElement.hidden =
      axis.parentElement.hidden =
      style.parentElement.hidden =
      $("passNotes").hidden =
        !match;
    $("flightHeading").textContent = match
      ? "Throw lab  /  UFA · right camera"
      : "Throw lab  /  100 Hz motion capture";
    $("flightReference").textContent = match ? "Disc + shadow" : "Measured";
    if (!match) axis.value = "y";
    $("flightColumn").textContent = match ? "Height RMS" : "Tilt RMS";
    $("flightExplanation").textContent = match
      ? "Only the later dots count. RMS averages squared errors and takes their square root. A dash means the flight ended early. Camera height is inferred. Disc tilt and spin were not measured."
      : explanation;
    if (match) {
      const current = style.value;
      const estimate = motion.value;
      motion.replaceChildren(new Option("First pair · model fit", "first"));
      for (const method of new Set(match.slices.map((s) => s.motion))) {
        const source =
          method === "continuedFit"
            ? "game motion"
            : "last " + method.slice(6) + " pairs";
        motion.add(
          new Option(
            "Frame " + match.cut + " · " + source,
            method,
            false,
            method === estimate,
          ),
        );
      }
      style.replaceChildren();
      for (const t of new Set(match.runs.map((s) => s.type)))
        style.add(
          new Option(t[0].toUpperCase() + t.slice(1), t, false, t === current),
        );
      $("passVideo").href = match.camera;
    }
    load();
  };
  $("flightSave").onclick = () => {
    const rows = comparison[model].rows.map((s) => ({
      source: match ? "UFA quarter 2 clip " + match.clip : "HyvaHeitto.csv",
      pass: match?.pass,
      fit_model: run.fit,
      first_speed: match ? (match.free ? speed.value : "preset") : undefined,
      motion: match ? motion.value : undefined,
      prediction_from: run.cutAt ?? head,
      throw: run.type,
      launch_fit_converged: run.converged,
      launch_at_bound: run.bound,
      start: head,
      degree: run.degree,
      model,
      frame: s.frame,
      elapsed_s: (s.frame - head) * dt,
      phase: !s.obs ? "gap" : s.fit ? "fit" : "score",
      airborne: s.pending ? undefined : !!s.pos,
      x_m: s.pos?.x,
      height_m: s.pos?.y,
      z_m: s.pos?.z,
      observed_x_m: s.obs?.pos.x,
      observed_height_m: s.obs?.pos.y,
      observed_z_m: s.obs?.pos.z,
      error_m: s.miss,
      height_error_m: s.vertical,
      angle_error_deg: s.tilt,
    }));
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([csvFormat(rows) + "\n"], { type: "text/csv" }),
    );
    link.download = match
      ? `flight-${recording.value}-${run.type}-${run.fit}-${rows[0].first_speed}-${motion.value}-${model}.csv`
      : `flight-${model}-${run.start}-fit${run.degree}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  new ResizeObserver(draw).observe($("flightPlot").parentElement);
  return { stop, show: () => (comparison ? draw() : load()) };
}
