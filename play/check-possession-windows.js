import { readFileSync, writeFileSync } from "node:fs";
import {
  csvFormat,
  csvParse,
  autoType,
  mean,
  quantile,
  least,
  cross,
  range,
} from "d3";
import assert from "node:assert/strict";
import { Vector3, MathUtils } from "three";
import { Animator } from "../upstream/disc/src/entities/Animator.ts";
import { DiscRuntime } from "../upstream/disc/src/sim/DiscRuntime.ts";
import { solveRelease } from "../upstream/disc/src/sim/aero/ThrowSolver.ts";
import {
  powerForSpeed,
  throwDisc,
  simulate,
} from "../upstream/disc/src/sim/DiscPhysics.ts";
import {
  AIM_HEIGHT,
  makeAttributes,
  throwReleaseSpeed,
} from "../upstream/disc/src/sim/AI.ts";
import { Rng } from "../upstream/disc/src/sim/Rng.ts";
import { laneRig } from "./lane-rig.js";
import { standing } from "./disc.js";
import { passage } from "./recording.js";
import { replaySlice } from "./slice.js";
import windows from "../examples/possession-windows.json" with { type: "json" };

// Observe grips and standing reach independently of the scripted pivot timeline.
function observeThrows() {
  const anim = new Animator({ detail: 0.65 }),
    samples = [],
    grips = new Map();
  function observe(t, bodies, players, fired) {
    for (const p of bodies) {
      if (!anim.get(p.id) && p.anchored)
        anim.add(laneRig(p), p, { id: p.id, handed: -1 });
      const actor = anim.get(p.id);
      if (actor) actor.carrying = p.anchored || p.id === fired;
    }
    anim.update(t === 0 ? 0 : standing.dt);
    if (fired) {
      const from = new Vector3();
      if (!anim.discAnchor(fired, from, new Vector3()))
        throw Error("Missing release hand");
      grips.set(Math.round(t * 10), from);
    }
    samples.push(players);
  }
  return { observe, grips, samples };
}

function flight(trace, attempt, tag, target, type, frames, power) {
  const { frame, thrower, blocked } = attempt;
  if (blocked) return { result: blocked };
  const from = trace.grips.get(frame).clone();
  const aim = new Vector3(
    Math.round(target.x * 2) / 2,
    from.y,
    Math.round(target.y * 2) / 2,
  ).sub(from);
  const distance = aim.length();
  const attr = makeAttributes(new Rng(0x10c05eed), "handler");
  const speed = throwReleaseSpeed({ attr }, type, distance);
  const request = {
    from,
    aim: aim.normalize(),
    hand: "R",
    type,
    angle: 0.02,
    bank: 0,
    power: power ?? MathUtils.clamp(powerForSpeed(type, speed) * 1.02, 0.12, 1),
    spin: 0.45 + (0.55 * attr.throwPower) / 100,
  };
  const disc = new DiscRuntime();
  solveRelease(
    disc,
    request,
    Math.atan2(aim.x, aim.z),
    distance,
    AIM_HEIGHT,
    disc.wind,
  );
  const launch = disc.release(request).length();
  const direct = throwDisc(
    type,
    from,
    request.aim,
    request.power,
    request.angle,
    request.spin,
    {
      hand: request.hand,
      bank: request.bank,
      nose: request.nose,
      speed: request.speed,
    },
  );
  const fine = new DiscRuntime();
  fine.release(request);
  assert.ok(disc.state.pos.equals(trace.grips.get(frame)));
  assert.ok(disc.state.vel.equals(direct.vel));
  assert.ok(disc.state.omega.equals(direct.omega));
  assert.ok(disc.state.orient.equals(direct.orient));
  const spin = direct.omega.z;
  let stepError = 0;
  const ticks = 0.1 / standing.dt;
  const handler = trace.samples[frame * ticks].find((p) => p.id === thrower);
  let recordedGap = Infinity,
    simGap = Infinity,
    closestHeight,
    closestFrame;
  for (let i = frame * ticks + 1; i <= tag * ticks; i++) {
    disc.step(standing.dt);
    simulate(direct, standing.dt, disc.wind);
    assert.ok(disc.state.pos.equals(direct.pos));
    assert.ok(disc.state.vel.equals(direct.vel));
    fine.step(standing.dt / 2);
    fine.step(standing.dt / 2);
    stepError = Math.max(stepError, fine.state.pos.distanceTo(direct.pos));
    const { pos, touchedGround } = disc.state;
    if (i % ticks === 0) {
      const ref = frames[i / ticks].players.find((p) => p.id === target.id);
      const runner = trace.samples[i].find((p) => p.id === target.id);
      const separation = Math.hypot(pos.x - ref.x, pos.z - ref.y);
      if (separation < recordedGap) {
        recordedGap = separation;
        closestHeight = pos.y;
        closestFrame = i / ticks;
      }
      simGap = Math.min(simGap, Math.hypot(pos.x - runner.x, pos.z - runner.y));
    }
    const touch = standing.firstReach(
      trace.samples[i],
      { x: pos.x, y: pos.z, height: pos.y, ground: touchedGround },
      handler,
      disc.sinceRelease,
    );
    if (touch || i === tag * ticks)
      return {
        launch,
        spin,
        releaseHeight: from.y,
        stepError,
        recordedGap,
        closestHeight,
        closestFrame,
        simGap,
        result: touch?.kind ?? "No reach by tag",
        ids: touch?.ids?.join("/"),
        intended:
          touch?.kind === "Offensive reach" &&
          touch.ids.length === 1 &&
          touch.ids[0] === target.id,
        elapsed: disc.sinceRelease,
        offset: (i - tag * ticks) * standing.dt,
        siteError: Math.hypot(pos.x - target.x, pos.z - target.y),
      };
  }
}

const runs = [],
  throws = [],
  powers = [],
  pairs = [];
const flags = csvParse(readFileSync("reports/ufa-flags.csv", "utf8"), autoType);
for (const { clip, end, passes } of windows) {
  const frames = passage({ source: "2_" + clip, start: 0, velocities: true });
  const tags = frames.flatMap((f, i) =>
    i > 0 && i <= end && f.holder !== frames[i - 1].holder ? [i] : [],
  );
  if (
    tags.length !== passes.length ||
    passes.some(
      (p, i) => tags[i] !== p.tag || frames[p.tag].holder !== p.receiver,
    )
  )
    throw Error("Unexpected possession sequence");
  if (clip === 5) {
    for (const [first, second] of cross(range(11, 19), range(63, 68))) {
      const r = replaySlice(frames, 0, 71, 0, "history", [first, second]);
      pairs.push({
        first,
        second,
        blocked: r.attempts.some((a) => a.blocked),
        contact: r.contact?.t,
        pair: r.contact?.ids.join("/"),
        shifts: r.shifts,
        error: r.states.find((p) => p.frame === 71 && p.id === 6).positionError,
      });
    }
  }
  for (const [variant, schedule] of [
    ["tags", []],
    ["first", [passes[0].release[1]]],
    ...["early", "central", "late"].map((name, i) => [
      name,
      passes.map((p) => p.release[i]),
    ]),
    ...["sprint", "projected", "approach", "approach-sprint"].map((name) => [
      name,
      passes.map((p) => p.release[1]),
    ]),
  ]) {
    const trace = observeThrows();
    const { states, attempts, contact, shifts } = replaySlice(
      frames,
      0,
      end,
      0,
      variant.endsWith("sprint") ? "sprint" : "history",
      schedule,
      trace.observe,
      variant.startsWith("approach")
        ? "approach"
        : variant === "projected"
          ? "projected"
          : "rest",
    );
    assert.equal(states.length, 14 * (end + 1));
    assert.equal(attempts.length, schedule.length);
    assert.equal(trace.samples.length, 1 + end * (0.1 / standing.dt));
    const at = (tag, id) => states.find((s) => s.frame === tag && s.id === id);
    const receivers = passes.map(({ tag, receiver }) => at(tag, receiver));
    const gaps = receivers.map((p) => {
      const mark = least(
        frames[p.frame].players.filter((q) => q.team === 1),
        (q) => Math.hypot(p.x - q.x, p.y - q.y),
      );
      const q = at(p.frame, mark.id);
      return Math.abs(
        Math.hypot(p.x - q.x, p.y - q.y) -
          Math.hypot(p.simX - q.simX, p.simY - q.simY),
      );
    });
    runs.push({
      clip,
      variant,
      schedule: schedule.join("/"),
      samples: states.length,
      tracking: flags.some((p) => p.clip === clip && p.start <= end),
      blocked: attempts.filter((a) => a.blocked).length,
      openingPosition: mean(states.slice(0, 14), (p) => p.positionError),
      openingVelocity: mean(states.slice(0, 14), (p) => p.velocityError),
      firstVelocity: at(0, passes[0].receiver).velocityError,
      firstPosition: at(0, passes[0].receiver).positionError,
      position: mean(states, (p) => p.positionError),
      p95: quantile(states, 0.95, (p) => p.positionError),
      velocity: mean(states, (p) => p.velocityError),
      receiver: mean(receivers, (p) => p.positionError),
      gap: mean(gaps),
      contact: contact?.t,
      pair: contact?.ids.join("/"),
      shifts,
    });
    for (const [i, attempt] of attempts.entries()) {
      const p = receivers[i];
      if (variant === "approach-sprint") {
        for (const type of ["backhand", "forehand"]) {
          for (const power of [undefined, 0.12, 0.5, 1]) {
            powers.push({
              clip,
              tag: p.frame,
              receiver: p.id,
              type,
              power: power ?? "AI",
              ...flight(trace, attempt, p.frame, p, type, frames, power),
            });
          }
        }
      }
      for (const type of ["backhand", "forehand"])
        throws.push({
          clip,
          variant,
          release: attempt.frame,
          thrower: attempt.thrower,
          tag: p.frame,
          receiver: p.id,
          position: p.positionError,
          velocity: p.velocityError,
          gap: gaps[i],
          type,
          ...flight(trace, attempt, p.frame, p, type, frames),
        });
    }
  }
}
assert.equal(throws.length, 144);
assert.equal(pairs.filter((p) => p.contact !== undefined).length, 38);
const firstPass = throws.find(
  (p) =>
    p.clip === 5 &&
    p.variant === "central" &&
    p.tag === 37 &&
    p.type === "backhand",
);
assert.equal(firstPass.result, "No reach by tag");
assert.equal(firstPass.closestFrame, 21);
assert.ok(firstPass.recordedGap < 0.51 && firstPass.simGap > 4.9);
writeFileSync("reports/possession-windows.csv", csvFormat(runs) + "\n");
writeFileSync("reports/possession-flights.csv", csvFormat(throws) + "\n");
writeFileSync("reports/return-contact.csv", csvFormat(pairs) + "\n");
assert.equal(powers.length, 80);
writeFileSync("reports/pass-power.csv", csvFormat(powers) + "\n");
