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
import { predictThrow, scoreThrow, models } from "./flight-lab.js";

const $ = (id) => document.getElementById(id);
const cm = (n) => (n * 100).toFixed(1) + " cm";
const angle = (n) => n.toFixed(1) + "°";
const predicted = "#8cead0",
  measured = "#ffd68d";

export function flightPanel() {
  const play = $("flightPlay"),
    start = $("flightStart"),
    fit = $("flightFit"),
    seek = $("flightSeek");
  const svg = select("#flightPlot");
  let model = "disc120",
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
    seek.value = i;
    if (!animation) stop();
    const t = i / 100;
    $("flightTime").textContent = "+" + t.toFixed(2) + " s";
    seek.setAttribute(
      "aria-valuetext",
      "Frame " + s.frame + ", " + t.toFixed(2) + " seconds after start",
    );
    $("flightHeight").textContent = s.pos.y.toFixed(3) + " m";
    $("flightObserved").textContent = s.obs
      ? s.obs.pos.y.toFixed(3) + " m"
      : "—";
    $("flightMiss").textContent = s.obs ? cm(s.miss) : "—";
    $("flightAngle").textContent = s.obs ? angle(s.tilt) : "—";
    const note = s.obs
      ? "Prediction is " +
        cm(Math.abs(s.vertical)) +
        (s.vertical >= 0 ? " above" : " below") +
        " the measured height."
      : i === 0
        ? "All models start from the same measured position and orientation."
        : s.frame < 171
          ? "Scoring starts at frame 171."
          : "Tracking gap. Only the model position is available.";
    $("flightNote").textContent = "Frame " + s.frame + " · " + note;
    mark(s);
  }
  function draw() {
    if (!comparison || $("flightPanel").hidden) return;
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
    const x = scaleLinear().domain([run.start, 202]).range([left, right]);
    const y = scaleLinear()
      .domain(
        extent(
          Object.values(comparison).flatMap((d) =>
            d.rows.flatMap((s) => (s.obs ? [s.pos.y, s.obs.pos.y] : [s.pos.y])),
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
    caption(13, 21, "Height (m)");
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
    const axis = svg
      .append("g")
      .attr("transform", `translate(0,${base})`)
      .call(
        axisBottom(x.copy().domain([0, (202 - run.start) / 100]))
          .ticks(compact ? 4 : 8)
          .tickFormat(format(".2f")),
      );
    axis.attr("color", "#94aebb").attr("font-size", 11);
    svg
      .append("rect")
      .attr("x", x(190.5))
      .attr("width", x(198.5) - x(190.5))
      .attr("y", top)
      .attr("height", base - top)
      .attr("fill", "#d4e9fd")
      .attr("opacity", 0.07);
    caption(x(194.5), top - 12, compact ? "Gap" : "Tracking gap", "middle");
    svg
      .append("path")
      .attr(
        "d",
        line()
          .x((s) => x(s.frame))
          .y((s) => y(s.pos.y))(rows),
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
      .attr("cy", (s) => y(s.obs.pos.y))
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
      dot.attr("cy", y(s.pos.y));
      ref
        .attr("display", s.obs ? null : "none")
        .attr("cy", s.obs ? y(s.obs.pos.y) : 0);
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
    $("flightVerdict").textContent =
      "At the final measurement, " +
      models[model] +
      " misses by " +
      cm(last.miss) +
      ", including " +
      cm(Math.abs(last.vertical)) +
      (last.vertical > 0 ? " high." : " low.");
    draw();
  }
  function load() {
    run = take.runs.find(
      (s) => s.start === +start.value && s.degree === +fit.value,
    );
    const { velocity, omega } = run.opening;
    $("flightSetup").textContent =
      "Speed " +
      new Vector3().fromArray(velocity).length().toFixed(2) +
      " m/s · Spin " +
      omega[2].toFixed(2) +
      " rad/s";
    comparison = Object.fromEntries(
      Object.keys(models).map((name) => [
        name,
        scoreThrow(predictThrow(run, name), take),
      ]),
    );
    seek.max = 202 - run.start;
    seek.value = seek.max;
    const table = select("#flightRows");
    table.selectAll("*").remove();
    for (const name of Object.keys(models)) {
      const { rms, normalRMS, worst } = comparison[name];
      const row = table.append("tr").datum(name);
      row
        .append("td")
        .append("button")
        .text(models[name])
        .on("click", () => selectModel(name));
      for (const value of [cm(rms), angle(normalRMS), cm(worst)])
        row.append("td").text(value);
    }
    selectModel(model);
  }
  play.onclick = () => {
    if (animation) return stop();
    const from = +seek.value === +seek.max ? 0 : +seek.value;
    play.textContent = "Pause";
    // One tenth speed exposes every tracked sample.
    animation = timer((t) => {
      const next = Math.min(from + Math.floor(t / 100), +seek.max);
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
  start.onchange = fit.onchange = load;
  $("flightSave").onclick = () => {
    const rows = comparison[model].rows.map((s) => ({
      source: "HyvaHeitto.csv",
      start: run.start,
      degree: run.degree,
      model,
      frame: s.frame,
      elapsed_s: (s.frame - run.start) / 100,
      x_m: s.pos.x,
      height_m: s.pos.y,
      z_m: s.pos.z,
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
    link.download = `flight-${model}-${run.start}-fit${run.degree}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  new ResizeObserver(draw).observe($("flightPlot").parentElement);
  return { stop, show: () => (comparison ? draw() : load()) };
}
