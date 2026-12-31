import { MathUtils, Vector3 } from "three";
import { seatDisc, watchCarry } from "./grip.js";
import { Animator, asThrowKind } from "../upstream/disc/src/entities/Animator.ts";
import { GameSystem } from "../upstream/disc/src/sim/Game.ts";
import { laneRig } from "./lane-rig.js";
import { lineup, release, standing } from "./disc.js";

// Upper.ts places the release key 75 ms after fireRelease.
const whip = 0.075;

export function throwCues(pass, dt, steps) {
  const { type, power, tilt = 0, heading, face = heading } = pass;
  const aimYaw = Math.atan2(Math.cos(heading), Math.sin(heading));
  const direction = [Math.cos(face), Math.sin(face)];
  const windup = GameSystem.WINDUP;
  const swing = steps - Math.round(whip / dt);
  const ready = swing - Math.round(windup / dt);
  if (!Number.isInteger(steps) || ready < 1 || ![1 / 120, 1 / 240].includes(dt) ||
      !(power >= 0 && power <= 1) || !(Math.abs(tilt) <= 1) ||
      ![face, heading].every(Number.isFinite) || !["forehand", "backhand", "push"].includes(type))
    throw Error("Invalid windup request");
  const action = { type: asThrowKind(type), power, tilt, aimYaw };
  return (tick) => {
    const order = { face: direction };
    if (tick >= ready && tick < swing)
      order.charge = {
        ...action, active: true, hold: (tick - ready + 1) * dt,
        targetHold: windup, maxHold: windup * 1.6,
      };
    if (tick === swing) order.swing = { ...action, fired: true, quality: 1 };
    return order;
  };
}

export function throwMotion(
  player,
  pass,
  { side = -1, dt = standing.dt, measure } = {},
) {
  const { id } = player;
  if (pass.id !== id || ![-1, 1].includes(side))
    throw Error("Missing throwing side or wrong thrower");
  const windup = GameSystem.WINDUP;
  const coil = Math.round(windup / dt);
  const flick = Math.round(whip / dt);
  if (
    !Number.isFinite(pass.at) ||
    !(dt > 0) ||
    Math.abs(Math.round(pass.at / dt) * dt - pass.at) > 1e-10 ||
    Math.abs(coil * dt - windup) > 1e-10 ||
    Math.abs(flick * dt - whip) > 1e-10
  )
    throw Error("Throw timing must fall on the simulation clock");
  const anim = new Animator({ detail: 0.65 });
  let body, actor;
  const team = lineup({ holder: id, players: [player] }, true, (t, players) => {
    if (!actor) {
      body = players[0];
      anim.add(laneRig(body), body, { id, handed: side });
      actor = anim.get(id);
    }
    actor.carrying = body.anchored;
    anim.update(t === 0 ? 0 : dt);
  });
  team.present(0);
  const history = [],
    mounted = [];
  const carry = watchCarry(actor);
  let pivot, plate;
  const fire = Math.round(pass.at / dt);
  const ready = fire - coil;
  if (ready < 1) throw Error("No time to establish the pivot");
  for (let tick = 1; tick <= fire + flick; tick++) {
    const order = { id, mode: "idle" };
    if (tick > ready) {
      order.faceX = pass.aim[0] - body.pos.x;
      order.faceZ = pass.aim[1] - body.pos.z;
      const action = {
        type: asThrowKind(pass.type),
        power: pass.power,
        tilt: 0,
        aimYaw: Math.atan2(order.faceX, order.faceZ),
      };
      if (tick <= fire)
        actor.setCharge({
          ...action,
          active: true,
          hold: (tick - ready) * dt,
          targetHold: windup,
          maxHold: windup * 1.6,
        });
      else if (tick === fire + 1)
        actor.release({ ...action, fired: true, quality: 1 });
    }
    team.advance([order], dt);
    team.present(tick * dt);
    pivot ??= team.pivot(id);
    if (tick < ready) continue;
    measure?.((tick - fire - flick) * dt, actor.rig.bones);
    const pos = new Vector3(),
      normal = new Vector3();
    if (!anim.discAnchor(id, pos, normal)) throw Error("Missing hand");
    plate ??= seatDisc(anim, id);
    carry.observe(tick * dt, plate.getWorldPosition(new Vector3()));
    const blocked = team.releaseBlock(id, pivot) ?? carry.blocked() ?? plate.userData.conflict?.kind;
    function observe(path, pos, normal) {
      const prev = path.at(-1);
      const velocity = prev && pos.clone().sub(prev.pos).divideScalar(dt);
      const jump = prev && MathUtils.radToDeg(normal.angleTo(prev.normal));
      path.push({
        tick: tick - fire, pos, normal, velocity, jump, blocked,
        player: {
          x: body.pos.x, y: body.pos.z, facing: body.facing, vx: body.vel.x, vy: body.vel.z,
        },
      });
    }
    observe(history, pos, normal);
    observe(
      mounted,
      plate.getWorldPosition(new Vector3()),
      plate.getWorldDirection(new Vector3()),
    );
  }
  const compare = ({ pos, normal, velocity, blocked }) => ({
    blocked, ...release({ x: pos.x, height: pos.y, y: pos.z }, pass, {
      hand: side === -1 ? "R" : "L",
      grip: { id, pos, normal, velocity },
    }).handoff,
  });
  const inspect = (path) => ({
    history: path,
    coil: compare(path[coil]),
    release: compare(path.at(-1)),
  });
  return { anchor: inspect(history), mount: inspect(mounted) };
}
