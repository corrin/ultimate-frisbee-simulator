import { athlete, direction, hz } from "./drills.js";
import { STAM_FADE } from "../upstream/disc/src/sim/move/Attributes.ts";
import { csvFormat } from "d3";
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

// Opposite legs on successive reps keep the drill local without resetting the athlete.
export function repeats(rest, angle, count = 12) {
  const runner = athlete();
  const results = [];
  for (let rep = 1; rep <= count; rep++) {
    const heading = rep % 2 ? 0 : 180;
    const entry = direction(heading, "sprint");
    const exit = direction(heading + angle, "sprint");
    const initial = runner.read();
    let peak = 0,
      bend,
      after;
    for (let tick = 0; tick < 4 * hz; tick++) {
      runner.step(tick < 2 * hz ? entry : exit);
      const p = runner.read();
      peak = Math.max(peak, p.speed);
      if (tick + 1 === 2 * hz) bend = p;
      if (tick + 1 === 2.5 * hz) after = p;
    }
    const finish = runner.read();
    for (let tick = 0; tick < rest * hz; tick++)
      runner.step({ mode: "run", brake: true });
    const recovered = runner.read();
    results.push({
      angle,
      rest,
      rep,
      startStamina: initial.stamina,
      endStamina: finish.stamina,
      afterRest: recovered.stamina,
      startsBelowFade: initial.stamina < STAM_FADE,
      startSpeed: initial.speed,
      peak,
      entrySpeed: bend.speed,
      speedAfterHalfSecond: after.speed,
      exitSpeed: finish.speed,
      exitDisplacement: Math.hypot(finish.x - bend.x, finish.y - bend.y),
    });
  }
  return results;
}

// External drill gates change the direction request. The motor owns the reversal.
export function shuttle(rest = 20, trace, create = athlete) {
  const runner = create();
  const series = [];
  for (let rep = 1; rep <= 6; rep++) {
    const start = runner.read();
    const outbound = direction(0, "sprint"),
      back = direction(180, "sprint");
    let turned = false,
      furthest = 0,
      ticks = 0;
    while (ticks < 20 * hz) {
      trace?.push({ rest, rep, phase: "sprint", speed: runner.read().speed });
      runner.step(turned ? back : outbound);
      ticks++;
      const distance = runner.read().x - start.x;
      furthest = Math.max(furthest, distance);
      if (distance >= 20) turned = true;
      if (turned && distance <= 0) break;
    }
    if (ticks === 20 * hz) throw Error("Incomplete shuttle");
    const finish = runner.read();
    for (let i = 0; i < rest * hz; i++) {
      trace?.push({ rest, rep, phase: "rest", speed: runner.read().speed });
      runner.step({ mode: "run", brake: true });
    }
    series.push({
      rep,
      rest,
      time: ticks / hz,
      overshoot: furthest - 20,
      startSpeed: start.speed,
      startStamina: start.stamina,
      endStamina: finish.stamina,
      afterRest: runner.read().stamina,
    });
  }
  return series;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const trace = [];
  const s = [...shuttle(20, trace), ...shuttle(1, trace)];
  writeFileSync("data/reference/shuttle-speed.csv", csvFormat(trace) + "\n");
  writeFileSync("reports/shuttle.csv", csvFormat(s) + "\n");
  const rows = [];
  for (const angle of [0, 90, 150])
    for (const rest of [1, 10]) {
      const series = repeats(rest, angle);
      rows.push(...series);
      const a = series[0],
        b = series.at(-1);
      console.log(
        angle,
        rest,
        "initial / last exit displacement",
        a.exitDisplacement.toFixed(2),
        b.exitDisplacement.toFixed(2),
        "minimum starting stamina",
        Math.min(...series.map((r) => r.startStamina)).toFixed(2),
        "max start speed",
        Math.max(...series.map((r) => r.startSpeed)),
      );
    }
  writeFileSync("reports/repeats.csv", csvFormat(rows) + "\n");
}
