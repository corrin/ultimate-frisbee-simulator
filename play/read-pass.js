import { Line3, Vector3 } from "three";
import { Animator } from "../upstream/disc/src/entities/Animator.ts";
import {
  createDiscState,
  discNormal,
  FIXED_DT,
  isFiniteState,
  simulate,
} from "../upstream/disc/src/sim/DiscPhysics.ts";
import { lineup } from "./disc.js";
import { laneRig, playerPose } from "./lane-rig.js";
import { openingLineup } from "./motion.js";
import { reviewContact } from "./run.js";
import {
  athleteSurface,
  fieldOfView,
  possibleTouch,
  seePass,
  sightedAim,
} from "./disc-eyes.js";
import {
  checkLeft,
  checkRight,
  followPass,
  keepRunning,
} from "./read-player.js";

const policies = {
  follow: followPass,
  left: checkLeft,
  right: checkRight,
  coast: keepRunning,
};

export function openPass({ players }, flight) {
  if (
    players.length !== 14 ||
    !players.every(
      (p) =>
        Number.isInteger(p.id) &&
        [0, 1].includes(p.team) &&
        [p.x, p.y, p.vx, p.vy].every(Number.isFinite),
    ) ||
    new Set(players.map((p) => p.id)).size !== 14 ||
    players.filter((p) => p.team === 1).length !== 7
  )
    throw Error("Incomplete 7-on-7 opening");
  const { start } = openingLineup({ players }, "stride");
  const { position, velocity, orient, omega } = flight;
  if (
    ![position, velocity, orient, omega].every(
      (a, i) =>
        Array.isArray(a) &&
        a.length === (i === 2 ? 4 : 3) &&
        a.every(Number.isFinite),
    ) ||
    Math.abs(Math.hypot(...orient) - 1) > 1e-6 ||
    position[1] <= 0
  )
    throw Error("Incomplete airborne disc");
  return { start, flight: { position, velocity, orient, omega } };
}

// Preserve the incoming movement until a decision asks for a different run.
// The motor alone has access to speed, orientation and the original eye pose.
function coast(p) {
  return {
    id: p.id,
    targetX: p.pos.x + 3 * p.vel.x,
    targetZ: p.pos.z + 3 * p.vel.z,
    mode: "sprint",
    desiredSpeed: Math.hypot(p.vel.x, p.vel.z),
    arriveRadius: 0,
  };
}

function execute(p, h, decision, { camera, visual }) {
  const { look, move, reach } = decision;
  let order = coast(p);
  if (look === "left" || look === "right") {
    const yaw = p.facing + ((look === "left" ? 1 : -1) * Math.PI * 2) / 3;
    h.gaze = new Vector3(
      p.pos.x + 10 * Math.sin(yaw),
      p.groundY + h.rig.measure.eyeY,
      p.pos.z + 10 * Math.cos(yaw),
    );
  }
  if (look === "disc") {
    const aim = sightedAim(camera, visual.disc);
    h.gaze = aim;
    if (move === "pursue")
      order = { id: p.id, mode: "sprint", targetX: aim.x, targetZ: aim.z };
    if (reach) h.reachFor(aim);
  }
  if (!reach && h.reachPos) h.releaseReach();
  return order;
}

function prepare(p, policy) {
  if (!Object.hasOwn(policies, policy)) throw Error("Unknown response");
  const rig = laneRig(p);
  const anim = new Animator({ detail: 0.65 });
  const handle = anim.add(rig, p, { id: p.id });
  return {
    handle,
    pose: (dt) => anim.update(dt),
    rig,
    surface: athleteSurface(rig.skinnedMesh),
    queue: [],
    memory: {},
    order: null,
    decide: policies[policy],
  };
}

// No scoring tracks, release schedule or receiver identity cross this boundary.
export async function readPass(
  { start, flight },
  {
    policy = "follow",
    variation,
    dt = FIXED_DT,
    duration = 1.2,
    bake = false,
    progress,
  } = {},
) {
  if (
    ![FIXED_DT, FIXED_DT / 2].includes(dt) ||
    !(duration >= 0 && duration <= 2) ||
    Math.abs(duration / dt - Math.round(duration / dt)) > 1e-6
  )
    throw Error("Invalid pass clock");
  const disc = createDiscState();
  disc.pos.fromArray(flight.position);
  disc.vel.fromArray(flight.velocity);
  disc.orient.fromArray(flight.orient);
  disc.omega.fromArray(flight.omega);
  if (!isFiniteState(disc)) throw Error("Invalid disc state");
  if (variation && !start.players.some((p) => p.id === variation.id))
    throw Error("Unknown player");
  // The first view is taken at the end of the incoming stride. Each runner
  // has a separate animator because preparation takes place in isolation.
  const players = [],
    roster = [];
  function onStride(p) {
    const runner = prepare(
      p,
      variation?.id === p.id ? variation.policy : policy,
    );
    players.push(p);
    roster.push(runner);
    return runner.pose;
  }
  const team = lineup(
    {
      ...start,
      preparation: { ...start.preparation, onStride },
    },
    true,
  );
  for (const [i, a] of roster.entries()) a.order = coast(players[i]);
  const steps = Math.round(duration / dt),
    sample = Math.round(0.05 / dt);
  const history = [],
    poses = [],
    decisions = [];
  let contact, shift, touch, ground, before;
  const previous = disc.pos.clone();
  for (let tick = 0; tick <= steps; tick++) {
    const t = tick * dt;
    for (const a of roster) {
      if (tick) a.pose(dt);
      a.rig.root.updateMatrixWorld(true);
    }
    const bodies = team.read();
    const hits = team.takeHits();
    contact ??=
      reviewContact(bodies, t, before) ??
      (hits.length ? { t, ids: [hits[0].a, hits[0].b] } : undefined);
    before = bodies;
    for (const plant of team.takePlants())
      if (plant.shift > 0) shift ??= { t, ...plant };
    if (disc.touchedGround) ground = t;
    const path = new Line3(previous, disc.pos);
    const near = players.filter((p, i) => {
      const point = path.closestPointToPoint(p.pos, true, new Vector3());
      return (
        point.distanceTo(p.pos) < 2 * p.attr.height &&
        possibleTouch(roster[i].surface(tick), previous, disc.pos)
      );
    });
    if (near.length) touch = { t, ids: near.map((p) => p.id) };
    if (tick % sample === 0 && !touch && ground === undefined) {
      const screens = roster.map((a) => a.surface(tick));
      for (const [i, a] of roster.entries()) {
        const camera = fieldOfView(a.rig);
        const visual = seePass(camera, disc, screens);
        a.queue.push({ camera, visual });
        if (a.queue.length <= 2) continue;
        const exposed = a.queue.shift();
        const audible = [];
        const choose = a.decide;
        const action = choose(exposed.visual, audible, a.memory);
        const p = players[i];
        a.order = execute(p, a.handle, action, exposed);
        decisions.push({
          id: p.id,
          captured: (tick - 2 * sample) * dt,
          delivered: t,
          visual: exposed.visual,
          audible,
          action,
        });
      }
    }
    const frame = {
      t,
      disc: disc.pos.toArray(),
      normal: discNormal(disc).toArray(),
      players: players.map((p) => ({
        id: p.id,
        team: p.team,
        x: p.pos.x,
        y: p.pos.z,
        vx: p.vel.x,
        vy: p.vel.z,
        facing: p.facing,
      })),
    };
    history.push(frame);
    if (bake)
      poses.push(
        new Map(players.map((p, i) => [p.id, playerPose(roster[i].rig, p)])),
      );
    if (progress && tick % sample === 0) await progress(t);
    if (tick === steps || touch || ground !== undefined) break;
    previous.copy(disc.pos);
    team.advance(
      roster.map((a) => a.order),
      dt,
    );
    simulate(disc, dt);
    if (!isFiniteState(disc)) throw Error("Nonfinite flight");
  }
  return {
    history,
    decisions,
    contact,
    shift,
    touch,
    ground,
    poses,
    lineup: players.map(({ id, team, attr }) => ({
      id,
      team,
      attr: { height: attr.height },
    })),
  };
}
