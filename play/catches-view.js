import { PerspectiveCamera, Vector3 } from "three";
import { timer } from "d3";
import { gameCatches } from "./catch-game.js";
import { passViewer, sideline } from "./bodycam.js";
import { techniques } from "./catch-choice.js";
import { stationFilm, labels } from "./catch-film.js";

const $ = (name) => document.getElementById("catch" + name);
const cm = (n) => (100 * n).toFixed(1) + " cm";
const metres = (n) => n.toFixed(2) + " m";
const distance = (n) => n < 1 ? cm(n) : metres(n);
const time = (t) => t.toFixed(4) + " s";
const which = { L: "Left", R: "Right" };

// Position the cameras from the receiver's point of view. The hands lens
// stays on the chosen crossing even when the receiver cannot get there.
function lens(run, tick, r, mode) {
  if (mode === "throw") return sideline(run, tick, 9);
  const camera = new PerspectiveCamera(32, 16 / 9, 0.04, 180);
  const forward = new Vector3(run.face[0], 0, run.face[1]);
  const left = new Vector3(forward.z, 0, -forward.x);
  const p = run.history[0].players[0];
  const player = new Vector3(p.x, 1.06, p.y);
  const crossing = new Vector3(...run.reach);
  const side = r.side < 0 ? -1 : 1;
  if (mode === "hands") {
    const far = r.name === "wide";
    const target = crossing.lerp(player, far ? 0.48 : 0.1);
    const clap = r.technique === "pancake";
    camera.position.copy(target).addScaledVector(forward, far ? 2.65 : clap ? 0.38 : 1.1)
      .addScaledVector(left, (far ? 1.2 : clap ? 1.14 : 0.65) * side);
    camera.position.y += r.technique === "sky" ? -0.27 : clap ? 0.09 : 0.28;
    camera.lookAt(target);
  } else {
    const target = player.lerp(crossing, 0.5).setY(1.04);
    camera.position.copy(target).addScaledVector(forward, mode === "front" ? 4.25 : 0.95)
      .addScaledVector(left, (mode === "front" ? 0.65 : 4.2) * side);
    camera.position.y = 1.44;
    camera.lookAt(target);
  }
  return camera;
}

function handShape(r) {
  if (r.technique === "pancake")
    return "Left wrist " + cm(r.aboveL) + " above the target, right wrist " +
      cm(-r.aboveR) + " below. The palms face each other.";
  if (r.hands === "both") {
    const high = r.technique === "sky";
    const gap = (digit) => cm(Math.floor(1000 * Math.min(...["L", "R"].map((side) => Math.abs(r[digit + "Plane" + side])))) / 1000);
    return "Both thumbs at least " + gap("thumb") + (high ? " below" : " above") +
      " the disc plane. Index fingers at least " + gap("index") + (high ? " above." : " below.");
  }
  return which[r.hands] + " arm leads. At the last frame its wrist is " +
    distance(r["reach" + r.hands]) + " from the intended crossing.";
}

function overlap(r, run) {
  if (!r.warning) return "No rim warning through " + time(r.t) + ". Closest hand to the disc was " +
    distance(Math.min(...run.history.flatMap((f) => f.toDisc))) + " away.";
  if (!r.intersection) return "Possible contact between frames. The sampled gap is " + cm(r.distance) + ".";
  const parts = new Set(r.parts.split(" ").map((name) => name.at(-1)));
  const hands = parts.size === 2 ? "Both hands" : which[[...parts][0]] + " hand only";
  const gaps = run.history.at(-1).toDisc;
  const second = r.hands === "both" && parts.size === 1 ?
    " The other hand is still " + cm(Math.max(...gaps)) + " clear." : "";
  const { first, next } = r.arrival ?? {};
  const within = !first ? " The order within this step is unresolved." :
    next ? " If flight continues unchanged, the " + which[first.hand].toLowerCase() +
      " hand leads by " + (next.end - first.start < 0.001 ? "under 1 ms." :
        "about " + (500 * (next.start + next.end - first.start - first.end)).toFixed(1) + " ms.") :
      " The first hand warning falls near " + ((first.start + first.end) / 2).toFixed(3) + " s.";
  return hands + " at the first sampled overlap, " + time(r.t) +
    (r.sphereAt == null || r.sphereAt >= r.t ? "." :
      ". The early warning came " + ((r.t - r.sphereAt) * 1000).toFixed(1) + " ms sooner.") + second + within;
}

export function catchesPanel() {
  let viewer, run, row, active, clock, generation = 0, name = "middle";
  const records = CATCH_FILMS;
  const scrub = $("Scrub");
  const examples = gameCatches(pause);
  function pause() {
    clock?.stop();
    clock = null;
    $("Go").textContent = "Play bid";
  }
  function stop() {
    examples?.stop();
    pause();
    generation++;
    active = false;
  }
  function showTick(tick) {
    if (!active || !run) return;
    const i = Math.min(row.tick, Math.max(0, tick));
    const frame = run.history[i];
    const disc = new Vector3(...frame.disc);
    const gap = (v) => v === 0 ? "Overlap" : v < 0.0005 ? "< 0.1 cm" : distance(v);
    const angle = (v) => (v * 180 / Math.PI).toFixed(1) + "°";
    const final = i === row.tick;
    scrub.value = i;
    $("Time").textContent = time(frame.t);
    $("Prev").disabled = i === 0;
    $("Next").disabled = final;
    $("Left").textContent = gap(frame.toDisc[0]);
    $("Right").textContent = gap(frame.toDisc[1]);
    $("Bend").textContent = "Wrist bend · Left " + angle(frame.bend[0]) + " · Right " + angle(frame.bend[1]);
    $("Height").textContent = metres(disc.y);
    $("Delta").textContent = frame.t < row.cue ? "Reach requested at " + time(row.cue) + "." :
      "Wrist to centre · Left " + distance(new Vector3(...frame.hand_L).distanceTo(disc)) +
      " · Right " + distance(new Vector3(...frame.hand_R).distanceTo(disc));
    if (row.close != null) {
      const spacing = (step) => new Vector3(...step.hand_L).distanceTo(new Vector3(...step.hand_R));
      const under = i < row.close ? "Clap cue at " + time(row.close / row.hz) + "." :
        "At the cue the gap was " + cm(spacing(run.history[row.close])) + ".";
      $("Gap").textContent = "Wrist gap · " + cm(spacing(frame)) + ". " + under;
    }
    examples?.matchTick();
    $("Stage").textContent = final ? (row.intersection ? "First overlap" : row.warning ? "Contact review" : "Miss") :
      frame.t < row.cue ? "Disc in flight" :
      row.sphereAt != null && frame.t >= row.sphereAt ? "Early warning" :
      row.close != null && i >= row.close ? "Closing the clap" : techniques[row.technique];
    viewer(run, i, 9, lens(run, i, row, $("Lens").value));
  }

  function seek(i) {
    pause();
    showTick(i);
  }
  async function show() {
    stop();
    const ticket = generation;
    row = records.find((r) => r.name === name && r.hz === +$("Hz").value);
    for (const button of $("Stations").children)
      button.setAttribute("aria-pressed", button.value === name);
    $("Go").disabled = true;
    $("Stage").textContent = "Preparing " + labels[name].toLowerCase() + " bid…";
    try {
      const film = await stationFilm(row);
      if (ticket !== generation) return;
      run = film;
      viewer ??= passViewer($("Camera"), 1600);
      active = true;
      scrub.max = row.tick;
      $("Target").textContent = "Target " + metres(row.height) + " high · " +
        (row.side === 0 ? "centred" : distance(Math.abs(row.side)) + (row.side > 0 ? " left" : " right")) +
        " · " + row.hz + " Hz";
      examples?.select(row);
      $("Close").hidden = row.close == null;
      $("Near").disabled = row.sphereAt == null;
      $("Finish").textContent = row.intersection ? "First overlap" : "End";
      $("Type").textContent = techniques[row.technique];
      $("Pose").textContent = handShape(row);
      $("Gap").textContent = "Closest gap between hands during the reach was " + cm(row.handGap) +
        " at the sampled poses.";
      $("Outcome").textContent = overlap(row, run);
      $("Limit").textContent = row.warning ? "Play stops for contact review. Control of the disc is unverified." :
        "The receiver reaches, but the disc carries on.";
      showTick(row.tick);
      $("Go").disabled = false;
    } catch (error) {
      if (ticket !== generation) return;
      active = false;
      $("Stage").textContent = "Replay unavailable. " + error.message;
      console.error(error);
    }
  }
  for (const [key, label] of Object.entries(labels)) {
    const r = records.find((q) => q.name === key);
    const button = document.createElement("button");
    button.value = key;
    button.textContent = label;
    const detail = document.createElement("span");
    detail.textContent = r.side ? distance(Math.abs(r.side)) + " " + (r.side > 0 ? "left" : "right") :
      metres(r.height) + " high";
    button.append(detail);
    button.onclick = () => {
      name = key;
      show();
    };
    $("Stations").append(button);
  }
  $("Go").onclick = () => {
    if (!active || clock) return pause();
    examples?.stop();
    const start = +scrub.value === row.tick ? Math.max(0, Math.round((row.cue - 0.10) * row.hz)) : +scrub.value;
    $("Go").textContent = "Pause";
    showTick(start);
    clock = timer((elapsed) => {
      const i = Math.min(row.tick, start + Math.floor(elapsed * row.hz * +$("Rate").value / 1000));
      if (i !== +scrub.value) showTick(i);
      if (i === row.tick) pause();
    });
  };
  $("Rate").onchange = pause;
  $("Hz").onchange = show;
  $("Lens").onchange = () => seek(+scrub.value);
  $("Begin").onclick = () => {
    $("Lens").value = "throw";
    seek(0);
  };
  $("Cue").onclick = () => seek(Math.round(row.cue * row.hz));
  $("Close").onclick = () => seek(row.close);
  $("Near").onclick = () => seek(Math.round(row.sphereAt * row.hz));
  $("Finish").onclick = () => seek(row.tick);
  $("Prev").onclick = () => seek(+scrub.value - 1);
  $("Next").onclick = () => seek(+scrub.value + 1);
  scrub.oninput = () => seek(+scrub.value);
  return { stop, show };
}
