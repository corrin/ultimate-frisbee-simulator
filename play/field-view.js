import { PerspectiveCamera, Quaternion, Vector3, MathUtils } from "three";
import lens from "../examples/field-view.json" with { type: "json" };

const [width, height] = lens.size;
const [rate, period] = lens.rate;
const axis = new Vector3(1, 0, 0);

// A line across the shoulders points to the player's right. Measure the
// shirt facing from field +x towards +y, where game +z is field +y.
export function bodyHeading(left, right) {
  const degrees = MathUtils.radToDeg(Math.atan2(right[2] - left[2], right[0] - left[0]));
  return degrees - 90;
}
export function fieldLens(optics = lens) {
  if (optics.size[0] !== width || optics.size[1] !== height || !(optics.f > 0))
    throw Error("Mismatched UFA field lens");
  const camera = new PerspectiveCamera(
    MathUtils.radToDeg(2 * Math.atan(height / (2 * optics.f))),
    width / height,
    0.05,
    200,
  );
  // UFATrack's right-handed z points down. The game uses y up.
  camera.position.fromArray(optics.position).applyAxisAngle(axis, Math.PI / 2);
  camera.quaternion
    .setFromAxisAngle(axis, Math.PI / 2)
    .multiply(new Quaternion(...optics.orientation).invert())
    .multiply(new Quaternion().setFromAxisAngle(axis, Math.PI));
  camera.updateMatrixWorld();
  return camera;
}

export function fieldPixels(camera, [x, h, y]) {
  const p = new Vector3(x, h, y).project(camera);
  // OpenCV places the first pixel centre at (0, 0).
  return [((p.x + 1) * width) / 2 - 0.5, ((1 - p.y) * height) / 2 - 0.5];
}

export function exposure(opening, hz, last, tick, step = 0) {
  const pass = lens.passes[opening.clip + "-" + opening.pass];
  const start = ((opening.frame - pass.track) * rate) / 10;
  const frameAt = (i) =>
    pass.video + Math.round((start + (rate * i) / hz) / period);
  const frame = MathUtils.clamp(
    frameAt(tick) + step,
    frameAt(0),
    frameAt(last),
  );
  const time = ((frame - pass.video) * period - start) / rate;
  const nearest = MathUtils.clamp(Math.round(time * hz), 0, last);
  return { frame, tick: nearest, delta: time - nearest / hz, pass };
}

let frames;
export function fieldFootage() {
  const original = document.getElementById("ufaFootage");
  if (original) frames ??= JSON.parse(original.textContent);
  return frames;
}

export function filmCamera() {
  const $ = (id) => document.getElementById(id);
  const images = fieldFootage();
  const full = fieldLens();
  const crop = full.clone();
  const panel = $("readCinema");
  const still = $("readStill");
  // Leave the adjacent UFA exposures decoded while scrubbing at quarter speed.
  const adjacent = images && [new Image(), new Image()];
  const size = $("readLens");
  const rings = $("readRings");
  const plate = $("filmDisc");
  const observed = $("filmMark");
  const player = $("filmPlayer");
  const ground = $("filmTrack");
  const onFilm = $("filmObserved");
  const match = $("filmAim");

  function show(active) {
    panel.classList.toggle("matched", active && !!images);
    $("readLensTools").hidden = !active;
    $("readMovie").hidden = !active || !images;
    $("readMarks").hidden = !active;
  }
  function draw(render, result, opening, track, id, moment) {
    const { frame: n, tick, pass, delta } = moment;
    const play = result.history[tick];
    const runner = play.players.find((p) => p.id === id);
    const disc = fieldPixels(full, play.disc);
    const feet = fieldPixels(full, [runner.x, 0, runner.y]);
    const measured = pass.disc[n];
    const [cx, cy] = fieldPixels(full, [runner.x, 1, runner.y]);
    const w = +size.value,
      h = (w * height) / width;
    const x = MathUtils.clamp(Math.round(cx - w / 2), 0, width - w);
    const y = MathUtils.clamp(Math.round(cy - h / 2), 0, height - h);
    crop.setViewOffset(width, height, x, y, w, h);
    render(result, tick, id, crop, pass.light);
    function mark(node, uv) {
      const u = uv?.[0] + 0.5 - x,
        v = uv?.[1] + 0.5 - y;
      node.hidden = !rings.checked || !uv || u < 0 || v < 0 || u > w || v > h;
      if (node.hidden) return;
      node.style.left = (u * 100) / w + "%";
      node.style.top = (v * 100) / h + "%";
    }
    const i = Math.round(10 * play.t);
    const ref = track[i]?.players.find((p) => p.id === id);
    const site =
      ref && Math.abs(play.t - i / 10) < 1e-7
        ? fieldPixels(full, [ref.x, 0, ref.y])
        : undefined;
    mark(player, feet);
    mark(plate, disc);
    mark(ground, site);
    mark(observed, images ? undefined : measured);
    if (images) {
      const key = opening.clip + "-" + n;
      if (still.dataset.frame !== key) {
        still.alt = "Q2 clip " + opening.clip + ", right camera, frame " + n;
        still.onload = () => {
          still.hidden = false;
        };
        still.src = "data:image/webp;base64," + images[opening.clip][n];
        still.hidden = !still.complete || !still.naturalWidth;
        still.dataset.frame = key;
        for (const [i, frame] of [n + 1, n - 1].entries()) {
          const picture = images[opening.clip][frame];
          if (picture) adjacent[i].src = "data:image/webp;base64," + picture;
        }
      }
      still.style.width = (width * 100) / w + "%";
      still.style.left = (-x * 100) / w + "%";
      still.style.top = (-y * 100) / h + "%";
      mark(onFilm, measured);
      mark(match, site);
    }
    $("readGameNumber").textContent = "Recording · " + n;
    $("readTickNumber").textContent = "Simulation · " + tick;
    const error = measured
      ? Math.hypot(disc[0] - measured[0], disc[1] - measured[1])
      : null;
    $("readPx").textContent =
      error == null
        ? "No disc mark"
        : "Disc offset · " + error.toFixed(1) + " px";
    return (
      "Frame " +
      n +
      " · tick " +
      tick +
      " · " +
      (1000 * Math.abs(delta)).toFixed(1) +
      " ms apart. Estimated alignment. " +
      (rings.checked
        ? "Gold marks the simulated disc, white the measured disc, teal the runner and violet the 10 Hz track point when available."
        : "Markers off.")
    );
  }
  return { local: !!images, show, draw };
}
