import { readFileSync, writeFileSync } from "node:fs";
import { touchesGrass } from "./disc-volume.js";
import {
  csvFormat,
  csvParse,
  autoType,
  mean,
  quantile,
  least,
  cross,
} from "d3";
import assert from "node:assert/strict";
import { DiscRuntime } from "../upstream/disc/src/sim/DiscRuntime.ts";
import { throwDisc, simulate } from "../upstream/disc/src/sim/DiscPhysics.ts";
import { standing } from "./disc.js";
import { observeThrows, aimedPass } from "./possession-pass.js";
import { launchPass } from "./handoff.js";
import { passage } from "./recording.js";
import { replaySlice } from "./slice.js";
import windows from "../examples/possession-windows.json" with { type: "json" };

function flight(
  trace,
  attempt,
  tag,
  target,
  type,
  frames,
  power,
  keepPlane = false,
) {
  const { frame, thrower, blocked } = attempt;
  if (blocked) return { result: blocked };
  const from = trace.grips.get(frame).clone();
  const request = aimedPass(from, target, type, power);
  const disc = new DiscRuntime();
  const grip = {
    id: thrower,
    pos: trace.grips.get(frame),
    normal: trace.normals.get(frame),
  };
  const { exitSpeed: launch, normalChange } = launchPass(
    disc,
    request,
    grip,
    keepPlane,
  );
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
  launchPass(fine, request, grip, keepPlane);
  if (keepPlane) {
    const held = new DiscRuntime();
    held.hold(thrower, from, grip.normal);
    direct.orient.copy(held.state.orient);
    assert.equal(normalChange, 0);
  }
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
  for (let i = frame * ticks; i <= tag * ticks; i++) {
    if (i > frame * ticks) {
      disc.step(standing.dt);
      simulate(direct, standing.dt, disc.wind);
      fine.step(standing.dt / 2);
      fine.step(standing.dt / 2);
    }
    assert.ok(disc.state.pos.equals(direct.pos));
    assert.ok(disc.state.vel.equals(direct.vel));
    stepError = Math.max(stepError, fine.state.pos.distanceTo(direct.pos));
    const { pos } = disc.state;
    if (i % ticks === 0 && i > frame * ticks) {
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
      { x: pos.x, y: pos.z, height: pos.y, ground: touchesGrass(disc.state) },
      handler,
      disc.sinceRelease,
    );
    if (touch || i === tag * ticks)
      return {
        launch,
        normalChange,
        spin,
        releaseHeight: from.y,
        stepError,
        recordedGap: Number.isFinite(recordedGap) ? recordedGap : undefined,
        closestHeight,
        closestFrame,
        simGap: Number.isFinite(simGap) ? simGap : undefined,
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
  interrupted = [],
  transitions = [],
  throws = [],
  powers = [],
  handoffs = [],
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
    for (const [first, second] of cross(passes[0].release, passes[1].release)) {
      const r = replaySlice(frames, 0, 71, 0, "history", [first, second]);
      pairs.push({
        first,
        second,
        blocked: r.attempts.some((a) => a.blocked),
        secondBlocked: r.attempts[1].blocked,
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
      trace.releaseSupport,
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
    for (const event of trace.transitions) transitions.push({ clip, variant, ...event });
    for (const [i, attempt] of attempts.entries()) {
      if (attempt.blocked) assert.ok(!trace.grips.has(attempt.frame));
      const p = receivers[i];
      if (attempt.blocked === "Review interrupted step") {
        const { t, side, gap } = trace.interrupted.get(attempt.thrower);
        assert.ok(t < attempt.frame / 10 && !trace.grips.has(attempt.frame));
        interrupted.push({
          clip,
          variant,
          release: attempt.frame,
          thrower: attempt.thrower,
          tag: p.frame,
          at: t,
          side,
          gap,
        });
      }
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
      for (const type of ["backhand", "forehand"]) {
        const scenario = {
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
        };
        throws.push({
          ...scenario,
          ...flight(trace, attempt, p.frame, p, type, frames),
        });
        handoffs.push({
          ...scenario,
          ...flight(trace, attempt, p.frame, p, type, frames, undefined, true),
        });
      }
    }
  }
}
assert.equal(throws.length, 144);
assert.equal(handoffs.length, throws.length);
assert.equal(pairs.length, 9);
for (const row of pairs) {
  assert.equal(row.pair, "8/14");
  assert.equal(row.contact, 297 / 120);
  assert.equal(row.secondBlocked, "Review carry transition");
}
const firstPass = throws.find(
  (p) =>
    p.clip === 5 &&
    p.variant === "central" &&
    p.tag === 37 &&
    p.type === "backhand",
);
assert.equal(firstPass.result, "Hand through disc");
assert.ok([...throws, ...handoffs, ...powers].every((p) => p.launch === undefined));
writeFileSync("reports/possession-windows.csv", csvFormat(runs) + "\n");
writeFileSync("reports/carry-transitions.csv", csvFormat(transitions) + "\n");
writeFileSync("reports/interrupted-steps.csv", csvFormat(interrupted) + "\n");
writeFileSync("reports/possession-flights.csv", csvFormat(throws) + "\n");
writeFileSync("reports/possession-handoff.csv", csvFormat(handoffs) + "\n");
writeFileSync("reports/return-contact.csv", csvFormat(pairs) + "\n");
assert.equal(powers.length, 80);
writeFileSync("reports/pass-power.csv", csvFormat(powers) + "\n");
