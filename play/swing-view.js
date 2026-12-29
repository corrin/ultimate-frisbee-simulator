import {
  axisBottom,
  axisLeft,
  csvFormat,
  line,
  max,
  pointer,
  scaleLinear,
  select,
  timer,
} from "d3";
import { Box3, MathUtils, OrthographicCamera, Vector3 } from "three";
import opening from "../examples/o6-pivot.json" with { type: "json" };

const $ = (id) => document.getElementById("swing" + id);
const colors = ["#78edd5", "#ffac86"];
const cue = "#ffd68d";
const elapsed = (index) => ((index - 30) * 1000) / 120;
const bend = (p) => p.flexion.toFixed(1) + "°";
const bones = [
  [
    "toeL",
    "ankleL",
    "kneeL",
    "hipL",
    "pelvis",
    "hipR",
    "kneeR",
    "ankleR",
    "toeR",
  ],
  ["wristL", "elbowL", "shoulderL", "shoulderR"],
  ["hipL", "shoulderL", "head", "shoulderR", "hipR"],
  ["shoulderR", "elbowR", "wristR"],
];

function silhouettes(runs, view) {
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  if (view === "top") {
    camera.up.set(0, 0, -1);
    camera.position.set(0, 10, 0);
  } else {
    const angle = MathUtils.degToRad(+view);
    camera.position.set(10 * Math.sin(angle), 0, 10 * Math.cos(angle));
  }
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const clips = runs.map(({ poses }) => {
    const ref = new Vector3().fromArray(poses[30].joints.pelvis);
    const box = new Box3();
    const frames = poses.map(({ joints }) =>
      Object.fromEntries(
        Object.entries(joints).map(([id, point]) => {
          const projected = new Vector3()
            .fromArray(point)
            .sub(ref)
            .project(camera);
          box.expandByPoint(projected);
          return [id, projected];
        }),
      ),
    );
    return {
      frames,
      center: box.getCenter(new Vector3()),
      size: box.getSize(new Vector3()),
    };
  });
  const scale =
    1 / max(clips, ({ size }) => Math.max(size.x / 302, size.y / 242));
  return clips.map(({ frames, center }, i) => {
    const panel = select($(i ? "Sim" : "Record"));
    panel.selectAll("*").remove();
    const path = line()
      .x((p) => 175 + (p.x - center.x) * scale)
      .y((p) => 145 - (p.y - center.y) * scale);
    const trail = frames.map((f) => f.wristR);
    panel
      .append("path")
      .attr("d", path(trail))
      .attr("fill", "none")
      .attr("stroke", colors[i])
      .attr("stroke-dasharray", "3 4")
      .attr("stroke-opacity", 0.5);
    const tail = panel
      .append("path")
      .attr("stroke", colors[i])
      .attr("fill", "none")
      .attr("stroke-width", 2.5);
    const outline = panel
      .append("g")
      .attr("stroke", "#a6bdc9")
      .attr("stroke-linejoin", "round")
      .attr("stroke-linecap", "round")
      .attr("stroke-width", 5)
      .attr("fill", "none")
      .selectAll("path")
      .data(bones)
      .join("path")
      .attr("stroke", (_, j) => (j === 3 ? colors[i] : null));
    const joints = panel
      .append("g")
      .selectAll("circle")
      .data(Object.keys(frames[0]))
      .join("circle")
      .attr("r", (id) => (id === "wristR" ? 7 : id === "head" ? 9 : 3.5))
      .attr("stroke", "#0f232e")
      .attr("stroke-width", 1.5)
      .attr("fill", (id) => (id.endsWith("R") ? colors[i] : "#e5eced"));
    panel
      .append("line")
      .attr("x1", 13)
      .attr("x2", 13 + scale * 0.5)
      .attr("y1", 277)
      .attr("y2", 277)
      .attr("stroke", "#8dabb9")
      .attr("stroke-width", 2);
    panel
      .append("text")
      .attr("x", 18 + scale * 0.5)
      .attr("y", 281)
      .attr("font-size", 14)
      .attr("fill", "#cbdce3")
      .text("0.5 m");
    return (frame) => {
      const pose = frames[frame];
      tail.attr("d", path(trail.slice(Math.max(0, frame - 12), frame + 1)));
      outline.attr("d", (chain) => path(chain.map((id) => pose[id])));
      joints
        .attr("cx", (id) => path.x()(pose[id]))
        .attr("cy", (id) => path.y()(pose[id]));
    };
  });
}

function compare(runs, metric, onSeek) {
  const w = Math.max(270, $("Graph").clientWidth),
    h = w < 490 ? 157 : 185;
  const plot = select($("Graph")).attr("viewBox", [0, 0, w, h]);
  plot.selectAll("*").remove();
  const x = scaleLinear()
    .domain([-250, 250])
    .range([36, w - 16]);
  const y = scaleLinear()
    .domain([0, max(runs, (r) => max(r.poses, (p) => p[metric]))])
    .nice()
    .range([h - 26, 14]);
  const path = line()
    .x((_, j) => x(elapsed(j)))
    .y((p) => y(p[metric]));
  plot
    .append("g")
    .attr("transform", "translate(0," + (h - 26) + ")")
    .call(axisBottom(x).ticks(w < 490 ? 4 : 10))
    .attr("font-size", 12);
  plot
    .append("g")
    .attr("transform", "translate(36,0)")
    .call(
      axisLeft(y)
        .ticks(4)
        .tickSizeInner(52 - w)
        .tickSizeOuter(0),
    )
    .attr("font-size", 12)
    .selectAll("line")
    .attr("stroke-opacity", 0.15);
  plot
    .append("line")
    .attr("x1", x(0))
    .attr("x2", x(0))
    .attr("y1", 14)
    .attr("y2", h - 26)
    .attr("stroke", "#9fb8c3")
    .attr("stroke-dasharray", "2 5");
  const key = x(elapsed(30 + runs[1].key));
  plot
    .append("line")
    .attr("x1", key)
    .attr("x2", key)
    .attr("y1", 14)
    .attr("y2", h - 26)
    .attr("stroke", cue)
    .attr("stroke-dasharray", "6 3");
  const samples = plot.append("g");
  runs.forEach((run, i) =>
    samples
      .append("path")
      .attr("d", path(run.poses))
      .attr("fill", "none")
      .attr("stroke", colors[i])
      .attr("stroke-width", 2.5)
      .attr("stroke-dasharray", i ? null : "7 3"),
  );
  const now = plot
    .append("line")
    .attr("stroke", "white")
    .attr("y1", 14)
    .attr("y2", h - 26);
  const dots = plot
    .selectAll("circle")
    .data(runs)
    .join("circle")
    .attr("r", 5)
    .attr("fill", (_, i) => colors[i])
    .attr("stroke", "#13242c")
    .attr("stroke-width", 1.5);
  plot.on("pointerdown", (e) =>
    onSeek(Math.round(30 + x.invert(pointer(e)[0]) * 0.12)),
  );
  return (frame) => {
    const at = x(elapsed(frame));
    now.attr("x1", at).attr("x2", at);
    dots.attr("cx", at).attr("cy", (r) => y(r.poses[frame][metric]));
  };
}

export function swingPanel() {
  const clock = $("Time");
  let runs, names, display, animation, dataset, loading;
  for (const choice of ["still", ...Object.keys(opening.orders)])
    $("Step").add(
      new Option(choice[0].toUpperCase() + choice.slice(1), choice),
    );
  $("Step").value = "square";
  function stop() {
    animation?.stop();
    animation = null;
    $("Play").textContent = "Play ¼×";
  }
  function showFrame(frame) {
    clock.value = MathUtils.clamp(frame, 0, 60);
    const tick = +clock.value;
    for (const draw of display) draw(tick);
    $("Delta").textContent =
      (tick > 30 ? "+" : "") + elapsed(tick).toFixed(0) + " ms";
    const metric = $("Measure").value;
    runs.forEach((row, i) => {
      const p = row.poses[tick];
      const value =
        metric === "flexion" ? bend(p) : p[metric].toFixed(2) + " m/s";
      const tag =
        metric === "flexion"
          ? p.right.toFixed(2) + " m/s wrist"
          : bend(p) + " elbow";
      $(i ? "Player" : "Human").innerHTML =
        "<b>" +
        value +
        "</b> <span>" +
        tag +
        "</span><br>" +
        (i ? "Tick " : "Frame ") +
        p.frame +
        " · " +
        p.t.toFixed(3) +
        " s";
    });
    $("Prev").disabled = tick === 0;
    $("Next").disabled = tick === 60;
  }
  function seek(index) {
    stop();
    showFrame(index);
  }
  function refresh() {
    if (!dataset || $("Panel").hidden) return;
    const clip = $("Clip").value,
      type = $("Type").value,
      step = $("Step").value;
    names = [clip, "O6/" + type + "/" + step];
    runs = names.map((k) => dataset[k]);
    const rig = runs[1],
      release = rig.poses[30 + rig.key];
    $("Lab").textContent = "CMU " + clip;
    $("Rig").textContent = "O6 · " + type;
    $("Headline").textContent =
      release.incoming.toFixed(3) + " m/s at the wrist";
    $("Result").textContent =
      "In the last 8.3 ms before the cue, the wrist moves " +
      ((release.incoming * 1000) / 120).toFixed(2) +
      " mm. Its smoothed pre-release speed peaks " +
      elapsed(30 + rig.key).toFixed(1) +
      " ms before the cue. The right elbow is bent " +
      bend(release) +
      " at the cue.";
    $("Status").textContent =
      (rig.blocked
        ? "Movement check · " + rig.blocked + ". "
        : "Movement check found no pivot block. ") +
      "The animation cannot verify a physical release.";
    $("Study").textContent =
      type === "backhand"
        ? "Hummel measured a 57° elbow bend with extension at 431°/s in seven backhands from one thrower. O6’s elbow stops extending by the cue."
        : "Sasakawa measured a mean elbow bend of 36.2° (SD 6.5°) in ten skilled throwers’ longest forehands. O6’s pass has a different task and shoulder landmark.";
    $("Legend").textContent =
      "Time in ms from the right wrist peak. Dashed mint shows CMU, orange shows O6. Gold marks O6’s cue. " +
      ($("Measure").value === "incoming"
        ? "Each speed uses the preceding 8.3 ms."
        : $("Measure").value === "flexion"
          ? "A straight arm measures 0°."
          : "The speed curves use 50 ms centred windows.");
    display = [
      ...silhouettes(runs, $("View").value),
      compare(runs, $("Measure").value, seek),
    ];
    seek(+clock.value);
  }
  $("Play").onclick = () => {
    if (animation) return stop();
    const start = +clock.value === 60 ? 0 : +clock.value;
    animation = timer((ms) => {
      const frame = start + Math.floor(ms * 0.03);
      showFrame(frame);
      if (frame >= 60) stop();
    });
  };
  for (const id of ["Clip", "Type", "Step", "View", "Measure"])
    $(id).onchange = refresh;
  clock.oninput = () => seek(+clock.value);
  $("Peak").onclick = () => seek(30);
  $("Cue").onclick = () => seek(30 + runs[1].key);
  $("Prev").onclick = () => seek(+clock.value - 1);
  $("Next").onclick = () => seek(+clock.value + 1);
  $("Save").onclick = () => {
    const records = runs.flatMap(({ poses, key, blocked }, i) =>
      poses.map((p, tick) => ({
        motion: names[i],
        frame: p.frame,
        clock_s: p.t,
        from_peak_ms: elapsed(tick),
        sim_cue: key === null ? null : tick === 30 + key,
        movement_review: blocked,
        right_mps: p.right,
        relative_mps: p.relative,
        last_step_mps: p.incoming,
        left_mps: p.left,
        right_elbow_deg: p.flexion,
      })),
    );
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([csvFormat(records) + "\n"], { type: "text/csv" }),
    );
    link.download = "swing-" + names.join("-").replaceAll("/", "-") + ".csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  window.addEventListener("resize", refresh);
  return {
    stop,
    async show() {
      if (!dataset) {
        $("Load").textContent = "Loading wrist samples…";
        try {
          loading ??= fetch("data:application/gzip;base64," + SWINGS).then(
            (file) =>
              new Response(
                file.body.pipeThrough(new DecompressionStream("gzip")),
              ).json(),
          );
          dataset = await loading;
        } catch (error) {
          loading = null;
          $("Load").textContent = "Could not open swing data. " + error.message;
          return;
        }
        $("Load").textContent = "";
        $("Ready").hidden = false;
        $("Save").disabled = false;
      }
      refresh();
    },
  };
}
