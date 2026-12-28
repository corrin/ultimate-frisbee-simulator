import { defaultAttrs } from "../upstream/ultimate-sim/src/core/config.js";
import { steerVelocity } from "../upstream/ultimate-sim/src/core/physics.js";
import { push, runToward } from "../upstream/ultimate-sim/src/game/move.js";
import { freshCut, hz, direction } from "./drills.js";
import { turn } from "./turn.js";
import { passage } from "./recording.js";
import { Vector2 } from "three";
import { straight, splits, soccerTests } from "./straight.js";
import { shuttle } from "./repeats.js";
import { csvParse, csvFormat, autoType, groups, mean } from "d3";
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const git = (...args) =>
  execFileSync("git", ["-C", "upstream/ultimate-sim", ...args], {
    encoding: "utf8",
  }).trim();
if (
  git("rev-parse", "HEAD") !== "f7a2c193130e01f2bc6bd22e7f5e0e8cf28fcc8e" ||
  git("status", "--porcelain", "--", "src")
)
  throw Error("Expected pinned Ultimate cutting lab sources");

function cutter(route) {
  const attrs = defaultAttrs("cutter");
  const p = { x: 0, y: 0, vx: 0, vy: 0 };
  let ticks = 0;
  return {
    step({ speed = attrs.vmax, dir, brake }) {
      if (route && ticks < route.bend * hz) {
        const remaining = route.bend - ticks++ / hz;
        // runToward measures its second leg from the projected clock corner.
        const corner = p.x + Math.hypot(p.vx, p.vy) * remaining;
        const next = { x: corner + 40 * route.exit.x, y: 40 * route.exit.z };
        const a = runToward(p, attrs, { x: p.x + 40, y: 0 }, speed, {
          next,
          in: remaining,
        });
        push(p, a, attrs, 1 / hz);
        return;
      }
      const target = brake ? [0, 0] : [speed * dir.x, speed * dir.z];
      push(p, steerVelocity(p, ...target), attrs, 1 / hz);
    },
    read: () => ({ x: p.x, y: p.y, speed: Math.hypot(p.vx, p.vy) }),
  };
}

const read = (file) =>
  csvParse(readFileSync("reports/" + file + ".csv", "utf8"), autoType);
const save = (file, rows) =>
  writeFileSync("reports/lab-" + file + ".csv", csvFormat(rows) + "\n");
save(
  "sprints",
  splits(soccerTests().valid, straight(undefined, false, cutter)),
);
save(
  "stops",
  [5.83, 6.31, 6.79, "unrestricted"].map((speed) =>
    straight(speed, false, cutter),
  ),
);
save(
  "shuttle",
  shuttle(20, undefined, cutter).map(
    ({ rep, time, overshoot, startSpeed, rest }) => ({
      rep,
      time,
      overshoot,
      startSpeed,
      rest,
    }),
  ),
);
const cases = [
  ...read("matched").filter((r) => r.variant === "run"),
  ...read("independent").map((r) => ({
    ...r,
    sport: "SkillCorner",
    degrees: r.turn,
  })),
];
if (cases.length !== 46) throw Error("Incomplete cut set");
const rows = cases.map(
  ({
    sport,
    match,
    player,
    band,
    entry,
    degrees,
    exit,
    seconds,
    pace,
    angle,
    error,
    matched,
  }) => {
    const sim = turn(freshCut({ pace, angle }, cutter));
    const delta = sim.angle - degrees;
    const angleError = Math.abs(
      sport === "SkillCorner" ? ((delta + 540) % 360) - 180 : delta,
    );
    const comparable = Math.abs(sim.entry - entry) <= 0.5 && angleError <= 15;
    const timing =
      seconds && sim.resolved ? +(sim.resolved - seconds).toFixed(1) : null;
    return {
      sport,
      match,
      player,
      band,
      pace,
      angle,
      entry,
      simEntry: sim.entry,
      degrees,
      simDegrees: sim.angle,
      exit,
      simExit: sim.exit,
      error: sim.exit - exit,
      matched: comparable,
      seconds,
      simSeconds: sim.resolved,
      timing,
      baselineError: error,
      baselineMatched: matched,
    };
  },
);
save("cuts", rows);
const ultimate = rows.filter((r) => r.sport === "Ultimate");
if (ultimate.length !== 27 || ultimate.some((r) => !/^Q2-[1-5]$/.test(r.match)))
  throw Error("Expected Ultimate development cuts");
const windows = csvParse(
  readFileSync("examples/cut-windows.csv", "utf8"),
  autoType,
).filter((r) => r.source === "Q2" && r.split === "development");
function ultimatePoints({ match, player }, i) {
  const w = windows[i];
  if (
    match !== "Q2-" + w.match_or_clip ||
    player !== w.player ||
    w.bend_frame - w.start_frame !== 15
  )
    throw Error("Cut and recording disagree");
  return passage({
    source: "2_" + w.match_or_clip,
    start: w.start_frame,
    end: w.bend_frame + 15,
  }).map((frame) => {
    const p = frame.players.find((p) => p.id === player);
    return new Vector2(p.x, p.y);
  });
}
const dfl = JSON.parse(
  readFileSync("data/reference/DFL/development.json", "utf8"),
);
const football = rows.filter((r) => r.sport === "Football");
if (
  dfl.length !== 12 ||
  football.length !== 12 ||
  ["J03WMX", "J03WN1"].some(
    (id) => dfl.filter((d) => d.match === id).length !== 6,
  )
)
  throw Error("Expected six development cuts per DFL match");
function footballPoints({ match, player, band }, i) {
  const d = dfl[i];
  if (
    d.match !== match ||
    d.player !== player ||
    d.band !== band ||
    Math.abs(d.bend_s - d.start_s - 1.5) > 1e-6
  )
    throw Error("DFL window mismatch");
  return d.reference.slice(0, 31).map(([x, y]) => new Vector2(x, y));
}
const clips = [];
function compareRoutes(cases, pointsFor) {
  const batch = cases.map((row, i) => {
    const { match, player, band, pace, angle } = row;
    const points = pointsFor(row, i);
    const observed = turn(points.map((p) => p.toArray()));
    if (
      Math.abs(observed.exit - row.exit) > 1e-8 ||
      Math.abs(observed.entry - row.entry) > 1e-8 ||
      Math.abs(observed.angle - row.degrees) > 1e-8
    )
      throw Error("Recording disagrees with scored cut");
    const heading = points[12].clone().sub(points[7]).angle();
    const origin = new Vector2();
    const reference = points.map((p) =>
      p.clone().sub(points[7]).rotateAround(origin, -heading).toArray(),
    );
    return {
      match,
      player,
      band,
      pace,
      angle,
      reference,
      paths: [],
      durations: [observed.resolved],
    };
  });
  clips.push(...batch);
  return cases.flatMap(
    (
      { match, player, band, pace, angle, entry, degrees, exit, seconds },
      index,
    ) =>
      [false, true].flatMap((hold) =>
        [false, true].map((planned) => {
          const route = planned
            ? { bend: 3, exit: direction(angle).dir }
            : undefined;
          const path = freshCut({ pace, angle, hold }, () => cutter(route));
          const sim = turn(path);
          const align = (points) =>
            points.map(([x, y]) => [x - points[7][0], y - points[7][1]]);
          if (!planned) {
            const control = freshCut({ pace, angle, hold });
            batch[index].paths.push(align(control));
            batch[index].durations.push(turn(control).resolved);
          }
          batch[index].paths.push(align(path));
          batch[index].durations.push(sim.resolved);
          const { paths, reference } = batch[index];
          const meanGap = (track) =>
            mean(track.slice(15), ([x, y], i) =>
              Math.hypot(x - reference[i + 15][0], y - reference[i + 15][1]),
            );
          const matched =
            Math.abs(sim.entry - entry) <= 0.5 &&
            Math.abs(sim.angle - degrees) <= 15;
          const timing =
            seconds && sim.resolved
              ? +(sim.resolved - seconds).toFixed(1)
              : null;
          return {
            cut: index + 1,
            match,
            player,
            band,
            pace,
            angle,
            hold,
            planned,
            entry,
            simEntry: sim.entry,
            degrees,
            simDegrees: sim.angle,
            matched,
            exit,
            simExit: sim.exit,
            error: sim.exit - exit,
            seconds,
            simSeconds: sim.resolved,
            meanGap: meanGap(paths.at(-1)),
            baselineGap: meanGap(paths[hold ? 3 : 0]),
            timing,
          };
        }),
      ),
  );
}
const routes = compareRoutes(ultimate, ultimatePoints);
const transfer = compareRoutes(football, footballPoints);
save("routes", routes);
save("football-routes", transfer);
const controls = read("matched").filter((r) => r.sport === "Football");
const summary = [];
for (const [match, byMatch] of groups(transfer, (r) => r.match)) {
  for (const [hold, both] of groups(byMatch, (r) => r.hold)) {
    const baseline = controls.filter(
      (r) => r.variant === (hold ? "maintain" : "run"),
    );
    const planned = both.filter((r) => r.planned);
    const paired = planned.filter(
      (r) => r.matched && baseline[r.cut - 1].matched,
    );
    summary.push({
      match,
      hold,
      n: planned.length,
      baselineGap: mean(planned, (r) => r.baselineGap),
      reactiveGap: mean(
        both.filter((r) => !r.planned),
        (r) => r.meanGap,
      ),
      plannedGap: mean(planned, (r) => r.meanGap),
      improved: planned.filter((r) => r.meanGap < r.baselineGap).length,
      matched: planned.filter((r) => r.matched).length,
      paired: paired.length,
      baselineMAE: mean(paired, (r) => Math.abs(baseline[r.cut - 1].error)),
      plannedMAE: mean(paired, (r) => Math.abs(r.error)),
      unresolved: planned.filter((r) => r.timing === null).length,
      exitPass: planned.filter((r) => r.matched && Math.abs(r.error) <= 0.5)
        .length,
      passed: planned.filter(
        (r) =>
          r.matched &&
          Math.abs(r.error) <= 0.5 &&
          r.timing !== null &&
          Math.abs(r.timing) <= 0.1,
      ).length,
    });
  }
}
save("transfer", summary);
writeFileSync(
  "Cuts.html",
  readFileSync("play/routes.html", "utf8").replace("CLIP_DATA", () =>
    JSON.stringify(clips, (_, v) =>
      typeof v === "number" ? +v.toFixed(4) : v,
    ),
  ),
);
for (const hold of [false, true]) {
  const baseline = read("matched").filter(
    (r) => r.sport === "Ultimate" && r.variant === (hold ? "maintain" : "run"),
  );
  const both = routes.filter(
    (r) =>
      r.hold === hold && r.planned && r.matched && baseline[r.cut - 1].matched,
  );
  console.log(
    "Baseline vs planned",
    hold,
    both.length,
    mean(both, (r) => Math.abs(baseline[r.cut - 1].error)),
    mean(both, (r) => Math.abs(r.error)),
    "planned resolved",
    routes.filter(
      (r) => r.planned && r.hold === hold && r.matched && r.timing !== null,
    ).length,
  );
}
for (const [hold, group] of groups(routes, (r) => r.hold)) {
  const pairs = groups(group, (r) => r.cut).filter(([, runs]) =>
    runs.every((r) => r.matched),
  );
  for (const [planned, runs] of groups(group, (r) => r.planned)) {
    const valid = runs.filter((r) => r.matched);
    const paired = pairs.map(([, pair]) =>
      pair.find((r) => r.planned === planned),
    );
    console.log({
      hold,
      planned,
      matched: valid.length,
      exitPass: valid.filter((r) => Math.abs(r.error) <= 0.5).length,
      paired: paired.length,
      mae: mean(paired, (r) => Math.abs(r.error)),
      timed: paired.filter((r) => r.timing !== null).length,
      all: valid.filter(
        (r) =>
          Math.abs(r.error) <= 0.5 &&
          r.timing !== null &&
          Math.abs(r.timing) <= 0.1,
      ).length,
    });
  }
}
for (const [sport, group] of groups(rows, (r) => r.sport)) {
  const valid = group.filter((r) => r.matched);
  const paired = valid.filter((r) => r.baselineMatched);
  console.log(
    sport,
    valid.length,
    "matched",
    valid.filter((r) => Math.abs(r.error) > 0.5).length,
    "speed misses",
    paired.length,
    "paired MAE",
    mean(paired, (r) => Math.abs(r.baselineError)),
    mean(paired, (r) => Math.abs(r.error)),
  );
}
