import {
  axisBottom,
  axisLeft,
  bisectRight,
  csvFormat,
  extent,
  group,
  line,
  max,
  least,
  pointer,
  scaleLinear,
  select,
  timer,
} from "d3";

const $ = (id) => document.getElementById(id);
const fmt = (x) => x.toFixed(2);
const metres = (x) => fmt(x) + " m";
const gold = "#ffd68d",
  green = "#8cead0",
  lilac = "#eab6fc";
export function cutPanel() {
  const cases = CUT_CASES,
    seek = $("cutTime"),
    choose = $("cutMotor"),
    view = $("cutView"),
    offset = $("cutOffset"),
    play = $("cutPlay");
  let sport, trial, animation, targets, frameAt, selected;
  function sightings() {
    if (sport.runner !== "U9" || !view.value) return [];
    return CUT_OVERLAP.filter(
      (p) => p.registration === view.value && p.shift === +offset.value,
    );
  }
  function cameraSample(caps, frame) {
    const available = caps.filter((p) => Math.round(p.s * 10) === frame);
    return (
      available.find((p) => p.right === selected) ??
      least(available, (p) => Math.abs(p.s - frame / 10))
    );
  }
  function stop() {
    animation?.stop();
    animation = null;
    play.textContent = "Play";
  }
  function slide(i, right) {
    selected = right;
    seek.value = String(i);
    draw();
  }
  function draw() {
    const i = +seek.value,
      a = sport.track[i],
      b = trial.path[i];
    const change = bisectRight(targets, a.frame) - 1;
    const aim = sport.aims[change];
    $("cutClock").textContent =
      "Frame " + a.frame + " · " + (a.frame / 10).toFixed(1) + " s";
    $("cutCue").textContent =
      "Aim " +
      (change + 1) +
      " of " +
      targets.length +
      " · (" +
      aim.x +
      ", " +
      aim.y +
      ") m";
    $("cutPrev").disabled = i === 0;
    $("cutNext").disabled = i === 55;
    $("cutGap").textContent = metres(b.error);
    frameAt?.(i, aim);
  }
  function chart() {
    if ($("cutPanel").hidden || !trial) return;
    const pitch = $("cutPitch"),
      width = pitch.clientWidth,
      height = pitch.clientHeight;
    if (!width || !height) return;
    const scene = select(pitch).attr("viewBox", [0, 0, width, height]);
    scene.selectAll("*").remove();
    const { track, aims } = sport;
    const marks = sightings();
    const caps = marks.filter((p) => p.subject === "cap");
    const plate = marks.find((p) => p.subject === "disc" && p.right === 390);
    $("cutDisc").textContent = plate
      ? "O6’s pass at right frame 390 · " +
        metres(plate.h) +
        " high, y = " +
        metres(plate.y) +
        ". Change the offset to compare depth."
      : "";
    const all = [...track, ...trial.path, ...aims, ...caps];
    const [x1, x2] = extent(all, (p) => p.x),
      [y1, y2] = extent(all, (p) => p.y);
    const size = Math.min(
      (width - 72) / (x2 - x1 + 1),
      (height - 56) / (y2 - y1 + 1),
    );
    const cx = width / 2 + 12,
      cy = height / 2 - 7;
    const x = scaleLinear(
      [x1, x2],
      [cx - (size * (x2 - x1)) / 2, cx + (size * (x2 - x1)) / 2],
    );
    const y = scaleLinear(
      [y1, y2],
      [cy - (size * (y2 - y1)) / 2, cy + (size * (y2 - y1)) / 2],
    );
    const xaxis = x
      .copy()
      .domain([x.invert(34), x.invert(width - 14)])
      .range([34, width - 14]);
    const yaxis = y
      .copy()
      .domain([y.invert(12), y.invert(height - 28)])
      .range([12, height - 28]);
    scene
      .append("g")
      .attr("transform", "translate(0," + (height - 28) + ")")
      .call(
        axisBottom(xaxis)
          .ticks(width / 82)
          .tickSize(40 - height)
          .tickPadding(6),
      );
    scene
      .append("g")
      .attr("transform", "translate(34,0)")
      .call(
        axisLeft(yaxis)
          .ticks(height / 65)
          .tickSize(48 - width)
          .tickPadding(6),
      );
    scene
      .selectAll(".tick line,.domain")
      .attr("stroke", "#40726d")
      .attr("stroke-opacity", 0.6);
    const route = line()
      .x((p) => x(p.x))
      .y((p) => y(p.y));
    const evidence = scene.append("g").attr("fill", "#a3d2ff");
    const cameraGap = evidence
      .append("path")
      .attr("stroke", "#a3d2ff")
      .attr("stroke-width", 2)
      .attr("stroke-dasharray", "4 3");
    const spots = evidence
      .selectAll("circle")
      .data(caps)
      .join("circle")
      .attr("class", "cutSight")
      .attr("cx", (p) => x(p.x))
      .attr("cy", (p) => y(p.y))
      .attr("r", 3)
      .attr("opacity", 0.55)
      .style("cursor", "pointer")
      .on("click", (_, p) => {
        stop();
        slide(Math.round(p.s * 10) - track[0].frame, p.right);
      });
    spots
      .append("title")
      .text((p) => "U9 cap at " + p.s.toFixed(3) + " s · right " + p.right);
    const paths = [
      [track, gold],
      [trial.path, green],
    ].map(([path, c]) => {
      scene
        .append("path")
        .attr("d", route(path))
        .attr("fill", "none")
        .attr("stroke", c)
        .attr("stroke-dasharray", "4 4")
        .attr("opacity", 0.55)
        .attr("stroke-width", 2);
      return scene
        .append("path")
        .attr("fill", "none")
        .attr("stroke", c)
        .attr("stroke-width", 2.5);
    });
    scene
      .append("circle")
      .attr("cx", x(track[0].x))
      .attr("cy", y(track[0].y))
      .attr("r", 4)
      .attr("stroke", "white")
      .attr("fill", "none");
    const goal = scene
      .append("path")
      .attr("fill", "none")
      .attr("stroke", lilac)
      .attr("stroke-dasharray", "4 5");
    const marker = scene
      .append("path")
      .attr("d", "M0,-9L9,0L0,9L-9,0Z")
      .attr("stroke", lilac)
      .attr("stroke-width", 2)
      .attr("fill", "#402d51");
    const gap = scene
      .append("path")
      .attr("stroke", "#fff")
      .attr("stroke-dasharray", "3 4")
      .attr("opacity", 0.8);
    const discs = [gold, green].map((c, j) =>
      scene
        .append("circle")
        .attr("fill", c)
        .attr("stroke", "#0a2529")
        .attr("stroke-width", 2)
        .attr("r", j ? 6.5 : 8),
    );
    const miss = select("#cutMiss").attr("viewBox", [0, 0, width, 120]);
    miss.selectAll("*").remove();
    const t = scaleLinear([0, 55], [34, width - 14]);
    const d = scaleLinear(
      [0, max(trial.path, (p) => p.error)],
      [89, 14],
    ).nice();
    miss
      .append("g")
      .attr("transform", "translate(0,89)")
      .call(
        axisBottom(t)
          .tickValues(width < 430 ? [0, 20, 40, 55] : [0, 10, 20, 30, 40, 55])
          .tickFormat((i) => i / 10 + "s"),
      );
    miss
      .append("g")
      .attr("transform", "translate(34,0)")
      .call(axisLeft(d).ticks(3));
    miss.selectAll(".domain,.tick line").attr("stroke", "#79919b");
    for (const start of targets.slice(1)) {
      const at = t(start - targets[0]);
      miss
        .append("path")
        .attr("d", "M" + at + ",8V89")
        .attr("stroke", lilac)
        .attr("stroke-dasharray", "3 4");
    }
    miss
      .append("path")
      .attr(
        "d",
        line()
          .x((_, i) => t(i))
          .y((p) => d(p.error))(trial.path),
      )
      .attr("fill", "none")
      .attr("stroke", green)
      .attr("stroke-width", 2);
    const bar = miss
      .append("line")
      .attr("y1", 8)
      .attr("y2", 89)
      .attr("stroke", "#fff");
    const dot = miss.append("circle").attr("fill", "#fff").attr("r", 4);
    miss.style("cursor", "crosshair").on("click", (e) => {
      stop();
      slide(Math.round(t.clamp(true).invert(pointer(e)[0])));
    });
    frameAt = (i, aim) => {
      const a = track[i],
        b = trial.path[i];
      const cap = cameraSample(caps, a.frame);
      cameraGap.attr(
        "d",
        cap ? route([cap, { x: cap.trackX, y: cap.trackY }]) : null,
      );
      spots
        .attr("r", (p) => (p === cap ? 6 : 3))
        .attr("opacity", (p) => (p === cap ? 1 : 0.55));
      $("cutCap").textContent = cap
        ? "● Cap at " +
          cap.s.toFixed(3) +
          " s · left " +
          cap.left +
          ", right " +
          cap.right +
          ". " +
          metres(cap.distance) +
          " from the track at that instant, " +
          metres(cap.h) +
          " above ground."
        : caps.length
          ? "● Blue dots mark U9’s cap. No camera pair within this tracking interval."
          : "Choose First pair to see U9’s cap in both cameras. Each dot is a separate exposure.";
      goal.attr("d", route([b, aim]));
      marker.attr("transform", "translate(" + x(aim.x) + "," + y(aim.y) + ")");
      gap.attr("d", route([a, b]));
      for (const [j, path] of [track, trial.path].entries()) {
        paths[j].attr("d", route(path.slice(0, i + 1)));
        discs[j].attr("cx", x(path[i].x)).attr("cy", y(path[i].y));
      }
      bar.attr("x1", t(i)).attr("x2", t(i));
      dot.attr("cx", t(i)).attr("cy", d(b.error));
    };
    draw();
  }
  function change() {
    stop();
    trial = sport.trials[+choose.value];
    const { track, runner, history, locked } = sport;
    $("cutName").textContent = trial.group + " · " + trial.title;
    $("cutNote").textContent = trial.note;
    $("cutP95").textContent = metres(trial.p95);
    $("cutMedian").textContent = metres(trial.median);
    $("cutPeak").textContent =
      metres(trial.path[trial.worst].error) + " at " + track[trial.worst].frame;
    $("cutSignal").textContent =
      runner === "U9"
        ? "Turn " +
          trial.turn.toFixed(1) +
          "° vs 105.1° recorded. Peak x at frame " +
          trial.peak +
          " vs 131. Approach and exit " +
          fmt(trial.approach) +
          " and " +
          fmt(trial.exit) +
          " m/s vs 2.48 and 2.67."
        : "D5 has two changes of aim. The vertical lines mark the orders at 15.0 and 16.8 s.";
    $("cutEntry").textContent =
      "The runner starts " +
      fmt(Math.hypot(trial.vx - locked[0], trial.vy - locked[1])) +
      " m/s from the half-second vector. " +
      (runner === "U9"
        ? "Its cross-field component changes sign when estimated over the last three positions."
        : "The direction depends on the observation window.");
    const vectors = [
      ["Half second", ...locked],
      ["Three positions", ...history],
      ["Export", track[0].vx, track[0].vy],
      ["Runner", trial.vx, trial.vy],
    ];
    select("#cutVectors")
      .selectAll("tr")
      .data(vectors)
      .join("tr")
      .selectAll("td")
      .data(([name, x, y]) => [name, fmt(x), fmt(y), fmt(Math.hypot(x, y))])
      .join("td")
      .text((v) => v);
    select("#cutRows")
      .selectAll("tr.trial")
      .attr("aria-current", (r) => (r === trial ? "true" : null));
    chart();
  }
  function load() {
    sport = cases[+$("cutRecording").value];
    $("cutCameras").hidden = sport.runner !== "U9";
    selected = undefined;
    targets = sport.aims.map((d) => d.frame);
    seek.value = 0;
    $("cutHeading").textContent =
      "Ultimate   /   Q2 · Clip " + sport.clip + "   /   " + sport.runner;
    $("cutLimit").textContent =
      sport.runner === "U9"
        ? "No trial meets both U9 limits of 0.75 m median and 1.50 m at the 95th percentile. The true entry velocity remains uncertain."
        : "D5 is a second development example. Matching one path cannot validate a physical plant or a defensive decision.";
    choose.replaceChildren();
    const roster = select("#cutRows");
    roster.selectAll("*").remove();
    for (const [title, runs] of group(sport.trials, (r) => r.group)) {
      const options = document.createElement("optgroup");
      options.label = title;
      choose.append(options);
      roster
        .append("tr")
        .append("th")
        .attr("class", "cutGroup")
        .attr("colspan", 3)
        .text(title);
      for (const row of runs) {
        const id = String(sport.trials.indexOf(row));
        options.append(new Option(row.title, id));
        const tr = roster
          .append("tr")
          .attr("class", "trial")
          .datum(row)
          .on("click", () => {
            choose.value = id;
            change();
          });
        tr.append("td").append("button").text(row.title);
        tr.append("td").text(fmt(row.median));
        tr.append("td").text(fmt(row.p95));
      }
    }
    choose.value = "0";
    change();
  }
  choose.onchange = change;
  function showCameras(first) {
    stop();
    offset.disabled = !view.value;
    const points = sightings().filter((p) => p.subject === "cap");
    const sample = first ? points[0] : points.find((p) => p.right === selected);
    if (sample) {
      selected = sample.right;
      seek.value = String(Math.round(sample.s * 10) - sport.track[0].frame);
    } else selected = undefined;
    chart();
  }
  $("cutFirst").onclick = () => {
    if (!view.value) view.value = "field";
    showCameras(true);
  };
  view.onchange = () => showCameras(view.value && selected == null);
  offset.onchange = () => showCameras(false);
  $("cutRecording").onchange = load;
  seek.oninput = () => {
    stop();
    selected = undefined;
    draw();
  };
  $("cutPrev").onclick = () => {
    stop();
    slide(+seek.value - 1);
  };
  $("cutNext").onclick = () => {
    stop();
    slide(+seek.value + 1);
  };
  $("cutAim").onclick = () => {
    stop();
    slide(
      (targets.find((t) => t > targets[0] + +seek.value) ?? targets[1]) -
        targets[0],
    );
  };
  $("cutWorst").onclick = () => {
    stop();
    slide(trial.worst);
  };
  $("cutSave").onclick = () => {
    const rows = sport.track.map((a, i) => {
      const aim = sport.aims[bisectRight(targets, a.frame) - 1],
        b = trial.path[i];
      return {
        clip: sport.clip,
        runner: sport.runner,
        model: trial.group,
        trial: trial.title,
        frame: a.frame,
        elapsed_s: i / 10,
        track_x_m: a.x,
        track_y_m: a.y,
        runner_x_m: b.x,
        runner_y_m: b.y,
        miss_m: b.error,
        aim_x_m: aim.x,
        aim_y_m: aim.y,
        entry_vx_m_s: trial.vx,
        entry_vy_m_s: trial.vy,
        half_second_vx: sport.locked[0],
        half_second_vy: sport.locked[1],
        three_positions_vx: sport.history[0],
        three_positions_vy: sport.history[1],
        export_vx: a.vx,
        export_vy: a.vy,
      };
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([csvFormat(rows) + "\n"], { type: "text/csv" }),
    );
    a.download = "cut-" + sport.runner + "-" + choose.value + ".csv";
    a.click();
    URL.revokeObjectURL(a.href);
  };
  play.onclick = () => {
    if (animation) return stop();
    if (+seek.value === 55) slide(0);
    let previous = 0,
      index = +seek.value;
    play.textContent = "Pause";
    animation = timer((ms) => {
      index += ((ms - previous) * Number($("cutSpeed").value)) / 100;
      previous = ms;
      if (index >= 55) {
        stop();
        slide(55);
      } else if (Math.floor(index) !== +seek.value) slide(Math.floor(index));
    });
  };
  new ResizeObserver(chart).observe($("cutPitch"));
  return { stop, show: () => (sport ? chart() : load()) };
}
