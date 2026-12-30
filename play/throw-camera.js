import { extent, line, range, select } from "d3";
import { MathUtils, Vector3 } from "three";
import lens from "../examples/field-view.json" with { type: "json" };
import { fieldFootage, fieldLens, fieldPixels } from "./field-view.js";
import { openingFlight } from "./throw-order.js";
import { measuredFlight } from "./observed-flight.js";

const [W, H] = lens.size;
const period = lens.rate[1] / lens.rate[0];
const el = (key) => document.getElementById("throw" + key);

// Use the exact shutter time even when no disc can be distinguished.
// The field camera and score do not supply forces during this flight.
export function shutterFlight(plan, launch, exposures, trial, hz, opening, showShadow = false) {
  const view = lens.passes[plan.clip + "-" + plan.number];
  const first = opening ?? view.video;
  if (first !== view.video && first !== view.trial) throw Error("Unknown UFA release clock");
  const images = new Map(exposures.map((row, i) => [row.video, { ...row, i }]));
  if (images.size !== exposures.length || first > exposures[0].video)
    throw Error("Incomplete UFA release coverage");
  const times = range(exposures.at(-1).video - first + 1).map((i) => i * period);
  const { samples } = measuredFlight(openingFlight({ launch }), times, 1 / hz);
  return times.map((t, k) => {
    const video = first + k;
    const check = images.get(video);
    const game = samples[k]?.slice(0, 3);
    const tdisc = check && trial?.TDisc.positions[check.i];
    const mark = view.disc[video];
    const shade = view.shadow[video];
    if (check && ((!mark && !(shade && "shade" in check)) || (check.shade != null && !shade) ||
        Math.abs(check.t - t) > 1e-8 ||
        (trial && Math.abs(trial.clock[check.i] - t) > 1e-8) ||
        (check.miss != null && (!game || Math.abs(game[1] - check.height) > 1e-7))))
      throw Error("Disc and recording use different clocks");
    const foot = showShadow && game ?
      [game[0] + view.light[0] * game[1], 0, game[2] + view.light[1] * game[1]] : null;
    return { t, video, mark, game, tdisc, check, foot, shade: showShadow ? shade : null,
      separation: game && tdisc ? new Vector3(...game).distanceTo(new Vector3(...tdisc)) : null };
  });
}

export function viewWindow(views, camera) {
  const marks = views.flatMap(({ mark, game, tdisc, foot, shade }) => [
    mark, shade, ...[game, tdisc, foot].filter(Boolean).map((p) => fieldPixels(camera, p)),
  ]).filter((p) => p && p[0] >= 0 && p[0] < W && p[1] >= 0 && p[1] < H);
  const [left, right] = extent(marks, (p) => p[0]);
  const [top, bottom] = extent(marks, (p) => p[1]);
  const width = Math.min(W, Math.max(370, right - left + 104, (bottom - top + 96) * 3));
  const height = width / 3;
  return {
    x: MathUtils.clamp((left + right - width) / 2, 0, W - width),
    y: MathUtils.clamp((top + bottom - height) / 2, 0, H - height),
    width, height,
  };
}

export function throwCamera(views, plan, draw) {
  const images = fieldFootage()?.[plan.clip];
  const photo = el("Still"), graph = select("#throwLines");
  const shot = el("Frame");
  shot.max = views.length - 1;
  el("Movie").hidden = !images;
  const camera = fieldLens();
  const { x, y, width, height } = viewWindow(views, camera);
  Object.assign(photo.style, {
    width: (100 * W / width) + "%", left: (-100 * x / width) + "%", top: (-100 * y / height) + "%",
  });
  graph.selectAll("*").remove();
  graph.attr("viewBox", [x - 0.5, y - 0.5, width, height].join(" "));
  const projected = (position) => position && fieldPixels(camera, position);
  const tracks = [
    { key: "foot", ink: "#ffcf5f", radius: 12, dash: "4 4" },
    { key: "shade", ink: "#fff", radius: 8, dash: "4 4" },
    { key: "tdisc", ink: "#7dcfff", radius: 17, dash: "5 4" },
    { key: "game", ink: "#ffcf5f", radius: 12 },
    { key: "mark", ink: "#fff", radius: 8 },
  ].map((s) => ({
    ...s,
    points: views.map((v) => ["mark", "shade"].includes(s.key) ? v[s.key] : projected(v[s.key])),
    path: graph.append("path").attr("fill", "none").attr("stroke", s.ink)
      .attr("stroke-dasharray", s.dash ?? null).attr("stroke-width", 2)
      .attr("vector-effect", "non-scaling-stroke"),
    dot: graph.append("circle").attr("fill", "none").attr("stroke", s.ink)
      .attr("stroke-dasharray", s.dash ?? null).attr("stroke-width", 2.5)
      .attr("vector-effect", "non-scaling-stroke"),
  }));
  const ribbon = line().defined(Boolean);
  const cm = (m) => (m * 100).toFixed(1) + " cm";
  let shown;
  const preload = images && new Image();
  return (index) => {
    if (index === shown) return;
    const view = views[index];
    const { t, video, game, check, separation } = view;
    const item = !game ? "Game flight ended" : !check ? "No scored sighting" :
      "plate" in check ? [["Disc line", check.plate], ["Shadow line", check.shade],
        ["Midpoint", check.point], ["Image fit", check.image]]
        .filter(([, v]) => v != null).map(([k, v]) => k + " " + cm(v)).join(" · ") :
      (check.depth ? "3D miss " : "Minimum miss ") + cm(check.miss);
    el("At").textContent = "Frame " + video + " · " + t.toFixed(3) + " s · " + item +
      (separation == null ? "" : " · Models apart by " + cm(separation));
    shot.value = index;
    el("Prev").disabled = index === 0;
    el("Next").disabled = index === views.length - 1;
    if (images) {
      if (!images[video]) throw Error("Missing film frame " + video);
      photo.hidden = true;
      photo.onload = () => { photo.hidden = false; };
      photo.src = "data:image/webp;base64," + images[video];
      photo.dataset.frame = plan.clip + "-" + video;
      if (images[video + 1]) preload.src = "data:image/webp;base64," + images[video + 1];
      for (const s of tracks) {
        const current = s.points[index];
        s.path.attr("d", ribbon(s.points.slice(Math.max(0, index - 9), index)));
        s.dot.attr("visibility", current ? "visible" : "hidden");
        if (current) s.dot.attr("cx", current[0]).attr("cy", current[1])
          .attr("r", width * s.radius / Math.max(540, photo.parentElement.clientWidth));
      }
    }
    draw({ t, height: game?.[1] ?? null });
    shown = index;
  };
}
