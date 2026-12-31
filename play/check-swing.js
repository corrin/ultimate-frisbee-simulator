import { writeFileSync } from "node:fs";
import { csvFormat, scaleLinear } from "d3";
import { Ray, Vector3 } from "three";
import { swingRun, releaseState } from "./fit-pivot.js";
import { comparison } from "./check-whole.js";
import { observations, throwAtRelease } from "./throw-order.js";
import { passExposures } from "./observed-flight.js";
import cameras from "../examples/windup-rays.json" with { type: "json" };
import orders from "../examples/registered.json" with { type: "json" };
import pivot from "../examples/pivot-approach.json" with { type: "json" };
import aim from "../reports/pivot-aim.json" with { type: "json" };
import hand from "../reports/pivot-hand.json" with { type: "json" };

const plan = orders.find((p) => p.clip === pivot.clip && p.number === pivot.number);
const film = observations(plan, comparison(plan).check);

function early(camera) {
  if (camera.clip !== plan.clip || camera.number !== plan.number) throw Error("Wrong handler");
  const centre = new Vector3(...camera.origin);
  return camera.rays.map(({ t, video, direction }) => ({
    video, t, lens: camera.lens, depth: false, target: new Ray(centre, new Vector3(...direction)),
  }));
}

export function exposures({ state, history, offset, hz, camera }) {
  const rows = [];
  const check = (view, phase, pos) => {
    const { t, video, depth, target, lens } = view;
    rows.push({
      video, t, lens: lens ?? "standard", fit: !lens, depth, phase,
      miss: pos ? depth ? target.distanceTo(pos) : target.distanceToPoint(pos) : null,
    });
  };
  const views = early(camera);
  if (camera.lens === "standard") views.push(...film);
  if (history) {
    // An off-tick exposure between two grip poses is an interpolation.
    // Never bridge the release or splice the next filmed position into play.
    const first = history.at(-1).t - offset;
    const mounted = scaleLinear(history.map((r) => r.t), history.map((r) => r.disc));
    if (first + views[0].t < 0 || !history.every((r) => r.held === pivot.holder))
      throw Error("Missing grip");
    for (const view of views.filter((v) => v.t < offset))
      check(view, "held", new Vector3(...mounted(first + view.t)));
  }
  const air = views.filter((v) => v.t >= offset);
  let i = 0;
  passExposures(state, air.map((v) => v.t - offset), 1 / hz, (d, ended) => {
    const v = air[i++];
    check(v, ended ? "ground" : v.t === offset ? "release" : "air", ended ? null : d.pos);
  });
  return rows;
}

export async function checkSwing() {
  const rows = [];
  for (const hz of [120, 240]) {
    for (const camera of cameras) {
      const { state } = throwAtRelease(plan.launch);
      for (const row of exposures({ state, offset: 0, hz, camera }))
        rows.push({ hz, source: "air", mode: "order", type: plan.launch.order.type,
          index: null, timing: "nominal", delay: 0, cue: null, ...row });
    }
    for (const [source, fits] of [["aim", aim], ["hand", hand]]) {
      for (const [index, { command, timing, peak }] of fits.entries()) {
        if (peak == null) continue;
        const { history, held, blocked } = await swingRun({ ...command, hz });
        if (blocked) throw Error(blocked);
        const { order, delay, cue } = command;
        for (const mode of source === "aim" ? ["command", "mounted"] : ["mounted"]) {
          for (const camera of cameras) {
            const { state } = releaseState(order, held, mode);
            for (const row of exposures({ state, history, offset: delay / 120, hz, camera }))
              rows.push({ hz, source, mode, gripReview: held.gripReview, type: order.type, index, timing, delay, cue, ...row });
          }
        }
      }
    }
  }
  return rows;
}

if (import.meta.main) writeFileSync("reports/o10-swing.csv", csvFormat(await checkSwing()) + "\n");
