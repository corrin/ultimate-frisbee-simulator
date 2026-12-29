import {
  axisBottom,
  axisLeft,
  bisectRight,
  bisector,
  csvFormat,
  extent,
  format,
  least,
  line,
  pointer,
  scaleLinear,
  select,
  timer,
} from "d3";
import { Vector3 } from "three";
import take from "../examples/observed-throw.json" with { type: "json" };
import games from "../examples/game-flights.json" with { type: "json" };
import drone from "../examples/drone-flights.json" with { type: "json" };
import projections from "../examples/drone-projections.json" with { type: "json" };
import { predictThrow, scoreThrow, models } from "./flight-lab.js";
import { predictGame, scoreGame } from "./game-flight.js";

const $ = (id) => document.getElementById(id);
const cm = (n) => (!Number.isFinite(n) ? "—" : (n * 100).toFixed(1) + " cm");
const angle = (n) => (Number.isFinite(n) ? n.toFixed(1) + "°" : "—");
const px = (n) => (Number.isFinite(n) ? n.toFixed(2) + " px" : "—");
const overheadPasses = projections
  .filter((p) => p.mask === "first")
  .map((p) => drone.find((d) => d.pass === p.pass) ?? p);
const matches = [...games, ...overheadPasses];
const imageAxis = (k) => k === "u" || k === "v";
const sampleValue = (s, k) =>
  imageAxis(k) ? s?.pixel?.[k === "u" ? "x" : "y"] : s?.pos?.[k];
const predicted = "#8cead0",
  measured = "#ffd68d";

export function flightPanel() {
  const play = $("flightPlay"),
    recording = $("flightRecording"),
    centre = $("flightCentre"),
    check = $("flightCheck"),
    shadows = $("flightShadows"),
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
        m.plate
          ? "Drone · 3 on 3 · Pass " + m.pass
          : "Clip " +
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
    const value = sampleValue(s, k),
      ref = sampleValue(s.obs, k);
    const delta = s.pos && s.obs ? value - ref : undefined;
    const unit = imageAxis(k) ? px : cm;
    seek.value = i;
    if (!animation) stop();
    const t = match?.clock?.[i] ?? i * dt;
    $("flightTime").textContent = "+" + t.toFixed(2) + " s";
    seek.setAttribute(
      "aria-valuetext",
      "Frame " + s.frame + ", " + t.toFixed(2) + " seconds after start",
    );
    $("flightHeight").textContent = s.pos
      ? imageAxis(k)
        ? px(value)
        : value.toFixed(3) + " m"
      : "—";
    $("flightObserved").textContent = s.obs
      ? imageAxis(k)
        ? px(ref)
        : ref.toFixed(3) + " m"
      : "—";
    $("flightMiss").textContent = match?.mask ? px(s.pixelMiss) : cm(s.miss);
    $("flightAngle").textContent = match
      ? unit(Math.abs(delta ?? NaN))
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
            : "No clear measurement in the launch window."
          : match && !s.obs
            ? match.mask
              ? "Disc obscured. No measurement."
              : "Disc or shadow obscured. This frame has no 3D estimate."
            : s.obs
              ? k !== "y"
                ? "Prediction minus camera estimate along this axis is " +
                  unit(delta) +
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
    const isolated = !match && s.frame === 197;
    $("flightNote").textContent =
      "Frame " +
      s.frame +
      " · " +
      (isolated
        ? s.obs
          ? "Isolated measurement. " + note
          : "Isolated measurement excluded. Choose 25 samples to compare it."
        : note);
    $("pixelNote").hidden = !match?.plate;
    if (match?.plate)
      $("pixelNote").textContent =
        "Disc centre in original frame · " +
        px(s.pixelMiss) +
        " error" +
        (s.frame === 436 ? " · Uneven steps on camera frames 435–437." : "") +
        (s.frame === match.shadow ? " · Shadow used for launch." : "") +
        (match.partial?.includes(s.frame)
          ? " · White line hides part of the disc. Excluded from Clear RMS."
          : "");
    mark(s);
  }
  function draw() {
    if (!comparison || $("flightPanel").hidden) return;
    const k = axis.value;
    const quantity = {
      x: "field x",
      y: "height",
      z: "field y",
      u: "image x",
      v: "image y",
    }[k];
    const label = {
      x: "Field x",
      y: "Height",
      z: "Field y",
      u: "Image x",
      v: "Image y",
    }[k];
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
    const timeScale = scaleLinear()
      .domain([0, match?.clock?.at(-1) ?? (tail - head) * dt])
      .range([left, right]);
    const x = match?.clock
      ? scaleLinear()
          .domain(match.clock.map((_, i) => head + i))
          .range(match.clock.map(timeScale))
      : scaleLinear().domain([head, tail]).range([left, right]);
    const y = scaleLinear()
      .domain(
        extent(
          Object.values(comparison).flatMap((d) =>
            d.rows.flatMap((s) => [sampleValue(s, k), sampleValue(s.obs, k)]),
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
    caption(13, 21, label + (imageAxis(k) ? " (px)" : " (m)"));
    caption(right, height - 9, "Elapsed time (s)", "end");
    const grid = svg
      .append("g")
      .attr("transform", `translate(${left},0)`)
      .call(
        axisLeft(y)
          .ticks(5)
          .tickFormat(format(imageAxis(k) ? ".0f" : ".2f"))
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
        axisBottom(timeScale)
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
          .y((s) => y(sampleValue(s, k)))(rows),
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
      .attr("cy", (s) => y(sampleValue(s.obs, k)))
      .attr("r", compact ? 2.5 : 3.4)
      .attr("stroke", measured)
      .attr("fill", (s) =>
        match?.partial?.includes(s.frame) ? "none" : measured,
      );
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
        .attr("cy", s.pos ? y(sampleValue(s, k)) : 0);
      ref
        .attr("display", s.obs ? null : "none")
        .attr("cy", s.obs ? y(sampleValue(s.obs, k)) : 0);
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
    $("plateRms").hidden = !match?.plate;
    if (match?.plate)
      $("plateRms").textContent =
        "Disc centre in the drone video · " +
        px(comparison[model].pixelRms) +
        " RMS. Last image · " +
        px(last.pixelMiss) +
        ".";
    $("flightVerdict").textContent = !last.pos
      ? models[model] +
        " lands before the last scoring frame. The full-window score is unavailable."
      : match?.mask
        ? match.partial.length
          ? "Three clear images. Open dots mark partial discs on the white line. Too few clear images to rank models."
          : "The camera measures the disc in pixels. Its height remains uncertain."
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
    const capture = centre.value === "reported" ? take : take[centre.value];
    const shift = take.offsetMetres * 1000;
    $("centreNote").textContent =
      centre.value === "reported"
        ? "The camera follows the marker average. Try Marker ring to test a " +
          shift.toFixed(1) +
          " mm offset."
        : "Assumed centre · " +
          shift.toFixed(1) +
          " mm " +
          (centre.value === "ring" ? "toward" : "away from") +
          " the marker ring centre. The true centre is unknown.";
    const later = match && motion.value !== "first";
    const source = match?.free && speed.value === "free" ? match.free : match;
    launch.parentElement.hidden = !match || later;
    $("earlyDrone").hidden = !match?.plate || later;
    if (match?.plate) {
      for (const option of launch.options)
        option.disabled = !source.runs.some((r) => r.fit === option.value);
      if (!source.runs.some((r) => r.fit === launch.value))
        launch.value = source.runs[0].fit;
      const usable = later
        ? source.slices.filter((r) => r.motion === motion.value)
        : source.runs.filter((r) => r.fit === launch.value);
      for (const item of style.options)
        item.disabled = !usable.some((r) => r.type === item.value);
      if (!usable.some((r) => r.type === style.value))
        style.value = least(usable, (r) => r.fitPixels).type;
    }
    run = match
      ? later
        ? source.slices.find(
            (s) => s.type === style.value && s.motion === motion.value,
          )
        : source.runs.find(
            (s) => s.type === style.value && s.fit === launch.value,
          )
      : capture.runs.find(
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
      (match?.mask
        ? " · Fitted height " +
          run.opening.position[1].toFixed(2) +
          " m · Early RMS " +
          run.fitPixels.toFixed(2) +
          " px"
        : "") +
      (match && !run.converged
        ? " · Fit did not converge"
        : match && run.bound
          ? " · Fit reached a limit"
          : "");
    comparison = Object.fromEntries(
      Object.keys(models).map((name) => [
        name,
        match
          ? scoreGame(
              predictGame(run, name, head, tail, dt, match.clock),
              match,
            )
          : scoreThrow(
              predictThrow(run, name),
              capture,
              check.value === "extra",
            ),
      ]),
    );
    seek.max = tail - head;
    seek.value = !match && check.value === "extra" ? 197 - head : seek.max;
    $("flightWindow").textContent = match
      ? "Score · " +
        comparison.disc120.scored +
        (match.mask ? " later images" : " later pairs")
      : "Scored window · " +
        comparison.disc120.rows.filter((s) => s.obs).length +
        " measured samples";
    const table = select("#flightRows");
    table.selectAll("*").remove();
    for (const name of Object.keys(models)) {
      const {
        rms,
        normalRMS,
        heightRMS,
        worst,
        pixelRms,
        clearRms,
        worstPixel,
      } = comparison[name];
      const row = table.append("tr").datum(name);
      row
        .append("td")
        .append("button")
        .text(models[name])
        .on("click", () => selectModel(name));
      for (const value of match?.mask
        ? [px(pixelRms), px(clearRms), px(worstPixel)]
        : [cm(rms), match ? cm(heightRMS) : angle(normalRMS), cm(worst)])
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
      const next = match?.clock
        ? bisectRight(match.clock, match.clock[from] + t / 3000) - 1
        : Math.min(from + Math.floor(t / ms), +seek.max);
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
    check.onchange =
    centre.onchange =
    fit.onchange =
    style.onchange =
    speed.onchange =
    launch.onchange =
    motion.onchange =
      load;
  axis.onchange = draw;
  $("earlyDrone").onclick = () => {
    style.value = least(
      match.runs.filter((r) => r.fit === launch.value),
      (r) => r.fitPixels,
    ).type;
    load();
  };
  recording.onchange = shadows.onchange = (event) => {
    const selected = matches.find(
      (d) => d.clip + "-" + d.pass === recording.value,
    );
    const overhead = !!selected?.plate;
    shadows.parentElement.hidden = !overhead;
    if (event.target === recording) shadows.value = selected?.mask ?? "paired";
    shadows.options[0].disabled = !!selected?.mask;
    match =
      overhead && shadows.value !== "paired"
        ? projections.find(
            (d) => d.pass === selected.pass && d.mask === shadows.value,
          )
        : selected;
    if (overhead && !match) throw Error("Missing drone pass");
    const screen = !!match?.mask;
    if (!overhead) for (const option of launch.options) option.disabled = false;
    if (!overhead && imageAxis(axis.value)) axis.value = "y";
    const previousAxis = axis.value;
    for (const opt of [...axis.options]) if (imageAxis(opt.value)) opt.remove();
    for (const opt of axis.options) opt.disabled = screen;
    if (overhead) {
      axis.add(new Option("Image x · px", "u"));
      axis.add(new Option("Image y · px", "v"));
      axis.value =
        screen && !imageAxis(previousAxis)
          ? match.pass === 5
            ? "v"
            : "u"
          : previousAxis;
    }
    $("imageNotes").hidden = !screen;
    $("droneNotes").hidden = !overhead;
    $("speedNotes").hidden = overhead;
    speed.parentElement.hidden = !match?.free;
    start.parentElement.hidden =
      check.parentElement.hidden =
      centre.parentElement.hidden =
      $("centreNote").hidden =
      fit.parentElement.hidden =
      $("indoorNotes").hidden =
        !!match;
    motion.parentElement.hidden =
      axis.parentElement.hidden =
      style.parentElement.hidden =
      $("passNotes").hidden =
        !match;
    if (screen) motion.parentElement.hidden = true;
    $("flightHeading").textContent = match
      ? overhead
        ? "Throw lab  /  3 on 3 · Drone · 30 Hz"
        : "Throw lab  /  UFA · right camera"
      : "Throw lab  /  100 Hz motion capture";
    $("flightReference").textContent = screen
      ? "Disc in video"
      : match
        ? "Disc + shadow"
        : "Measured";
    if (!match) axis.value = "y";
    $("flightColumn").textContent = screen
      ? "Clear RMS"
      : match
        ? "Height RMS"
        : "Tilt RMS";
    $("flightRmsLabel").textContent = screen ? "Image RMS" : "3D RMS";
    $("flightMissLabel").textContent = screen ? "Image miss" : "3D miss";
    $("flightExplanation").textContent = screen
      ? (match.mask === "first"
          ? "One early shadow at frame " +
            match.shadow +
            " helps estimate the launch. "
          : "Only disc centres supply the launch fit. ") +
        "Score the later images in pixels. Clear RMS omits partial discs. A close image fit can imply an implausible height. No measured height is available here."
      : overhead
        ? "Score only the later pairs. Pixel error compares the disc to the original frames. The 3D figures depend on a 1.6 m median head height assumption. Select one shadow or none for an image comparison."
        : match
          ? "Only the later dots count. RMS averages squared errors and takes their square root. A dash means the flight ended early. Camera height is inferred. Disc tilt and spin were not measured."
          : explanation;
    if (match) {
      const current = style.value;
      const estimate = motion.value;
      motion.replaceChildren(
        new Option(
          screen ? "First image · model fit" : "First pair · model fit",
          "first",
        ),
      );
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
      $("passVideo").textContent = overhead
        ? "Original drone video"
        : "Original UFA video";
      $("passMethod").href = screen
        ? "reports/drone-plates.md"
        : overhead
          ? "reports/drone-passes.md"
          : "reports/pass-predictions.md";
    }
    load();
  };
  $("flightSave").onclick = () => {
    const rows = comparison[model].rows.map((s) => ({
      source: match?.plate
        ? "USO 3on3_1_1_00"
        : match
          ? "UFA quarter 2 clip " + match.clip
          : "HyvaHeitto.csv",
      pass: match?.pass,
      ...(!match
        ? {
            assumed_centre: centre.value,
            include_frame_197: check.value === "extra",
            offset_toward_ring_m:
              centre.value === "reported"
                ? 0
                : centre.value === "ring"
                  ? take.offsetMetres
                  : -take.offsetMetres,
          }
        : {}),
      fit_model: run.fit,
      first_speed: match?.plate
        ? "free"
        : match
          ? match.free
            ? speed.value
            : "preset"
          : undefined,
      motion: match ? motion.value : undefined,
      prediction_from: run.cutAt ?? head,
      throw: run.type,
      launch_fit_converged: run.converged,
      launch_at_bound: run.bound,
      start: head,
      degree: run.degree,
      model,
      frame: s.frame,
      elapsed_s: match?.clock?.[s.frame - head] ?? (s.frame - head) * dt,
      phase:
        !match && !s.obs && s.frame === 197
          ? "excluded"
          : !s.obs
            ? "gap"
            : s.fit
              ? "fit"
              : "score",
      airborne: s.pending ? undefined : !!s.pos,
      x_m: s.pos?.x,
      height_m: s.pos?.y,
      z_m: s.pos?.z,
      observed_x_m: s.obs?.pos?.x,
      observed_height_m: s.obs?.pos?.y,
      observed_z_m: s.obs?.pos?.z,
      error_m: s.miss,
      height_error_m: s.vertical,
      angle_error_deg: s.tilt,
      ...(match?.plate
        ? {
            predicted_x_px: s.pixel?.x,
            predicted_y_px: s.pixel?.y,
            observed_x_px: s.obs?.pixel.x,
            observed_y_px: s.obs?.pixel.y,
            plate_error_px: s.pixelMiss,
            shadow_use: match.mask ?? "paired",
            shadow_used_for_fit: !!(
              s.fit &&
              s.obs &&
              (!match.mask || s.frame === match.shadow)
            ),
            partial_disc: s.obs
              ? !!match.partial?.includes(s.frame)
              : undefined,
          }
        : {}),
    }));
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([csvFormat(rows) + "\n"], { type: "text/csv" }),
    );
    link.download = match
      ? `flight-${recording.value}-${match.mask ? match.mask + "-" : ""}${run.type}-${run.fit}-${rows[0].first_speed}-${motion.value}-${model}.csv`
      : `flight-${model}-${run.start}-fit${run.degree}-${centre.value}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  new ResizeObserver(draw).observe($("flightPlot").parentElement);
  return { stop, show: () => (comparison ? draw() : load()) };
}
