import { DISC } from "../upstream/disc/src/sim/DiscPhysics.ts";
import {
  BoxGeometry,
  CylinderGeometry,
  Mesh,
  PerspectiveCamera,
  Raycaster,
  Vector2,
  Quaternion,
  Vector3,
} from "three";
import { settled } from "./disc.js";

// The lane camera looks upfield along +x. Targets and screens use metres.
const box = new BoxGeometry(),
  round = new CylinderGeometry(0.5, 0.5, 1, 32);
function laneView(players, viewer, shape) {
  const cutter = players.find((p) => p.id === viewer);
  const eye = new Vector3(cutter.x, cutter.stature - 0.12, cutter.y);
  const camera = new PerspectiveCamera(120, 1, 0.01, 120);
  camera.position.copy(eye);
  camera.lookAt(eye.clone().add(new Vector3(1, 0, 0)));
  camera.updateMatrixWorld();
  const screens = players
    .filter((p) => p !== cutter)
    .map((p) => {
      if (!(p.radius > 0 && p.stature > 0)) throw Error("Invalid screen size");
      const mesh = new Mesh(shape === "round" ? round : box);
      mesh.position.set(p.x, p.stature / 2, p.y);
      mesh.scale.set(2 * p.radius, p.stature, 2 * p.radius);
      mesh.updateMatrixWorld();
      return { mesh, p };
    });
  function sees(target, subject) {
    const pixel = target.clone().project(camera);
    if (Math.max(Math.abs(pixel.x), Math.abs(pixel.y), Math.abs(pixel.z)) > 1)
      return false;
    const ray = new Raycaster();
    ray.setFromCamera(pixel, camera);
    ray.far = eye.distanceTo(target);
    return !ray.intersectObjects(
      screens.filter((s) => s.p !== subject).map((s) => s.mesh),
      false,
    ).length;
  }
  return { camera, sees };
}

export function cutterSight(
  players,
  disc,
  shape = "round",
  viewer = 2,
  handlerId = 7,
) {
  const { sees } = laneView(players, viewer, shape);
  const handler = players.find((p) => p.id === handlerId);
  return {
    disc: sees(new Vector3(disc.x, disc.height, disc.y)),
    jersey: [-1, 1].some((side) =>
      sees(
        new Vector3(
          handler.x,
          handler.stature - 0.3,
          handler.y + side * handler.radius,
        ),
        handler,
      ),
    ),
  };
}

// Apparent wrist separation measured in visible disc diameters.
// Projected depth and world coordinates stay in the observation adapter.
export function gripSight(
  players,
  disc,
  shape,
  wrist,
  viewer = 2,
  handlerId = 7,
) {
  const hidden = { gap: null, size: null };
  const { camera, sees } = laneView(players, viewer, shape);
  const centre = new Vector3(disc.x, disc.height, disc.y);
  if (!sees(centre)) return hidden;
  const normal = disc.normal
    ? new Vector3(...disc.normal)
    : new Vector3(0, 0, 1).applyQuaternion(new Quaternion(...disc.orientation));
  const rim = normal
    .cross(centre.clone().sub(camera.position))
    .normalize()
    .multiplyScalar(DISC.radius);
  const a = centre.clone().add(rim),
    b = centre.clone().sub(rim);
  if (!sees(a) || !sees(b)) return hidden;
  const image = (p) => {
    const { x, y } = p.clone().project(camera);
    return new Vector2(x, y);
  };
  const width = image(a).distanceTo(image(b));
  if (!(width > 0)) return hidden;
  const handler = players.find((p) => p.id === handlerId);
  const chest = new Vector3(handler.x, handler.stature - 0.3, handler.y);
  const across = chest
    .clone()
    .sub(camera.position)
    .cross(camera.up)
    .normalize()
    .multiplyScalar(handler.radius);
  const left = chest.clone().add(across),
    right = chest.clone().sub(across);
  const jersey =
    sees(left, handler) && sees(right, handler)
      ? image(left).distanceTo(image(right))
      : 0;
  return {
    gap:
      wrist && sees(wrist)
        ? image(wrist).distanceTo(image(centre)) / width
        : null,
    size: jersey > 0 ? width / jersey : null,
  };
}

export function followFlight(visual, memory, cue) {
  const wrist = memory.wrist;
  memory.wrist = visual.gap;
  const current = cue === "combined" ? visual.size : visual[cue];
  const previous = memory.last;
  memory.last = current;
  const threshold = cue === "gap" ? 1 : 0.5;
  if (
    (cue === "combined" &&
      (wrist == null || visual.gap == null || visual.gap <= wrist)) ||
    previous == null ||
    current == null ||
    current <= previous ||
    current <= threshold
  )
    return;
  return respond({ disc: true }, memory);
}

// O2's private plan is to continue upfield once the disc comes into view.
export function respond(visual, memory) {
  if (!visual.disc || memory.cut) return;
  memory.cut = true;
  return { targetX: 49, targetZ: 25.5, mode: "sprint" };
}

function defenderSight(players, shape) {
  const { camera, sees } = laneView(players, 1, shape);
  const cutter = players.find((p) => p.id === 2);
  const jersey = new Vector3(cutter.x, cutter.stature - 0.3, cutter.y);
  return { jerseyX: sees(jersey, cutter) ? jersey.project(camera).x : null };
}

// D1 watches for the marked jersey to reverse across the view.
function recover({ jerseyX }, memory) {
  if (jerseyX == null) {
    memory.last = null;
    memory.advancing = false;
    return;
  }
  const reversal = memory.advancing && jerseyX < memory.last;
  memory.advancing = memory.last != null && jerseyX > memory.last;
  memory.last = jerseyX;
  if (reversal && !memory.committed) {
    memory.committed = true;
    return { id: 1, targetX: 47, targetZ: 25.5, mode: "sprint" };
  }
}

export function reactive(
  shape,
  dt = settled.dt,
  defend = false,
  flightCue = null,
) {
  if (flightCue != null && !["gap", "size", "combined"].includes(flightCue))
    throw Error("Unknown cut cue");
  return {
    ...settled,
    dt,
    reactions() {
      const queue = [],
        log = [],
        memory = {};
      const views = [],
        defender = {},
        defense = [];
      let pending;
      return {
        log,
        defense,
        onPlant(t) {
          if (!pending || t <= pending.delivered) return;
          pending.plant = t;
          const order = pending.order;
          pending = undefined;
          return order;
        },
        sample(t, players, disc, wrist) {
          if (defend) {
            views.push({ visual: defenderSight(players, shape), captured: t });
            if (views.length > 2) {
              const observation = views.shift();
              const order = recover(observation.visual, defender);
              const row = { ...observation, delivered: t, order };
              defense.push(row);
              if (order) pending = row;
            }
          }
          const visual = flightCue
            ? gripSight(players, disc, shape, wrist)
            : cutterSight(players, disc, shape);
          queue.push({ visual, captured: t });
          if (queue.length <= 2) return;
          const sample = queue.shift();
          const order = flightCue
            ? followFlight(sample.visual, memory, flightCue)
            : respond(sample.visual, memory);
          log.push({ ...sample, delivered: t, order });
          if (order) return { ...order, id: 2 };
        },
      };
    },
  };
}
