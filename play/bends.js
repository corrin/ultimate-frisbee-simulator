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
