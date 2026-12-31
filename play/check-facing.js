import { readFileSync, writeFileSync } from "node:fs";
import { autoType, csvFormat, csvParse, index, median } from "d3";
import { MathUtils } from "three";
import { bodyHeading } from "./field-view.js";
import { referencePass } from "./rehearse.js";
import { comparison, surfaceLimit } from "./check-whole.js";
import { wholeScore } from "./whole-score.js";
import lens from "../examples/field-view.json" with { type: "json" };

const read = (name) => csvParse(readFileSync("reports/" + name + ".csv", "utf8"), autoType);
const signed = (v) => MathUtils.euclideanModulo(v + 180, 360) - 180;
const key = (r) => [r.clip, r.video, r.id].join("-");

// Only the original eight exposures may influence the coach. Keep a row
// for every player in both groups even when the image is inconclusive.
export function photographs() {
  const photos = ["facing", "facing-verify"].flatMap((group) =>
    read(group + "-review").filter((p) => p.source === "film").map((p) => ({
      clip: p.clip, pass: p.number, video: p.video, id: p.id,
      set: group === "facing" ? "fit" : "check", tick120: p.tick,
      agreed: p.agreed === "True", supported: p.supported === "True",
      estimate: p.reference, filmedWith: p.shoulders,
    })));
  const frames = index(photos, key);
  const fit = new Set(photos.filter((r) => r.set === "fit").map((r) => [r.clip, r.video].join("-")));
  if (frames.size !== photos.length || photos.some((r) =>
    (r.set === "check" && fit.has([r.clip, r.video].join("-"))) ||
    (r.agreed !== Number.isFinite(r.estimate)) || (r.supported && !r.agreed)))
    throw Error("Incomplete or reused jersey measurements");
  return photos;
}

export function compareTurns(plan, hz, rows, baseline, revised) {
  const { clip, number } = plan;
  const start = lens.passes[clip + "-" + number].video;
  const camera = lens.rate[1] / lens.rate[0];
  return rows.filter((r) => r.clip === clip && r.pass === number).map((r) => {
    const reference = (r.video - start) * camera;
    const t = (r.video - (plan.releaseVideo ?? start)) * camera;
    const tick = Math.round(t * hz);
    if (Math.round(reference * 120) !== r.tick120) throw Error("Wrong camera exposure");
    const readBody = (run, frame) => {
      const body = run[frame]?.landmarks.get(r.id);
      return body ? signed(bodyHeading(body.upperArm_L, body.upperArm_R)) : null;
    };
    const rendered = readBody(baseline, Math.round(reference * hz));
    if (hz === 120 && (rendered == null || Math.abs(signed(rendered - r.filmedWith)) > 1e-5))
      throw Error(`Player ${r.id} shoulders differ from clip ${clip}, frame ${r.video}`);
    // A film exposure can fall in the first disputed interval and still
    // round back to a clear tick. Use it only to audit the rendered shirt.
    const before = reference <= baseline.at(-1)?.t ? rendered : null;
    const after = t >= 0 && t <= revised.at(-1)?.t ? readBody(revised, tick) : null;
    const cued = !!plan.orders.find((p) => p.id === r.id).faces;
    const error = (a) => a == null || !r.agreed ? null : Math.abs(signed(a - r.estimate));
    return { ...r, hz, tick, t, cued, before, after, beforeError: error(before), afterError: error(after) };
  });
}

async function review(plan, group, hz) {
  const run = await referencePass(plan, { hz, inspectBody: true });
  const { track, check } = comparison(plan);
  const score = wholeScore(plan, check, track, run, hz, surfaceLimit(plan, run, hz, group));
  return run.history.slice(0, score.ticks.length);
}

if (import.meta.main) {
  const [base, turns] = ["registered", "facing"].map((name) =>
    JSON.parse(readFileSync("examples/" + name + ".json", "utf8")));
  const photos = photographs(), results = [];
  for (const p of turns) {
    const q = base.find((s) => s.clip === p.clip && s.number === p.number);
    for (const hz of [120, 240]) {
      const baseline = await review(q, "registered", hz);
      const revised = await review(p, "facing", hz);
      results.push(...compareTurns(p, hz, photos, baseline, revised));
      console.log(p.clip, p.number, hz, results.length);
    }
  }
  if (results.length !== 2 * photos.length) throw Error("Missing view of a runner");
  for (const hz of [120, 240]) for (const set of ["fit", "check"]) for (const cues of [false, true]) {
    const part = results.filter((r) => r.hz === hz && r.set === set && (!cues || r.cued) &&
      r.supported && r.before != null && r.after != null);
    for (const method of ["beforeError", "afterError"])
      console.log(hz, set, cues ? "turns" : "all", method, part.length,
        median(part, (r) => r[method]), part.filter((r) => r[method] > 90).length);
  }
  writeFileSync("reports/facing-angles.csv", csvFormat(results) + "\n");
}
