import { createInterface } from "node:readline";
import { Vector3 } from "three";
import { DiscRuntime } from "../upstream/disc/src/sim/DiscRuntime.ts";
import {
  SOLVE_BANK_MAX,
  SOLVE_ELEV_HI,
  SOLVE_ELEV_LO,
} from "../upstream/disc/src/sim/aero/ThrowSolver.ts";
import { observeThrows, aimedPass, armMotion } from "./possession-pass.js";
import { GRIP_REVIEW } from "./grip.js";
import { launchPass } from "./handoff.js";
import { passExposures } from "./observed-flight.js";
import { standing } from "./disc.js";
import { passage } from "./recording.js";
import { scriptSlice } from "./slice.js";
import { executeSlice } from "./execute-slice.js";
import windows from "../examples/possession-windows.json" with { type: "json" };

const { receiver, release, tag } = windows.find((w) => w.clip === 5).passes[0];
const frame = release[1],
  ticks = 0.1 / standing.dt;
const frames = passage({ source: "2_5", start: 0, velocities: true });
function opening(pose, type) {
  const script = scriptSlice(frames, 0, tag, "sprint", [frame], "approach");
  const id = script.start.holder;
  if (pose === "face" || pose === "swing")
    script.events[0].stance = { faceX: 1, faceZ: 0 };
  const gesture = armMotion(id, type, frame);
  const trace = observeThrows((t, anim) => {
    if (pose === "swing" || pose === "arm") gesture(t, anim);
  });

  const { attempts, contact, shifts, cutExits } = executeSlice(script, trace);
  const { thrower, blocked } = attempts[0];
  const releaseAt = frame / 10;
  if ((blocked && blocked !== GRIP_REVIEW) || contact?.t <= releaseAt || shifts ||
      cutExits.some((e) => e.id === thrower && e.t <= releaseAt))
    throw Error("Opening pass requires review");
  // The camera probe tests an assumed airborne state without awarding
  // a release or freeing the pinned handler in the movement replay.
  const hand = trace.held[frame * ticks];
  const grip = hand.pos;
  if ((blocked && trace.grips.has(frame)) || blocked !== hand.gripFault?.kind)
    throw Error("Inconsistent grip review");
  const handler = trace.samples[frame * ticks].find((p) => p.id === thrower);
  const site = frames[tag].players.find((p) => p.id === receiver);
  const request = aimedPass(grip.clone(), site, type);

  const velocity = hand.pos
    .clone()
    .sub(trace.held[frame * ticks - 1].pos)
    .divideScalar(standing.dt);
  return {
    trace, grip, handler, request, hand, velocity,
    contactAt: contact && contact.t - releaseAt,
    cutFault: cutExits[0] && { id: cutExits[0].id, t: cutExits[0].t - releaseAt },
  };
}
const poses = ["carry", "face", "arm", "swing"];
const openings = new Map();
for (const pose of poses)
  for (const type of ["backhand", "forehand"])
    openings.set(pose + type, opening(pose, type));
console.log(
  JSON.stringify({
    tagTime: (tag - frame) / 10,
    poses,
    low: [-Math.PI, 0, SOLVE_ELEV_LO, -SOLVE_BANK_MAX],
    high: [Math.PI, 1, SOLVE_ELEV_HI, SOLVE_BANK_MAX],
  }),
);

// Free flight continues past a potential reach to test the visible arc.
// The only inputs to the motor are the grip and one release request.
for await (const line of createInterface({ input: process.stdin })) {
  const { type, action, half, pose, keepPlane, times, checkReach } =
    JSON.parse(line);
  const { trace, grip, handler, request, hand, velocity, contactAt, cutFault } = openings.get(
    pose + type,
  );
  let shot = request;
  if (action) {
    const [heading, power, angle, bank = 0] = action;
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
  const {
    exitSpeed: speed,
    normalChange,
    velocityChange,
  } = launchPass(disc, shot, { ...hand, velocity, id: handler.id }, keepPlane);
  const path = [];
  let reach;
  const inspect = ({ pos, t }) => {
    if (reach || t >= contactAt) return;
    const i = Math.round(t / standing.dt);
    const players = trace.samples[frame * ticks + i];
    const event = standing.firstReach(
      players,
      { x: pos.x, y: pos.z, height: pos.y, ground: false },
      handler,
      t,
    );
    if (event) reach = { ...event, t: i * standing.dt };
  };
  const { ground } = passExposures(
    disc.state,
    times,
    half ? standing.dt / 2 : standing.dt,
    ({ pos }) => path.push([pos.x, pos.z, -pos.y]),
    checkReach && !half ? inspect : undefined,
  );
  console.log(
    JSON.stringify({
      speed,
      spin: shot.spin,
      normalChange,
      velocityChange,
      blocked: hand.gripFault?.kind,
      grip: grip.toArray(),
      path,
      ground,
      contactAt,
      cutFault,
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
