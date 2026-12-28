import { athlete, direction, hz } from "./drills.js";
import { readFileSync, writeFileSync } from "node:fs";
import { tsvParse, csvFormat, quantile } from "d3";
import { pathToFileURL } from "node:url";

export function straight(request, backpedal = false, create = athlete) {
  const runner = create();
  const sprint = direction(
    0,
    "sprint",
    request === "unrestricted" ? undefined : request,
  );
  const gates = {};
  const braking = request !== undefined;
  const stopOrder = backpedal
    ? { ...direction(180, "backpedal"), face: { x: 1, z: 0 } }
    : { mode: "sprint", brake: true };
  let brakeStart, near;
  let previous = runner.read();
  for (let tick = 1; tick <= 12 * hz; tick++) {
    runner.step(brakeStart ? stopOrder : sprint);
    const p = runner.read();
    for (const m of [10, 19, 20, 30, 40]) {
      if (p.x >= m && !gates[m]) gates[m] = tick / hz;
    }
    if (!braking && gates[40]) return gates;
    if (braking && gates[20]) {
      brakeStart ??= p;
      if (p.speed < 0.1) near ??= tick / hz - gates[20];
      const stopped = backpedal ? p.x < previous.x : p.speed === 0;
      if (stopped || tick === 12 * hz)
        return {
          request,
          backpedal,
          time20: gates[20],
          approach: 1 / (gates[20] - gates[19]),
          speedAtOrder: brakeStart.speed,
          overshoot: p.x - 20,
          brakingDistance: p.x - brakeStart.x,
          near,
          stopTime: stopped ? tick / hz - gates[20] : null,
        };
    }
    previous = p;
  }
  throw Error("Sprint or stop incomplete");
}

export function splits(data, gates = straight()) {
  const rows = [];
  for (const sex of ["all", "M", "W"]) {
    const group = data.filter((p) => sex === "all" || sex === p.Sex);
    for (const m of [10, 20, 30, 40]) {
      for (const metric of ["elapsed_s", "segment_mps"]) {
        const value = (get) =>
          metric === "elapsed_s"
            ? get(m)
            : 10 / (get(m) - (m === 10 ? 0 : get(m - 10)));
        const sim = value((d) => gates[d]);
        const obs = group.map((p) => value((d) => +p[d + "m"]));
        const [p10, median, p90] = [0.1, 0.5, 0.9].map((q) => quantile(obs, q));
        rows.push({
          sex,
          n: obs.length,
          m,
          metric,
          sim,
          p10,
          median,
          p90,
          delta: sim - median,
          inside: sim >= p10 && sim <= p90,
        });
      }
    }
  }
  return rows;
}

export function soccerTests() {
  const tests = tsvParse(
    readFileSync("data/reference/sprints.tab", "utf8"),
  ).filter((p) => p.Sport === "Soccer");
  const valid = tests.filter((p) =>
    [10, 20, 30, 40].every(
      (m) =>
        Number.isFinite(+p[m + "m"]) &&
        +p[m + "m"] > (m === 10 ? 0 : +p[m - 10 + "m"]),
    ),
  );
  if (!valid.length) throw Error("No soccer tests");
  return { tests, valid };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const { tests, valid } = soccerTests();
  console.log(
    tests.length,
    "soccer tests. Excluded IDs:",
    tests.filter((p) => !valid.includes(p)).map((p) => p.ID),
  );
  const stops = [5.83, 6.31, 6.79, "unrestricted"].map((s) => straight(s));
  stops.push(straight(6.31, true), straight("unrestricted", true));
  writeFileSync("reports/stops.csv", csvFormat(stops) + "\n");
  writeFileSync("reports/sprints.csv", csvFormat(splits(valid)) + "\n");
}
