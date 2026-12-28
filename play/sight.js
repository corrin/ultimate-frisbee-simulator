import {
  BoxGeometry,
  CylinderGeometry,
  Mesh,
  PerspectiveCamera,
  Raycaster,
  Vector3,
} from "three";
import { settled } from "./disc.js";

// The lane camera looks upfield along +x. Targets and screens use metres.
const box = new BoxGeometry(),
  round = new CylinderGeometry(0.5, 0.5, 1, 32);
export function cutterSight(players, disc, shape = "round") {
  const cutter = players.find((p) => p.id === 2);
  const handler = players.find((p) => p.id === 7);
  const eye = new Vector3(cutter.x, cutter.stature - 0.12, cutter.y);
  const camera = new PerspectiveCamera(120, 1, 0.01, 120);
  camera.position.copy(eye);
  camera.lookAt(eye.clone().add(new Vector3(1, 0, 0)));
  camera.updateMatrixWorld();
  const screens = players
    .filter((p) => p !== cutter)
    .map((p) => {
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

// O2's private plan is to continue upfield once the disc comes into view.
export function respond(visual, memory) {
  if (!visual.disc || memory.cut) return;
  memory.cut = true;
  return { targetX: 49, targetZ: 25.5, mode: "sprint" };
}

export function reactive(shape, dt = settled.dt) {
  return {
    ...settled,
    dt,
    reactions() {
      const queue = [],
        log = [],
        memory = {};
      return {
        log,
        sample(t, players, disc) {
          const visual = cutterSight(players, disc, shape);
          queue.push({ visual, captured: t });
          if (queue.length <= 2) return;
          const sample = queue.shift();
          const order = respond(sample.visual, memory);
          log.push({ ...sample, delivered: t, order });
          if (order) return { ...order, id: 2 };
        },
      };
    },
  };
}
