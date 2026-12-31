import { readFileSync, writeFileSync } from "node:fs";
import { autoType, csvFormat, csvParse, interpolateArray } from "d3";
import registered from "../examples/registered.json" with { type: "json" };
import cameras from "../examples/pass-cameras.json" with { type: "json" };
import { referencePass } from "./rehearse.js";
import { surfaceLimit } from "./check-whole.js";
import { comparePivots, pivotDuel } from "./pivot-duel.js";

export function views(groups = ["team", "check", "d8", "pivot"]) {
  const rows = [];
  for (const name of groups) {
    const poses = csvParse(readFileSync("reports/" + name + "-poses.csv", "utf8"), autoType);
    for (const p of poses.filter((p) => p.model === "soccer" && !p.offset))
      rows.push({ name, clip: p.clip ?? 5, video: p.video, id: p.id ?? 8 });
  }
  return rows;
}

export function photographed(plan, phase, hz, run, sights, warning) {
  const { clip, number: pass } = plan;
  const release = plan.releaseVideo ?? cameras.find((c) => c.clip === clip).passes[pass - 1].release[1];
  const start = (plan.lead ?? 0) / 10;
  const end = run.contact || run.touch || run.shift || run.ground !== undefined ?
    run.history.length - 2 : run.history.length - 1;
  const last = warning ? Math.min(end, Math.round(warning.t * hz) - 1) : end;
  const rows = [];
  for (const { name, clip: c, video, id } of sights) {
    const t = start + (video - release) * 1001 / 30000;
    if (clip !== c || t < 0 || t * hz > last) continue;
    const tick = Math.floor(t * hz);
    const next = Math.ceil(t * hz);
    const marks = (i) => run.history[i].landmarks.get(id);
    const a = marks(tick), b = marks(next);
    function joint(key) {
      const [x, z, y] = interpolateArray(a[key], b[key])(t * hz - tick);
      return [x, y, z];
    }
    const parts = {
      head: joint("head"), hips: interpolateArray(joint("thigh_L"), joint("thigh_R"))(0.5),
      shoulders: interpolateArray(joint("upperArm_L"), joint("upperArm_R"))(0.5),
      leftHip: joint("thigh_L"), rightHip: joint("thigh_R"),
      leftShoulder: joint("upperArm_L"), rightShoulder: joint("upperArm_R"),
      leftAnkle: joint("foot_L"), rightAnkle: joint("foot_R"),
    };
    for (const [part, [x, y, height]] of Object.entries(parts))
      rows.push({ clip, pass, phase, hz, name, video, t, id, part, x, y, height });
  }
  return rows;
}

if (import.meta.main) {
  const sights = views();
  const rows = [];
  for (const p of registered) {
    for (const hz of [120, 240]) {
      const run = await referencePass(p, { hz, inspectBody: true });
      const warning = surfaceLimit(p, run, hz, "registered");
      rows.push(...photographed(p, "flight", hz, run, sights, warning));
      console.log(p.clip, p.number, hz, rows.length);
    }
  }
  for (const [phase, p] of comparePivots()) {
    for (const { row: { hz }, run } of await pivotDuel(p, { inspectBody: true })) {
      const warning = surfaceLimit(p, run, hz, "pivot", phase);
      rows.push(...photographed(p, phase, hz, run, sights, warning));
      console.log(phase, hz, rows.length);
    }
  }
  writeFileSync("reports/whole-poses.csv", csvFormat(rows) + "\n");
}
