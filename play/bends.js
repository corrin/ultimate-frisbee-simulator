import { Vector2 } from "three";
import { maxIndex } from "d3";

export function route(frames, id) {
  return frames.map((f) => {
    const p = f.players.find((p) => p.id === id);
    return new Vector2(p.x, p.y);
  });
}

// Perpendicular distance from each path's own chord separates bend from aim error.
export function bend(points) {
  const axis = points.at(-1).clone().sub(points[0]);
  if (axis.length() < 1e-6) return { offset: null, index: null };
  axis.normalize();
  const offset = points.map((p) => axis.cross(p.clone().sub(points[0])));
  const index = maxIndex(offset, Math.abs);
  return { offset: offset[index], index };
}

// Aim beyond the bend so the motor does not treat it as a stopping point.
export function bendOrder(points, x, y) {
  const { offset, index } = bend(points);
  if (Math.abs(offset) <= 0.5) return null;
  const first = points[index]
    .clone()
    .sub(points[0])
    .setLength(points[0].distanceTo(new Vector2(x, y)))
    .add(points[0]);
  return {
    index,
    targetX: Math.round(first.x * 2) / 2,
    targetZ: Math.round(first.y * 2) / 2,
  };
}

export const receiverPoints = (samples) =>
  samples.map((p) => new Vector2(p.x, p.y));
