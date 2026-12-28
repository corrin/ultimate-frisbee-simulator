import { csvFormat, mean, max } from "d3";
import { writeFileSync } from "node:fs";
import { route, bend, bendOrder } from "./bends.js";
import play from "../examples/lane.json" with { type: "json" };
import { standing } from "./disc.js";
import { passage } from "./recording.js";
import { score } from "./score.js";
import { run, cover } from "./run.js";

const ref = passage(play);
const spacing = [];
const contacts = [];
const plants = [];
for (let i = -1; i < 18; i++) {
  const scenario = i < 0 ? play : cover(play, i / 10);
  let closest = { distance: Infinity },
    step = 0;
  const result = run(ref[0], scenario, {
    ...standing,
    lineup(start) {
      const team = standing.lineup(start);
      return {
        ...team,
        read() {
          const players = team.read();
          for (const a of players)
            for (const b of players) {
              if (a.id >= b.id) continue;
              const distance = Math.hypot(a.x - b.x, a.y - b.y);
              if (distance < closest.distance)
                closest = {
                  a: a.id,
                  b: b.id,
                  distance,
                  width: a.radius + b.radius,
                  t: step * standing.dt,
                };
            }
          step++;
          return players;
        },
      };
    },
  });
  for (const p of result.plants)
    plants.push({
      key: i < 0 ? "base" : i / 10,
      ...p,
      beforeResolution: p.t <= (result.diagnosticReach ?? result.event).t,
    });
  for (const hit of result.impacts) {
    const candidate = result.review?.catchScreen;
    const screen =
      candidate?.hitTime === hit.t &&
      [hit.a, hit.b].includes(candidate.receiver) &&
      [hit.a, hit.b].includes(candidate.defender)
        ? candidate
        : undefined;
    contacts.push({
      switchTime: i < 0 ? null : i / 10,
      ...hit,
      phase: hit.t < result.releaseTime ? "held" : "flight",
      pickMatchups:
        hit.t < result.releaseTime
          ? result.review.pickMatchups.join(" ") || "none"
          : null,
      reach: result.diagnosticReach?.kind,
      reachTime: result.diagnosticReach?.t,
      receiver: screen?.receiver,
      age: screen?.age,
      ifIncomplete: screen?.ifIncomplete,
    });
  }
  spacing.push({
    switchTime: i < 0 ? null : i / 10,
    ...closest,
    outcome: result.event.kind,
    eventTime: result.event.t,
  });
}
writeFileSync("reports/lane-spacing.csv", csvFormat(spacing) + "\n");
writeFileSync("reports/lane-hard-plants.csv", csvFormat(plants) + "\n");
writeFileSync("reports/lane-contact.csv", csvFormat(contacts) + "\n");
const moves = [];
for (const m of play.moves) {
  const [at, id, x, y, mode] = m;
  const points = route(ref, id);
  const cue = bendOrder(points, x, y);
  if (at || play.moves.filter((r) => r[1] === id).length !== 1 || !cue) {
    moves.push(m);
    continue;
  }
  moves.push(
    [0, id, cue.targetX, cue.targetZ, mode],
    [ref[cue.index].t, id, x, y, mode],
  );
}
writeFileSync(
  "examples/bend-orders.json",
  JSON.stringify(moves, null, 2) + "\n",
);
const rows = [];
for (const [model, scenario] of [
  ["direct", play],
  ["bend", { ...play, moves }],
]) {
  const result = run(ref[0], scenario, standing);
  const grade = score(ref, result);
  for (const { id, p95 } of grade.rows) {
    const obs = route(ref, id),
      sim = route(result.frames.slice(0, ref.length), id);
    const a = bend(obs),
      b = bend(sim);
    const axis = obs.at(-1).clone().sub(obs[0]).normalize();
    const delta = sim.map((p, i) => p.clone().sub(obs[i]));
    rows.push({
      model,
      id,
      observed: a.offset,
      simulated: b.offset,
      bendTime: ref[a.index].t,
      peakError: b.offset === null ? null : Math.abs(b.offset - a.offset),
      along: mean(delta, (d) => Math.abs(axis.dot(d))),
      lateral: mean(delta, (d) => Math.abs(axis.cross(d))),
      p95,
    });
  }
  console.log(
    model,
    scenario.moves.length,
    mean(grade.rows, (r) => r.p95),
    max(grade.rows, (r) => r.p95),
    grade.predicted - grade.observed,
    result.event,
  );
}
writeFileSync("reports/lane-bends.csv", csvFormat(rows) + "\n");
