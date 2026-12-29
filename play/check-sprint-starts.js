import { writeFileSync } from "node:fs";
import { csvFormat, group, greatest, mean, sum, quantile } from "d3";
import assert from "node:assert/strict";
import { passage } from "./recording.js";
import { executeSlice } from "./execute-slice.js";
import { scriptSlice, sliceState } from "./motion.js";
import { standing } from "./disc.js";

// Reproduce every available half second. A fast athlete can receive a
// longer isolated run-up. All other orders and the scoring clock agree.
const rows = [],
  changes = [],
  contacts = [];
for (let clip = 1; clip <= 20; clip++) {
  const frames = passage({ source: "2_" + clip, start: 0, velocities: true });
  const methods = ["stride", "stride3", "stride45"];
  const trials = [];
  for (let at = 0; at + 5 < frames.length; at++) {
    const run = (method) => {
      const plan = scriptSlice(
        frames,
        at,
        at + 5,
        "history",
        undefined,
        method,
      );
      const { preparation } = plan.start;
      let start, end;
      const { contact, shifts } = executeSlice(plan, {
        record(team, i) {
          if (i === at) start = sliceState(team, frames, i);
          if (i === at + 5) end = sliceState(team, frames, i);
        },
      });
      const changed = [];
      assert.equal(start.length, 14);
      for (const [j, p] of start.entries()) {
        assert.equal(p.id, end[j].id);
        const seconds =
          (preparation.playerTicks?.[p.id] ?? preparation.ticks) * standing.dt;
        assert.ok(p.positionError < 1e-8);
        const next = frames[at + 1].players.find((q) => q.id === p.id);
        const from = plan.start.players.find((q) => q.id === p.id);
        changed.push({
          clip,
          at,
          method,
          id: p.id,
          seconds,
          outside:
            from.x < 0 || from.x > 109.73 || from.y < 0 || from.y > 48.77,
          vx: p.vx,
          vy: p.vy,
          simVx: p.simVx,
          simVy: p.simVy,
          speed: Math.hypot(p.vx, p.vy),
          achieved: Math.hypot(p.simVx, p.simVy),
          startMiss: p.velocityError,
          position: p.positionError,
          motion: p.motionError,
          nextMiss: Math.hypot(
            p.x + p.simVx * 0.1 - next.x,
            p.y + p.simVy * 0.1 - next.y,
          ),
          halfPosition: end[j].positionError,
          halfVelocity: end[j].velocityError,
          halfMotion: end[j].motionError,
        });
      }
      return { clip, at, method, changed, contact, shifts };
    };
    const control = run("stride");
    const active = control.changed.some((p) => p.startMiss > 0.01);
    const results = [control, ...methods.slice(1).map(run)];
    const disputed = results.some((r) => r.contact || r.shifts);
    for (const r of results) {
      r.disputed = disputed;
      trials.push(r);
      if (!active) {
        assert.deepEqual(r.contact, control.contact);
        assert.equal(r.shifts, control.shifts);
        assert.ok(
          r.changed.every(
            (p, j) =>
              p.seconds === 1.5 &&
              p.halfPosition === control.changed[j].halfPosition,
          ),
        );
        continue;
      }
      if (r.shifts || r.contact || disputed)
        contacts.push({
          clip,
          at,
          method: r.method,
          contact: r.contact?.t,
          ids: r.contact?.ids.join("/"),
          shifts: r.shifts,
        });
      for (const [j, p] of r.changed.entries()) {
        const c = control.changed[j];
        if (c.startMiss > 0.01) {
          changes.push({ ...p, disputed });
          if (r !== control) assert.ok(p.seconds > 1.5);
        } else {
          assert.equal(p.seconds, 1.5);
          assert.equal(p.startMiss, c.startMiss);
        }
      }
    }
  }
  for (const [method, samples] of group(trials, (r) => r.method)) {
    const players = samples.flatMap((s) => s.changed);
    const clear = samples.filter((s) => !s.disputed).flatMap((s) => s.changed);
    const moving = players.filter((p) => p.seconds > 1.5);
    const worst = greatest(players, (p) => p.startMiss);
    const row = {
      clip,
      method,
      windows: samples.length,
      players: players.length,
      changed: moving.length,
      outside: moving.filter((p) => p.outside).length,
      misses: players.filter((p) => p.startMiss > 0.5).length,
      mixed: samples.filter((r) => r.changed.some((p) => p.startMiss > 0.5))
        .length,
      over: players.filter((p) => p.startMiss > 0.01).length,
      velocity: mean(players, (p) => p.startMiss),
      maximum: worst.startMiss,
      at: worst.at,
      id: worst.id,
      motion: mean(players, (p) => p.motion),
      next: mean(players, (p) => p.nextMiss),
      halfPosition: mean(players, (p) => p.halfPosition),
      halfVelocity: mean(players, (p) => p.halfVelocity),
      p95: quantile(players, 0.95, (p) => p.halfPosition),
      contacts: samples.filter((s) => s.contact).length,
      shifts: sum(samples, (s) => s.shifts),
      clear: clear.length,
      clearHalf: mean(clear, (p) => p.halfPosition),
    };
    console.log(
      clip,
      method,
      row.windows,
      row.changed,
      row.misses,
      row.halfPosition,
      row.contacts,
      row.shifts,
    );
    rows.push(row);
  }
}
assert.equal(rows.length, 60);
for (const [name, results] of [
  ["sprint-starts", rows],
  ["sprint-runners", changes],
  ["sprint-contact", contacts],
])
  writeFileSync("reports/" + name + ".csv", csvFormat(results) + "\n");
