import { readFileSync, writeFileSync } from "node:fs";
import { quantile, mean, groups, csvFormat } from "d3";
import { components, arrival } from "./disc.js";
import { Vector2, MathUtils } from "three";
import { compareTurn } from "./turn.js";

function drill({ start: [x, y], targets }, engine, mode = "run") {
  const team = engine.lineup({ players: [{ id: 1, x, y, team: 0 }] });
  const path = [];
  const step = Math.round(0.1 / engine.dt);
  for (let i = 0; i <= 55 * step; i++) {
    if (i % step === 0) path.push(team.read()[0]);
    if (i === 55 * step) break;
    const [targetX, targetZ] = targets[i < 15 * step ? 0 : 1];
    team.advance([{ id: 1, mode, targetX, targetZ }], engine.dt);
  }
  return path;
}

const trials = JSON.parse(
  readFileSync("data/reference/DFL/development.json", "utf8"),
);
if (trials.length !== 12)
  throw Error("Expected the frozen twelve-cut comparison");
const loads = [];
const results = trials.map(
  ({ reference, match, player, band, start, targets }) => {
    if (!["J03WMX", "J03WN1"].includes(match) || reference.length !== 56)
      throw Error("Outside development split");
    function error(path) {
      return quantile(
        path.map(({ x, y }, i) =>
          Math.hypot(x - reference[i][0], y - reference[i][1]),
        ),
        0.95,
      );
    }
    const original = error(drill({ start, targets }, components));
    const path = drill({ start, targets }, arrival);
    loads.push({
      match,
      player,
      reference,
      run: path.map((p) => [p.x, p.y]),
      minimumStamina: Math.min(...path.map((p) => p.stamina)),
    });
    const braking = error(path);
    const jog = drill({ start, targets }, arrival, "jog");
    // The CUTS.md exit window runs from bend +0.3 s to bend +0.8 s.
    const exit = new Vector2(...reference[23]).sub(
      new Vector2(...reference[18]),
    );
    const headingError = (v) =>
      v.lengthSq() === 0
        ? null
        : MathUtils.radToDeg(Math.atan2(exit.cross(v), exit.dot(v)));
    const aim = new Vector2(...targets[1]).sub(new Vector2(...reference[15]));
    const simulated = new Vector2(
      path[23].x - path[18].x,
      path[23].y - path[18].y,
    );
    return {
      match,
      player,
      band,
      ...compareTurn(
        reference,
        path.map((p) => [p.x, p.y]),
      ),
      original,
      braking,
      delta: braking - original,
      aimErrorDeg: headingError(aim),
      exitErrorDeg: headingError(simulated),
      exitDistanceM: simulated.length(),
      observedExitM: exit.length(),
      speedErrorMps: (simulated.length() - exit.length()) / 0.5,
      jogP95: error(jog),
      jogSpeedErrorMps:
        (Math.hypot(jog[23].x - jog[18].x, jog[23].y - jog[18].y) -
          exit.length()) /
        0.5,
    };
  },
);
writeFileSync("reports/football-cuts.csv", csvFormat(results) + "\n");
writeFileSync("data/reference/DFL/load.json", JSON.stringify(loads));
for (const key of ["match", "band"]) {
  for (const [group, rows] of groups(results, (r) => r[key])) {
    console.log(
      group,
      rows.filter((r) => r.delta < 0).length,
      "of",
      rows.length,
      "improved",
      mean(rows, (r) => r.original).toFixed(3),
      "to",
      mean(rows, (r) => r.braking).toFixed(3),
      "m, jog",
      mean(rows, (r) => r.jogP95).toFixed(3),
      "m",
    );
  }
}
