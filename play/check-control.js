import { probeGrip } from "./hands.js";
import { laneSpace, control } from "./control.js";
import { capturePass, catchSeeds, contest } from "./contest.js";
import { cover } from "./run.js";
import { settled } from "./disc.js";
import { passage } from "./recording.js";
import { csvFormat } from "d3";
import { writeFileSync } from "node:fs";
import play from "../examples/lane.json" with { type: "json" };
const ref = passage(play),
  start = ref[0];
const rows = [];
const grip = !process.argv.includes("--centre");
for (const [name, plan] of Object.entries({
  opening: play,
  block: { ...play, moves: play.moves.filter((m) => m[1] !== 1) },
  tight: cover(play, 0),
  late: cover(play, 0.6),
  miss: { ...play, pass: { ...play.pass, aim: [44, 14] } },
  jump: {
    ...play,
    moves: [
      ...play.moves,
      [1.2, 2, 46.5, 25.5, "jump"],
      [1.55, 2, 46.5, 25.5, "run"],
    ],
  },
})) {
  for (const dt of [settled.dt, settled.dt / 2]) {
    for (const reversed of [false, true]) {
      const space = laneSpace();
      const initial = structuredClone(start);
      if (name === "block")
        Object.assign(
          initial.players.find((p) => p.id === 1),
          { x: 50, y: 25.8 },
        );
      if (reversed) initial.players.reverse();
      const trace = capturePass(
        initial,
        plan,
        grip ? probeGrip({ ...settled, dt }) : { ...settled, dt },
        space.sample,
      );
      const champion = contest(trace, catchSeeds(1)[0]);
      const air = trace.samples.filter(
        (s) => s.bodies.find((b) => b.id === 2).air.airborne,
      );
      for (const seconds of [0, 0.05, 0.15]) {
        const r = control(trace, seconds);
        const review =
          trace.contact?.t <= r.t ||
          trace.firstShift <= r.t ||
          space.flag?.t <= r.t ||
          r.kind === "unresolved";
        rows.push({
          name,
          review,
          eligibleHolder: !review ? r.holder : undefined,
          dt,
          reversed,
          seconds,
          champion: champion.outcome,
          ...r,
          contact: trace.contact?.t <= r.t ? trace.contact.t : undefined,
          footShift: trace.firstShift <= r.t ? trace.firstShift : undefined,
          swept: space.flag?.t <= r.t ? space.flag.t : undefined,
          takeoff: air[0]?.t,
          lastAir: air.at(-1)?.t,
        });
      }
    }
  }
}
writeFileSync(
  grip ? "reports/grip-control.csv" : "reports/control.csv",
  csvFormat(rows) + "\n",
);
