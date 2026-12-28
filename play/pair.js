import { Sim } from "../upstream/ultimate-sim/src/core/sim.js";
import {
  defaultConfig,
  FIELD,
} from "../upstream/ultimate-sim/src/core/config.js";

// Cutting Lab measures lateral x and downfield y from the corner.
const planar = (x, y, v) => ({
  x: FIELD.width / 2 + 48.77 / 2 - y,
  y: FIELD.length / 2 + x - 109.73 / 2,
  vx: -v.z,
  vy: v.x,
});
export function pairTrace({ samples, releaseTime }) {
  if (!samples.at(-1)?.disc.ground) throw Error("Incomplete flight");
  return samples.map(({ t, disc, velocity, bodies }) => {
    const player = (id) => {
      const b = bodies.find((p) => p.id === id);
      if (
        b.prone ||
        b.air.airborne ||
        b.state === "fall" ||
        b.state === "recovery"
      )
        throw Error("Standing pair only");
      return planar(b.pos.x, b.pos.z, b.vel);
    };
    return {
      cut: player(2),
      def: player(1),
      disc: {
        ...planar(disc.x, disc.y, velocity),
        z: disc.height,
        vz: velocity.y,
        t: t - releaseTime,
      },
    };
  });
}

export function pairContest(frames, seed, stride = 1, offset = 0) {
  const cfg = defaultConfig();
  cfg.seed = seed;
  cfg.stack.count = 0;
  // External control leaves jumping and diving to the script. Neither is ordered.
  cfg.control = { cutter: "pad", defender: "pad" };
  const sim = new Sim(cfg);
  sim.disc = { samples: frames.map((f) => f.disc), t0: 0 };
  sim.phase = "flight";
  sim.tipped = false;
  sim.stackTried = [];
  const attempts = [];
  let prev = frames[0];
  for (let i = 1; i < frames.length; i++) {
    if (i % stride !== offset && i !== frames.length - 1) continue;
    const f = frames[i];
    sim.prev = prev;
    sim.def = f.def;
    sim.cut = f.cut;
    sim.t = f.disc.t;
    cfg.dt = sim.t - prev.disc.t;
    const before = { ...sim.attempted };
    sim.resolveDisc();
    for (const who of ["cut", "def"])
      if (!before[who] && sim.attempted[who]) attempts.push(who);
    if (sim.outcome)
      return {
        type: sim.outcome.type,
        how: sim.outcome.how,
        attempts,
        t: sim.t,
      };
    prev = f;
  }
  throw Error("Unfinished flight");
}
