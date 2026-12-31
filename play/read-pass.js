import { AttachedBindMode, Box3, Quaternion, Vector3 } from "three";
import { runningLayer } from "./receive-stride.js";
import { catchControl } from "./catch-choice.js";
import { discToHands, opposingHands } from "./catch-hands.js";
import { wristBend } from "./catch-wrists.js";
import { touchesGrass } from "./disc-volume.js";
import { airborneDisc } from "./observed-flight.js";
import { Animator } from "../upstream/disc/src/entities/Animator.ts";
import { DiscRuntime } from "../upstream/disc/src/sim/DiscRuntime.ts";
import { seatDisc, watchCarry } from "./grip.js";
import {
  discNormal,
  renderQuaternion,
  FIXED_DT,
  isFiniteState,
  simulate,
} from "../upstream/disc/src/sim/DiscPhysics.ts";
import { coast, lineup, unopposedStrides } from "./disc.js";
import { cutOrder, defensiveForce } from "./cut-orders.js";
import { laneRig, playerPose } from "./lane-rig.js";
import { leavingStance, checkView, watchPlant, watchReach } from "./pivot-step.js";
import { openingLineup } from "./motion.js";
import { reviewContact } from "./run.js";
import {
  athleteSurface,
  bodyOverlap,
  discSweep,
  fieldOfView,
  possibleTouch,
  seePass,
  sightedAim,
} from "./disc-eyes.js";
import {
  checkLeft,
  checkRight,
  firstLeft,
  firstRight,
  followPass,
  keepRunning,
} from "./read-player.js";

const policies = {
  follow: followPass,
  left: checkLeft,
  right: checkRight,
  firstLeft,
  firstRight,
  coast: keepRunning,
};

function teamStart(players) {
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
  return openingLineup({ players }, "stride3").start;
}

export function openPossession(players, holder) {
  if (!players.some((p) => p.id === holder && p.team === 0))
    throw Error("Unknown thrower");
  return { start: { ...teamStart(players), holder } };
}

export function openPass({ players }, flight) {
  const start = teamStart(players);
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

function execute(p, { handle: h, bid }, decision, { camera, visual }) {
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
    if (reach) bid.request(aim);
  }
  if (!reach) bid.release();
  return order;
}

// The disc rig's padded joint box is only a way to rule out a distant
// player. Each weighted vertex must fit within the pad of each joint
// carrying it. A nonnegative blend stays inside that same field box.
function playerPad({ skinnedMesh: mesh, measure }) {
  if (mesh.bindMode !== AttachedBindMode || mesh.morphTargetInfluences?.length)
    return;
  const pad = measure.upperArm + measure.foreArm;
  if (!Number.isFinite(pad)) return;
  const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
  const point = new Vector3(),
    offset = new Vector3();
  for (let v = 0; v < position.count; v++) {
    point.fromBufferAttribute(position, v).applyMatrix4(mesh.bindMatrix);
    let total = 0;
    for (let k = 0; k < 4; k++) {
      const weight = skinWeight.getComponent(v, k);
      if (weight === 0) continue;
      if (!(weight > 0)) return;
      total += weight;
      const joint = skinIndex.getComponent(v, k);
      offset.copy(point).applyMatrix4(mesh.skeleton.boneInverses[joint]);
      // Leave at least a centimetre for float rounding in UFA coordinates.
      if (!(offset.length() < pad - 0.01)) return;
    }
    if (Math.abs(total - 1) > 1e-6) return;
  }
  return pad;
}

export function prepareRunner(p, policy, force = 0, approach) {
  if (!Object.hasOwn(policies, policy)) throw Error("Unknown response");
  const rig = laneRig(p);
  const RunnerAnimator = approach?.Animator ?? Animator;
  const anim = new RunnerAnimator({ detail: 0.65 });
  const handle = anim.add(rig, p, { id: p.id });
  handle.marking = defensiveForce(p.team, force);
  const bid = catchControl(handle, !!approach);
  const run = approach?.(handle);
  let hands;
  return {
    handle, bid, support: watchPlant(handle), jointsSafe: watchReach(handle),
    dispose() {
      run?.dispose();
      rig.dispose();
    },
    handConflict(tick, t, measure, full = false, screen) {
      this.handGap = undefined;
      const reaching = handle.catching.active && handle.catching.w;
      if (!full && !reaching) return;
      if (bid.blocked) return { id: p.id, t, ...bid.blocked };
      hands ??= opposingHands(rig.skinnedMesh);
      const { hit, gap } = hands(() => this.surface(tick).geometry, measure && !!reaching, screen);
      this.handGap = gap;
      if (hit) return { kind: "Hands intersect", id: p.id, t, ...hit };
    },
    anchor: (position, normal) => anim.discAnchor(p.id, position, normal),
    seat: () => seatDisc(anim, p.id),
    pose: (dt) => {
      const step = leavingStance(handle);
      if (run) run.pose(anim, dt);
      else anim.update(dt);
      bid.pose(dt);
      checkView(step?.());
    },
    rig,
    bounds: new Box3(),
    pad: playerPad(rig),
    joints: rig.skeleton.bones.map(() => new Vector3()),
    surface: athleteSurface(rig.skinnedMesh),
    queue: [],
    memory: {},
    order: null,
    decide: policies[policy],
  };
}

// These are observations for the filming and handoff checks only. All
// landmarks use the rig's world coordinates in metres, with Y up.
function passLandmarks({ rig, handle, anchor }) {
  const pos = new Vector3(), normal = new Vector3();
  if (!anchor(pos, normal)) throw Error("Missing disc anchor");
  const location = (name) => rig.bones[name].getWorldPosition(new Vector3()).toArray();
  return {
    grip: pos.toArray(), normal: normal.toArray(),
    hand: handle.handed === -1 ? "R" : "L",
    ...Object.fromEntries([
      "pelvis", "head", "upperArm_L", "upperArm_R", "foreArm_L", "foreArm_R",
      "hand_L", "hand_R", "thigh_L", "thigh_R", "shin_L", "shin_R", "foot_L", "foot_R",
    ].map((name) => [name, location(name)])),
  };
}

const unitScale = new Vector3(1, 1, 1);
function runnerBounds(runner, tick, screen) {
  const { rig, joints, pad, bounds } = runner;
  if (
    screen !== "full" &&
    pad &&
    !rig.root.parent &&
    rig.root.scale.equals(unitScale) &&
    Math.abs(rig.root.quaternion.lengthSq() - 1) < 1e-6 &&
    rig.skeleton.bones.every((bone, i) => {
      joints[i].setFromMatrixPosition(bone.matrixWorld);
      return (
        bone.scale.equals(unitScale) &&
        Math.abs(bone.quaternion.lengthSq() - 1) < 1e-6
      );
    })
  ) {
    bounds.setFromPoints(joints).expandByScalar(pad);
    if (
      screen === "verify" &&
      !bounds.containsBox(runner.surface(tick).getBoundingBox(new Box3()))
    )
      throw Error("Player extends beyond the joint box");
    return;
  }
  if (screen === "verify") throw Error("Cannot verify the disc rig");
  runner.surface(tick).getBoundingBox(bounds);
}

function playerContact(roster, players, tick, t, screen) {
  for (const runner of roster) runnerBounds(runner, tick, screen);
  for (const [i, a] of roster.entries()) {
    for (let j = i + 1; j < roster.length; j++) {
      const b = roster[j];
      if (
        a.bounds.intersectsBox(b.bounds) &&
        bodyOverlap(a.surface(tick), b.surface(tick))
      )
        return {
          kind: "Body intersection",
          ids: [players[i].id, players[j].id],
          t,
        };
    }
  }
}

function jumpMotion(t, p) {
  return {
    t,
    id: p.id,
    state: p.state,
    airborne: p.air.airborne,
    lift: p.pos.y - p.groundY - p.hipHeight,
    vertical: p.vel.y,
    vx: p.vel.x,
    vy: p.vel.z,
  };
}

function jumpSurfaces(players, roster, tick, ids) {
  return ids.map((id) => {
    const i = players.findIndex((p) => p.id === id);
    if (i < 0) throw Error("Unknown player for surface review");
    const { geometry } = roster[i].surface(tick);
    const mesh = roster[i].rig.skinnedMesh;
    return {
      id,
      radius: players[i].radius,
      index: geometry.index,
      position: geometry.attributes.position.clone(),
      skin: mesh.geometry.attributes,
      joints: mesh.skeleton.bones.map((b) => b.name),
    };
  });
}

// The disc can land before the runner. Stop scoring the play at the ground.
function finishJumps(team, players, roster, ground, dt, steps, before, screen, surfaces, inspectBody) {
  const landing = [];
  let tick = Math.round(ground / dt);
  while (
    tick < steps &&
    players.some((p) => p.air.airborne || p.state === "jump")
  ) {
    team.advance([], dt);
    const t = ++tick * dt;
    for (const a of roster) {
      a.pose(dt);
      a.rig.root.updateMatrixWorld(true);
    }
    const bodies = team.read();
    const hit = team.takeHits()[0];
    const contact =
      reviewContact(bodies, t, before) ??
      (hit && { t, ids: [hit.a, hit.b] }) ??
      playerContact(roster, players, tick, t, screen);
    let shift = team.takePlants().find((p) => p.shift > 0) ?? team.takeCutExits()[0];
    for (const actor of roster) shift ??= actor.support(t) ?? actor.jointsSafe(t) ?? actor.handConflict(tick, t, false, true, screen);
    landing.push({
      t,
      players: players.map((p) => jumpMotion(t, p)),
      ...(surfaces && { bodies: jumpSurfaces(players, roster, tick, surfaces) }),
      ...(inspectBody && { landmarks: new Map(players.map((p, i) => [p.id, passLandmarks(roster[i])])) }),
      contact,
      shift,
    });
    if (contact || shift) break;
    before = bodies;
  }
  return landing;
}

// No scoring tracks, release schedule or receiver identity cross this boundary.
export async function readPass(world, options = {}) {
  return runAirborne(world, options, false);
}

// Reference runs retain the first invalid pose so that the cause can be
// examined even when an ordinary play must end before the reach.
export function traceCutReference(world, options) {
  if (!options?.cuts || options.inspectHands || options.trial?.station ||
      (options.catchRun && (world.start.players.length !== 1 || !options.receive)))
    throw Error("A reference requires recorded cuts or an isolated receiving approach");
  return runAirborne(world, options, true);
}

async function runAirborne(world, options, reference) {
  const catchRun = options.catchRun ?? (options.cuts ? undefined : "gather");
  if (catchRun === undefined) return playFlight(world, options, undefined, reference);
  if (options.windup || options.trial?.station)
    throw Error("A running reception requires a free disc");
  const runners = [];
  const build = await runningLayer(catchRun, runners);
  try {
    return await playFlight(world, options, build, reference);
  } finally {
    for (const layer of runners) layer.dispose();
  }
}

async function playFlight(
  { start, flight },
  {
    policy = "follow",
    variation,
    dt = FIXED_DT,
    duration = 1.2,
    bake = false,
    cuts,
    windup,
    receive,
    jumpRequest,
    inspectJump = false,
    inspectHands = false,
    inspectSurfaces,
    finalSurfaceOnly = false,
    inspectBody = false,
    screen = "bounds",
    trial,
    progress,
  } = {},
  approach,
  reference = false,
) {
  if (!["bounds", "verify", "full"].includes(screen))
    throw Error("Unknown player surface check");
  if (
    ![FIXED_DT, FIXED_DT / 2].includes(dt) ||
    !(duration >= 0 && duration <= (cuts ? 3 : 2)) ||
    Math.abs(duration / dt - Math.round(duration / dt)) > 1e-6
  )
    throw Error("Invalid pass clock");
  if (cuts && (variation || jumpRequest || typeof cuts !== "function"))
    throw Error("A ground cut rehearsal requires one script for the whole team");
  if (receive && (!cuts || typeof receive !== "function"))
    throw Error("Scripted reception requires the external coach");
  if (windup && (!cuts || start.holder == null || flight || receive))
    throw Error("A windup requires an exclusive possession");
  const station = trial?.station === true;
  if (trial && (!cuts || windup || variation || jumpRequest ||
      typeof trial.review !== "function" || typeof trial.individual !== "boolean" ||
      (trial.rim && (!receive || (!station && !trial.individual))) ||
      (station ? !trial.rim || trial.individual || start.players.length !== 1 || start.players[0].id !== 9
        : start.players.length !== 14) || start.holder != null))
    throw Error("A moving comparison requires fourteen scripted runners or the O9 receiving station");
  const held = windup ? new DiscRuntime() : undefined;
  const disc = held ? held.state : airborneDisc(flight);
  if (variation && !start.players.some((p) => p.id === variation.id))
    throw Error("Unknown player");
  // The first view is taken at the end of the incoming stride. Each runner
  // has a separate animator because preparation takes place in isolation.
  const players = [],
    roster = [];
  function onStride(p) {
    const runner = prepareRunner(
      p,
      variation?.id === p.id ? variation.policy : policy,
      start.preparation.forces?.get(p.id),
      approach,
    );
    players.push(p);
    roster.push(runner);
    // A pivot rehearsal starts in possession. Seat the plate only after the
    // carrier's arm has gone through the same incoming stride as the legs.
    if (held && p.id === start.holder) runner.handle.carrying = true;
    return runner.pose;
  }
  const createTeam = trial?.individual ? unopposedStrides : lineup;
  const team = createTeam(
    {
      ...start,
      preparation: { ...start.preparation, onStride },
    },
    true,
  );
  for (const [i, a] of roster.entries()) a.order = coast(players[i]);
  const handler = held && roster[players.findIndex((p) => p.id === start.holder)];
  const plate = handler?.seat();
  const carry = handler && watchCarry(handler.handle);
  let pivot, carryFault;
  const screens =
    screen === "full" ? roster.map(({ surface }) => ({ surface })) : roster;
  const steps = Math.round(duration / dt),
    sample = Math.round(0.05 / dt);
  const history = [],
    surfaces = [],
    poses = [],
    jumps = [],
    decisions = [];
  const wrist = new Vector3();
  let contact, shift, touch, ground, before, handFault, supportFault, turnFault;
  const observeRim = inspectHands && trial?.station && discToHands(roster[0].rig.skinnedMesh);
  const capsules = [];
  const previous = disc.pos.clone();
  for (let tick = 0; tick <= steps; tick++) {
    const t = tick * dt;
    for (const a of roster) {
      if (tick) a.pose(dt);
      a.rig.root.updateMatrixWorld(true);
    }
    if (held) {
      pivot ??= team.pivot(start.holder);
      held.hold(start.holder, plate.getWorldPosition(new Vector3()),
        plate.getWorldDirection(new Vector3()));
      carryFault = carry.observe(t, disc.pos);
      if (!tick) previous.copy(disc.pos);
    }
    const bodies = team.read();
    const hits = team.takeHits();
    const circle = reviewContact(bodies, t, before);
    contact ??=
      (trial?.individual ? undefined : circle) ??
      (hits.length ? { t, ids: [hits[0].a, hits[0].b] } : undefined) ??
      playerContact(roster, players, tick, t, screen);
    for (const actor of roster) {
      const slip = actor.support(t);
      if (slip) {
        if ((reference && !approach) || trial?.individual) supportFault ??= slip;
        else shift ??= slip;
      }
      const turn = actor.jointsSafe(t);
      if (turn) {
        if (reference || trial?.individual) turnFault ??= turn;
        else shift ??= turn;
      }
      const fault = actor.handConflict(tick, t, inspectHands, !handFault, screen);
      if (!fault) continue;
      if (reference && !(actor.handle.catching.active && actor.handle.catching.w)) handFault ??= fault;
      else shift ??= fault;
    }
    if (trial) {
      const result = await trial.review({ roster, bodies, tick, t, disc, circle });
      if (result?.tick !== tick || result.pairs !== (station ? 1 : 105) || !Array.isArray(result.warnings) ||
          (trial.rim && result.rim !== true))
        throw Error("Incomplete moving-surface review");
      for (const { ids } of result.warnings) {
        if (ids.length < 1 || ids.length > 2 || new Set(ids).size !== ids.length ||
            ids.some((id) => !bodies.some((p) => p.id === id)))
          throw Error("Invalid contact participants");
        if (ids.length === 1) touch ??= { t, ids };
        else contact ??= { t, ids, kind: "Moving surfaces" };
      }
    }
    before = bodies;
    for (const plant of team.takePlants())
      if (plant.shift > 0) shift ??= { t, ...plant };
    for (const exit of team.takeCutExits()) shift ??= { t, ...exit };
    if (touchesGrass(disc)) ground = t;
    if (!contact && !shift && ground === undefined) {
      const sweep = discSweep(previous, disc.pos);
      const near = players.filter(
        (p, i) =>
          (!held || p.id !== start.holder) &&
          (!screens[i].bounds || sweep.intersectsBox(screens[i].bounds)) &&
          possibleTouch(roster[i].surface(tick), previous, disc.pos),
      );
      if (near.length) {
        const event = { t, ids: near.map((p) => p.id) };
        // The offline rim trial sweeps the actual plate against every
        // body. Keep sphere warnings, including the thrower's forearm at
        // release, separate from the moving-surface verdict.
        if (trial?.rim) capsules.push(event);
        else touch = event;
      }
    }
    const stopped = contact || shift || touch || ground !== undefined;
    if (cuts && !stopped && tick < steps) {
      const due = cuts(tick);
      if (due.size !== players.length) throw Error("Incomplete cut rehearsal");
      for (const [i, p] of players.entries()) {
        const { aim, face } = due.get(p.id);
        roster[i].order = cutOrder(p, aim, face);
      }
      if (windup) {
        const action = windup(tick);
        if (action.face) [handler.order.faceX, handler.order.faceZ] = action.face;
        if (action.charge) handler.handle.setCharge(action.charge);
        if (action.swing) handler.handle.release(action.swing);
      }
      const cue = receive?.(tick);
      if (cue) {
        const actor = roster[players.findIndex((p) => p.id === cue.id)];
        if (!actor) throw Error("Missing receiver");
        if (cue.face) [actor.order.faceX, actor.order.faceZ] = cue.face;
        if (cue.jump) actor.order.action = { kind: "jump" };
        if (cue.reach) {
          if (cue.target !== undefined &&
              (trial || !inspectHands || players.length !== 1 || cue.id !== (cue.target === "close" ? 6 : 9)))
            throw Error("Hand targets outside the receiving drill");
          const aim = new Vector3(...cue.reach);
          actor.handle.gaze = aim;
          for (const plane of [cue.plane, cue.plate])
            if (plane !== undefined && (!Array.isArray(plane) || plane.length !== 3 ||
                !plane.every(Number.isFinite))) throw Error("Invalid grip plane");
          actor.bid.request(aim, new Vector3(...cue.incoming), cue.kind, cue.target,
            cue.plane && new Vector3(...cue.plane), cue.grip, cue.plate && new Vector3(...cue.plate), cue.clap);
        }
      }
    }
    if (!cuts && tick % sample === 0 && !stopped) {
      for (const [i, a] of roster.entries()) {
        const camera = fieldOfView(a.rig);
        const visual = seePass(camera, disc, screens, tick);
        a.queue.push({ camera, visual });
        if (a.queue.length <= 2) continue;
        const exposed = a.queue.shift();
        const audible = [];
        const choose = a.decide;
        const action = choose(exposed.visual, audible, a.memory);
        const p = players[i];
        a.order = execute(p, a, action, exposed);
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
    const supportIssue = held && (team.releaseBlock(start.holder, pivot) ?? carry.blocked());
    const frame = {
      t,
      disc: disc.pos.toArray(),
      ...(held && {
        held: start.holder, pivot, supportIssue,
        gripFault: plate.userData.conflict, blocked: supportIssue ?? plate.userData.conflict?.kind,
        ...(carryFault && { carryFault }),
        mount: plate.getWorldQuaternion(new Quaternion()).toArray(),
      }),
      ...(cuts && !held && {
        discVelocity: disc.vel.toArray(),
        orientation: disc.orient.toArray(),
        omega: disc.omega.toArray(),
      }),
      normal: discNormal(disc).toArray(),
      rim: renderQuaternion(disc).toArray(),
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
    if (inspectBody) {
      frame.landmarks = new Map(players.map((p, i) => [p.id, passLandmarks(roster[i])]));
      if (held) {
        const { feet, loco } = handler.handle;
        frame.support = {
          pivot: feet.pivotOn ? (feet.pivot === 1 ? "L" : "R") : null,
          left: feet.L.contact, right: feet.R.contact,
          foot: loco.foot.contact ? loco.foot.pos.toArray() : null,
        };
      }
    }
    if (inspectSurfaces && (!finalSurfaceOnly || stopped || tick === steps)) {
      surfaces.push({
        t,
        disc: disc.orient.clone(),
        bodies: jumpSurfaces(players, roster, tick, inspectSurfaces),
      });
    }
    if (inspectJump)
      jumps.push(
        players.map((p, i) => {
          const { rig: { bones }, handle: { catching } } = roster[i];
          const left = bones.hand_L
            .getWorldPosition(wrist)
            .distanceTo(disc.pos);
          const right = bones.hand_R
            .getWorldPosition(wrist)
            .distanceTo(disc.pos);
          return {
            ...jumpMotion(t, p),
            ...(observeRim && { toDisc: observeRim(roster[i].surface(tick).geometry, frame) }),
            ...(inspectHands && { palms: ["L", "R"].map((side) => ({
              bend: wristBend(roster[i].rig, side),
              middle: bones["middle03_" + side].getWorldPosition(new Vector3()).toArray(),
            })) }),
            ...(catching.active && {
              technique: catching.kind,
              opening: roster[i].bid.opening,
              handGap: roster[i].handGap,
              hands: ["rim", "trail"].includes(catching.kind) ? catching.hand === 1 ? "L" : "R" : "both",
            }),
            reach: bodies[i].reach,
            wristGap: Math.min(left, right),
          };
        }),
      );
    if (bake)
      poses.push(
        new Map(players.map((p, i) => [p.id, playerPose(roster[i].rig, p)])),
      );
    if (progress && tick % sample === 0) await progress(t);
    if (tick === steps || stopped) break;
    previous.copy(disc.pos);
    const jumper = jumpRequest?.(t);
    if (jumper !== undefined && !players.some((p) => p.id === jumper))
      throw Error("Unknown jumper");
    team.advance(
      roster.map(({ order }) =>
        order.id === jumper ? { ...order, action: { kind: "jump" } } : order,
      ),
      dt,
    );
    if (!held) simulate(disc, dt);
    if (!isFiniteState(disc)) throw Error("Nonfinite flight");
  }
  return {
    history,
    ...(reference && { reference: true, handFault }),
    ...(supportFault && { supportFault }),
    ...(turnFault && { turnFault }),
    ...(trial && { trial: trial.rim ? "rim" : trial.individual ? "surface" : "circles" }),
    ...(trial?.rim && { capsules }),
    surfaces,
    decisions,
    contact,
    shift,
    touch,
    ground,
    poses,
    jumps,
    landing:
      inspectJump && !trial && ground !== undefined && !contact && !shift
        ? finishJumps(team, players, roster, ground, dt, steps, before, screen,
            finalSurfaceOnly ? undefined : inspectSurfaces, inspectBody)
        : [],
    lineup: players.map(({ id, team, attr }) => ({
      id,
      team,
      attr: { height: attr.height },
    })),
  };
}
