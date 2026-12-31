import { readFileSync, writeFileSync } from "node:fs";
import { csvFormat, groups, min, range, sort } from "d3";
import { cutRoom } from "./cut-room.js";
import { referencePass } from "./rehearse.js";
import { timedReleases } from "./sun-throws.js";
import chase from "../examples/chase.json" with { type: "json" };

// Compare stride phases as a pair. The target paths cannot change a limb,
// contact state or the motor's radius.
function room(pair, stride) {
  const entries = pair.map((p) => range(-36, 49, stride)
    .map((offset) => p.runInTicks + offset).filter((n) => n >= 180 && n <= 360));
  const trials = [];
  for (const hz of [120, 240]) {
    for (const attempt of cutRoom(pair, entries, hz)) {
      const [first, second] = attempt.approach;
      trials.push({ a: pair[0].id, b: pair[1].id, first, second, hz,
        through: attempt.through, status: attempt.status });
    }
  }
  const choices = groups(trials, (r) => [r.first, r.second].join("/")).map(([, pair]) => {
    if (pair.length !== 2) throw Error("Approach missing a clock");
    return { ...pair[0], duration: min(pair, (r) => r.through) };
  });
  const [best] = sort(choices, (r) => -r.duration, (r) => r.first, (r) => r.second);
  for (const r of trials) r.chosen = r.first === best.first && r.second === best.second;
  return { trials, ticks: [best.first, best.second] };
}

export function startTrial(fits) {
  const { runners, ...trial } = fits;
  const launch = timedReleases(chase[0]).find((r) => r.id === "midpoint-all");
  if (trial.releaseVideo !== launch.video) throw Error("O12 throw and lineup times differ");
  const orders = runners.map(({ id, attempts }) => {
    const option = [3, 5, 12].includes(id) ? "room" : [6, 7, 11].includes(id) ? "pace" : "direct";
    const candidate = attempts.find((r) => r.name === option);
    if (!candidate || candidate.scores.some((r) => r.interrupted))
      throw Error("Unverified approach for " + id);
    return structuredClone(candidate.order);
  });
  return { ...trial, launch: launch.launch, orders };
}

async function compare(plan, label) {
  const rows = [];
  for (const hz of [120, 240]) {
    const run = await referencePass(plan, { hz });
    const stop = run.contact ?? run.touch;
    const row = { label, hz, disputed: stop?.kind ?? run.shift?.kind ?? "Check end",
      ids: stop?.ids.join(" "), t: run.history.at(-1).t, gap: stop?.distance };
    rows.push(row);
    console.log(row);
  }
  return rows;
}

if (import.meta.main) {
  const fits = JSON.parse(readFileSync("reports/opening-cuts.json", "utf8"));
  const plan = startTrial(fits);
  const summary = [], trials = [];
  const direct = { ...plan, orders: fits.runners.map((r) => r.attempts[0].order) };
  summary.push(...await compare(direct, "individual"));
  summary.push(...await compare(plan, "room"));
  for (const [a, b, stride] of [[3, 5, 6], [7, 11, 3]]) {
    const pair = [a, b].map((id) => plan.orders.find((r) => r.id === id));
    const choice = room(pair, stride);
    trials.push(...choice.trials);
    for (const [i, p] of pair.entries()) p.runInTicks = choice.ticks[i];
    summary.push(...await compare(plan, "through pair " + a + "/" + b));
  }
  writeFileSync("reports/opening-approaches.csv", csvFormat(trials) + "\n");
  writeFileSync("reports/opening-stops.csv", csvFormat(summary) + "\n");
  writeFileSync("examples/opening.json", JSON.stringify([plan], null, 2) + "\n");
}
