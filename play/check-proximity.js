import assert from "node:assert/strict";
import { passage } from "./recording.js";
import { openPass, readPass } from "./read-pass.js";
import { airborneRequest } from "./airborne.js";
import entries from "../examples/airborne-openings.json" with { type: "json" };
import openings from "../examples/clip5-airborne.json" with { type: "json" };
import { jumpOptions } from "./receiver-jump.js";
async function compare(label, world, options) {
  let ref;
  for (const screen of ["bounds", "full", "verify", "bounds"]) {
    const t = performance.now();
    const run = await readPass(world, { ...options, bake: true, screen });
    console.log(
      label,
      screen,
      run.history.length,
      run.decisions.length,
      run.decisions.filter((d) => d.visual.disc).length,
      Math.round(performance.now() - t),
      JSON.stringify(run.contact ?? run.shift ?? run.touch ?? run.ground),
    );
    if (ref) assert.deepEqual(ref, run);
    else ref = run;
  }
  return ref;
}
for (const [clip, pass, frame, duration, hz] of [
  [5, 1, 21, 0.5, 120],
  [5, 1, 25, 1.2, 120],
  [5, 1, 25, 1.2, 240],
  [5, 2, 68, 0.3, 240],
  [2, 4, 140, 1, 120],
  [5, 4, 121, 0.6, 120],
  [5, 1, 18, 1.9, 120],
]) {
  const start = entries.find(
    (s) => s.clip === clip && s.pass === pass && s.frame === frame,
  );
  const request = airborneRequest(
    passage({ source: "2_" + clip, start: frame - 2, end: frame }),
  );
  const world = openPass(request, start.fits.forehand.disc);
  await compare([clip, pass, frame, hz].join("/"), world, {
    policy: "left",
    duration,
    dt: 1 / hz,
  });
}
const approach = airborneRequest(
  passage({ source: "2_5", start: 23, end: 25 }),
);
for (const hz of [120, 240]) {
  const order = jumpOptions("firstRight", 0.8, hz);
  const full = await compare(
    "O10/full/" + hz,
    openPass(approach, openings.forehand),
    order,
  );
  assert.deepEqual(full.contact.ids, [8, 14]);
  assert.ok(full.decisions.length > 0 && full.contact.t < 0.8);
  assert.ok(full.decisions.every((d) => d.delivered < full.contact.t));
  const alone = openPass(approach, openings.forehand);
  alone.start.players = alone.start.players.filter((p) => p.id === 10);
  const jump = await compare("O10/solo/" + hz, alone, order);
  assert.ok(jump.jumps.some((f) => f[0].airborne));
  assert.equal(jump.landing.at(-1).players[0].state, "landing");
}
const pair = openPass(approach, openings.backhand);
pair.start.players = pair.start.players.filter((p) => [9, 10].includes(p.id));
const contested = await compare(
  "O10/D9/240",
  pair,
  jumpOptions("firstRight", 0.8, 240),
);
assert.equal(contested.contact, undefined);
assert.equal(contested.shift.kind, "Joint turn needs review");
assert.equal(contested.shift.joint, "foot_R");
assert.ok(contested.shift.angle > Math.PI / 2);
assert.equal(contested.history.length, 157);
assert.equal(contested.shift.id, 9);
const start = entries.find((s) => s.clip === 5 && s.frame === 66);
const hand = await compare(
  "O6/reach/120",
  openPass(
    airborneRequest(passage({ source: "2_5", start: 64, end: 66 })),
    start.fits.backhand.disc,
  ),
  { policy: "left", duration: 0.4 },
);
assert.equal(hand.touch, undefined);
assert.equal(hand.shift.kind, "Joint turn needs review");
assert.equal(hand.shift.joint, "shin_L");
assert.ok(hand.shift.angle > Math.PI / 2);
assert.equal(hand.shift.id, 6);
assert.equal(hand.history.length, 27);
