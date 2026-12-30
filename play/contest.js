import { GameSystem } from "../upstream/disc/src/sim/Game.ts";
import { EventBus, Rng } from "../upstream/disc/src/core/Ctx.ts";
import { RELEASE_REVIEW, releaseWindow, standing } from "./disc.js";
import { run } from "./run.js";
import { releaseReview } from "./handoff.js";
import { Vector3 } from "three";
import { FIELD } from "../upstream/disc/src/sim/Rules.ts";

// Stock roster slots 0–2 are handlers and 3–4 are cutters on each team.
// Positions and flight always come from the lane motor.
const ids = [7, 3, 11, 2, 4, 9, 14, 5, 6, 8, 1, 10, 13, 12];
const slot = (id) => ids.indexOf(id);
export const rosterSeed = 0x10c05eed;
export function catchSeeds(n) {
  const rng = new Rng(rosterSeed);
  return Array.from({ length: n }, () => rng.int(0, 0x7fffffff));
}

// UFATrack's long axis is x, while Game uses centred z. Preserve metres.
const point = (x, y, z) => new Vector3(48.77 / 2 - z, y, x - 109.73 / 2);
const vector = (v) => new Vector3(-v.z, v.y, v.x);

export function capturePass(start, scenario, engine = standing, samplePlayers) {
  if (
    start.holder !== 7 ||
    start.players.length !== 14 ||
    ids.some(
      (id, i) =>
        !start.players.some((p) => p.id === id && p.team === Math.floor(i / 7)),
    )
  )
    throw Error("Expected the Q2 lane roster");
  const samples = [];
  const result = run(
    start,
    scenario,
    {
      ...engine,
      firstReach: (players, disc, thrower, elapsed) =>
        disc.ground || releaseWindow(elapsed)
          ? engine.firstReach(players, disc, thrower, elapsed)
          : undefined,
    },
    { sampleFlight: (f) => samples.push(f), samplePlayers },
  );
  return {
    defense: result.defense,
    log: result.log,
    attempt: result.attempt,
    obstruction: [result.event, result.diagnosticReach].find(
      (e) => e?.kind === RELEASE_REVIEW,
    ),
    samples,
    contact: result.review ? result.event : undefined,
    impacts: result.impacts,
    firstCutExit: result.cutExits[0]?.t,
    firstShift: result.plants.find((p) => p.shift > 0)?.t,
    releaseTime: result.releaseTime,
  };
}

// Contact and planted-foot motion after a ruling belong to the next play.
export function possessionReview(trace, r, at = Infinity) {
  const until = Math.min(at, r.t ?? Infinity);
  if (trace.contact?.t <= until) return "contact";
  if (trace.firstShift <= until) return "foot shift";
  if (trace.firstCutExit <= until) return "cut impulse";
  if (r.reason === RELEASE_REVIEW && r.t <= at) return r.reason;
  if (r.t <= at && r.call) return "call";
  if (r.outcome === "unresolved" && at === Infinity) return "no ruling";
  return releaseReview(trace.attempt, until);
}

function requireAction(result) {
  if (!result.ok)
    throw Error("Rejected catch fixture: " + JSON.stringify(result));
}

// GameSystem exposes tryCatch at runtime. Isolate its private
// match state so that a stoppage cannot reposition the simulated players.
export function contest(trace, seed, { stride = 1 } = {}) {
  if (trace.obstruction)
    return {
      seed,
      t: trace.obstruction.t,
      rolls: [],
      outcome: "unresolved",
      reason: RELEASE_REVIEW,
    };
  if (trace.attempt?.blocked)
    return {
      seed,
      t: trace.attempt.t,
      rolls: [],
      outcome: "Failed release",
      holder: 7,
      reason: trace.attempt.blocked,
    };
  if (!trace.samples.length) return { seed, rolls: [], outcome: "unresolved" };
  const game = new GameSystem(),
    events = new EventBus();
  game.init({ sys: {}, rand: new Rng(rosterSeed), events });
  const { gs, discRuntime } = game;
  const first = trace.samples[0].disc;
  const origin = point(first.x, first.height, first.y);
  requireAction(gs.pull(7, origin));
  requireAction(gs.pullCaught(slot(7), origin));
  requireAction(gs.release({ playerId: slot(7), pos: origin }));
  let outcome, player, call, remedy;
  events.on("disc:caught", (e) => {
    outcome = e.outcome;
    player = ids[e.playerId];
  });
  events.on("turnover", (e) => {
    outcome = e.reason;
    player = ids[e.playerId];
  });
  events.on("call", (e) => {
    call = e.type;
    player = ids[e.callerId];
  });
  events.on("call:resolved", (e) => {
    remedy = e.outcome;
  });
  const rolls = [];
  const rng = new Rng(seed);
  let currentTime;
  game.rng = {
    next() {
      const value = rng.next();
      rolls.push({ t: currentTime, value });
      return value;
    },
  };
  let hitIndex = 0;
  let sinceAttempt = 0;
  const clockStart = Math.min(0, trace.impacts[0]?.t ?? 0);
  for (const { t, disc, velocity, bodies } of trace.samples) {
    while (hitIndex < trace.impacts.length && trace.impacts[hitIndex].t <= t) {
      const hit = trace.impacts[hitIndex++];
      gs.step(hit.t - clockStart - gs.clock);
      events.emit("player:contact", {
        a: slot(hit.a),
        b: slot(hit.b),
        impact: hit.impact,
      });
    }
    gs.step(t - clockStart - gs.clock);
    if (releaseWindow(t - trace.releaseTime) && !disc.ground) continue;
    // Keep the first eligible sample aligned across polling rates.
    if (rolls.length && ++sinceAttempt % stride !== 0 && !disc.ground) continue;
    for (const body of bodies) {
      const entry = game.roster[slot(body.id)];
      entry.loco = {
        ...body,
        id: entry.id,
        team: entry.team,
        pos: point(body.pos.x, body.pos.y, body.pos.z),
        vel: vector(body.vel),
      };
    }
    const pos = point(disc.x, disc.height, disc.y);
    if (
      Math.abs(pos.x) >= FIELD.WIDTH / 2 ||
      Math.abs(pos.z) >= FIELD.GOAL_LINE
    )
      throw Error("Interior passes only");
    discRuntime.state.pos.copy(pos);
    discRuntime.state.vel.copy(vector(velocity));
    currentTime = t;
    const resolved =
      !disc.ground &&
      !releaseWindow(t - trace.releaseTime) &&
      game.tryCatch(gs.phase);
    if (!resolved && disc.ground)
      requireAction(gs.ground(discRuntime.state.pos));
    if (resolved || disc.ground) {
      if (!outcome && !call) throw Error("Missing upstream resolution");
      return {
        seed,
        t,
        rolls,
        outcome: outcome ?? "call",
        player,
        call,
        remedy,
        phase: gs.phase,
        holder: gs.thrower == null ? null : ids[gs.thrower],
      };
    }
  }
  return { seed, rolls, outcome: "unresolved" };
}

export function differentRuling(a, b) {
  return (
    (a.call ?? a.outcome) !== (b.call ?? b.outcome) || a.holder !== b.holder
  );
}

// The flight, player samples and first eligible roll stay on the motor clock.
export function retrySensitive(trace, native) {
  return [2, 4].some((stride) =>
    differentRuling(native, contest(trace, native.seed, { stride })),
  );
}
