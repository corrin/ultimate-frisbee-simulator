import { labHeading } from "./lab-contest.js";
import { arrival, components, lineup } from "./disc.js";
import { compareTurn, turn, angleError } from "./turn.js";
import { csvFormat, extent, line, mean, min, quantile, range } from "d3";
import { readFileSync, writeFileSync } from "node:fs";
import manual from "../examples/cut.json" with { type: "json" };
import { overlap } from "./control.js";

function reconstruct(players, orders, engine) {
  const team = engine.lineup({ players });
  const frames = [],
    active = new Map(),
    fallen = new Set(),
    contact = new Set();
  const step = Math.round(0.1 / engine.dt);
  let last;
  for (let i = 0; i <= 55 * step; i++) {
    const current = team.read();
    for (const p of current) if (p.fallen) fallen.add(p.id);
    if (last)
      for (let j = 0; j < current.length; j++)
        for (let k = 0; k < j; k++) {
          if (overlap(last[j], last[k], current[j], current[k])) {
            contact.add(current[j].id);
            contact.add(current[k].id);
          }
        }
    for (const h of team.takeHits()) {
      contact.add(h.a);
      contact.add(h.b);
    }
    last = current;
    if (i % step === 0) {
      frames.push(current);
      for (const [at, id, targetX, targetZ] of orders)
        if (at === i / step)
          active.set(id, { id, targetX, targetZ, mode: "run" });
    }
    if (i < 55 * step) team.advance([...active.values()], engine.dt);
  }
  return { frames, fallen, contact };
}

function overlay(people, frames) {
  const paths = people.map((p, j) => [
    p.points,
    frames.map((f) => [f[j].x, f[j].y]),
  ]);
  const pts = paths.flat(2);
  const [x, X] = extent(pts, (p) => p[0]),
    [y, Y] = extent(pts, (p) => p[1]);
  const draw = line();
  const tracks = paths.map(([recorded, sim], j) => {
    const color = people[j].team ? "#c5462c" : "#11679e";
    return `<g stroke="${color}" fill="none"><path stroke-dasharray=".3 .2" d="${draw(recorded)}"/><path d="${draw(sim)}"/></g><text fill="${color}" x="${sim[0][0]}" y="${sim[0][1]}">${people[j].id}</text>`;
  });
  writeFileSync(
    "reports/teams.svg",
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x - 2} ${y - 4} ${X - x + 5} ${Y - y + 6}" style="background:white;font:0.7px sans-serif" stroke-width=".09"><text x="${x}" y="${y - 2}">Q2 10 / 13.5-19.0 s    Solid simulation    Dashed recording    Blue offence    Red defence</text>${tracks.join("")}</svg>\n`,
  );
}

const settle = process.argv[2] === "settle";
const dataset = JSON.parse(readFileSync(0, "utf8"));
const scores = [];
for (const { match, start, band, people, sport = "Ultimate" } of dataset) {
  const initial = people.map(({ id, team, points: [[x, y]] }) => ({
    id,
    team,
    x,
    y,
  }));
  const moves = people.flatMap((p) =>
    p.orders.map(([at, x, y]) => [at, p.id, x, y]),
  );
  if (settle && people.length !== 14) continue;
  const models = settle
    ? {
        champion: arrival,
        settle: {
          ...arrival,
          lineup: (start) =>
            lineup(start, {
              heading: labHeading,
              defenseOnly: true,
              settle: true,
            }),
        },
      }
    : { champion: arrival, challenger: components };
  if (!settle && band === "team") {
    models.manual = arrival;
    writeFileSync(
      "reports/team-orders.json",
      JSON.stringify({ players: initial, moves }) + "\n",
    );
  }
  for (const [model, engine] of Object.entries(models)) {
    const commands =
      model === "manual"
        ? [
            ...moves.filter((m) => m[1] !== 5),
            ...manual.decisions.map((d) => [
              Math.round(10 * (d.at_s - manual.start_s)),
              5,
              ...d.target_m,
            ]),
          ]
        : moves;
    const { frames, fallen, contact } = reconstruct(initial, commands, engine);
    if (!settle && band === "team" && model === "champion")
      overlay(people, frames);
    for (const [j, p] of people.entries()) {
      const { id, team, points, orders, ...audit } = p;
      if (model === "manual" && id !== 5) continue;
      const path = frames.map((f) => [f[j].x, f[j].y]);
      const dist = ([x, y], [a, b]) => Math.hypot(x - a, y - b);
      const errors = points.map((pt, i) => dist(pt, path[i]));
      const separation =
        people.length === 1
          ? undefined
          : mean(range(56), (i) => {
              const opp = people
                .map((q, k) => k)
                .filter((k) => people[k].team !== team);
              return Math.abs(
                min(opp, (k) => dist(points[i], people[k].points[i])) -
                  min(opp, (k) =>
                    dist(path[i], [frames[i][k].x, frames[i][k].y]),
                  ),
              );
            });
      const run = turn(path),
        ref = turn(points);
      const braking = (w) => {
        const speed = (i) => (dist(path[i], path[i - w]) * 10) / w;
        return speed(12) - min(range(10, 22), speed);
      };
      const pass =
        (people.length > 1 ||
          (run.resolved != null &&
            ref.resolved != null &&
            Math.abs(ref.entry - run.entry) <= 0.5 &&
            Math.abs(ref.exit - run.exit) <= 0.5 &&
            angleError(ref.angle, run.angle) <= 15 &&
            Math.abs(ref.resolved - run.resolved) <= 0.1 + 1e-9)) &&
        quantile(errors, 0.95) <= 0.5 &&
        !audit.jump &&
        !fallen.has(id) &&
        !contact.has(id) &&
        (separation == null || separation <= 0.5);

      scores.push({
        sport,
        match,
        start,
        band,
        id,
        model,
        count: commands.filter((m) => m[1] === id).length,
        ...audit,
        pass,
        brake5: braking(5) - audit.loss,
        brake2: braking(2) - audit.loss2,
        p95: quantile(errors, 0.95),
        meanError: mean(errors),
        separation,
        contact: contact.has(id),
        fallen: fallen.has(id),
        ...compareTurn(points, path),
        exit: ref.exit,
        exitRun: run.exit,
        angleError: angleError(ref.angle, run.angle),
        brakingResidual: run.loss - ref.loss,
      });
    }
  }
}
writeFileSync(
  "reports/" +
    (settle
      ? "m03/settle-teams"
      : process.argv[2] === "evaluation"
        ? "held-cuts"
        : "team-cuts") +
    ".csv",
  csvFormat(scores) + "\n",
);
