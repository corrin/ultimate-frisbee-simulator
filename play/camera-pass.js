import { createInterface } from "node:readline";
import { Vector3 } from "three";
import { DiscRuntime } from "../upstream/disc/src/sim/DiscRuntime.ts";
import {
  SOLVE_BANK_MAX,
  SOLVE_ELEV_HI,
  SOLVE_ELEV_LO,
} from "../upstream/disc/src/sim/aero/ThrowSolver.ts";
import { observeThrows, aimedPass } from "./possession-pass.js";
import { standing } from "./disc.js";
import { passage } from "./recording.js";
import { scriptSlice } from "./slice.js";
import { executeSlice } from "./execute-slice.js";
import {
  DEFAULT_TIMING,
  chargePower,
  releaseQuality,
} from "../upstream/disc/src/input/Throw.ts";
import windows from "../examples/possession-windows.json" with { type: "json" };

const { receiver, release, tag } = windows.find((w) => w.clip === 5).passes[0];
const frame = release[1],
  ticks = 0.1 / standing.dt;
const frames = passage({ source: "2_5", start: 0, velocities: true });
function opening(pose, type) {
  const script = scriptSlice(frames, 0, tag, "sprint", [frame], "approach");
  const id = script.start.holder;
  if (pose === "face" || pose === "swing")
    for (const event of script.events) {
      if (event.pivot?.holder === id) event.stance = { faceX: 1, faceZ: 0 };
    }
  // Upper.poseThrow reaches the release key 75 ms after the swing starts.
  const swing = Math.round((frame / 10 - 0.075) / standing.dt);
  const load = swing - Math.round(0.25 / standing.dt);
  const trace = observeThrows((t, anim) => {
    if (pose !== "swing" && pose !== "arm") return;
    const tick = Math.round(t / standing.dt);
    if (tick < load || tick > swing) return;
    const h = anim.get(id),
      hold = (tick - load) * standing.dt;
    const command = {
      type,
      power: chargePower(hold, DEFAULT_TIMING),
      tilt: 0,
      aimYaw: Math.PI / 2,
    };
    if (tick < swing)
      h.setCharge({
        ...command,
        active: true,
        hold,
        targetHold: DEFAULT_TIMING.fullTime,
        maxHold: DEFAULT_TIMING.maxHold,
      });
    else
      h.release({
        ...command,
        fired: true,
        quality: releaseQuality(hold, DEFAULT_TIMING),
      });
  });
  const { attempts, contact, shifts } = executeSlice(script, trace);
  const { thrower, blocked } = attempts[0];
  if (blocked || contact || shifts) throw Error("Opening pass requires review");
  const grip = trace.grips.get(frame);
  const handler = trace.samples[frame * ticks].find((p) => p.id === thrower);
  const site = frames[tag].players.find((p) => p.id === receiver);
  const request = aimedPass(grip.clone(), site, type);
  const hand = trace.held[frame * ticks];
  if (!hand.pos.equals(grip)) throw Error("Grip mismatch");
  const velocity = hand.pos
    .clone()
    .sub(trace.held[frame * ticks - 1].pos)
    .divideScalar(standing.dt);
  return { trace, grip, handler, request, hand, velocity };
}
const poses = ["carry", "face", "arm", "swing"];
const openings = new Map();
for (const pose of poses)
  for (const type of ["backhand", "forehand"])
    openings.set(pose + type, opening(pose, type));
console.log(
  JSON.stringify({
    dt: standing.dt,
    poses,
    low: [-Math.PI, 0, SOLVE_ELEV_LO, -SOLVE_BANK_MAX],
    high: [Math.PI, 1, SOLVE_ELEV_HI, SOLVE_BANK_MAX],
  }),
);

// Free flight continues past a potential reach to test the visible arc.
// The only inputs to the motor are the grip and one release request.
for await (const line of createInterface({ input: process.stdin })) {
  const { type, action, half, pose } = JSON.parse(line);
  const { trace, grip, handler, request, hand, velocity } = openings.get(
    pose + type,
  );
  let shot = request;
  if (action) {
    const [heading, power, angle, bank] = action;
    shot = {
      from: grip.clone(),
      type,
      hand: "R",
      aim: new Vector3(Math.cos(heading), 0, Math.sin(heading)),
      power,
      angle,
      bank,
      spin: request.spin,
    };
  }
  const disc = new DiscRuntime();
  const speed = disc.release(shot).length();
  const normalChange =
    (hand.normal.angleTo(
      new Vector3(0, 0, 1).applyQuaternion(disc.state.orient),
    ) *
      180) /
    Math.PI;
  const velocityChange = velocity.distanceTo(disc.state.vel);
  const path = [];
  let ground, reach;
  const stride = half ? 2 : 1;
  for (let i = 0; i <= (tag - frame) * ticks * stride; i++) {
    const t = (i * standing.dt) / stride;
    if (i) disc.step(standing.dt / stride);
    const { pos, touchedGround } = disc.state;
    if (touchedGround) ground ??= t;
    if (i % stride) continue;
    path.push([pos.x, pos.z, -pos.y]);
    if (!reach && !touchedGround) {
      const players = trace.samples[frame * ticks + i / stride];
      const event = standing.firstReach(
        players,
        { x: pos.x, y: pos.z, height: pos.y, ground: false },
        handler,
        t,
      );
      if (event) reach = { ...event, t };
    }
  }
  console.log(
    JSON.stringify({
      speed,
      spin: shot.spin,
      normalChange,
      velocityChange,
      grip: grip.toArray(),
      path,
      ground,
      reach,
      action: [
        Math.atan2(shot.aim.z, shot.aim.x),
        shot.power,
        shot.angle,
        shot.bank,
      ],
    }),
  );
}
