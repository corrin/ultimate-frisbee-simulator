// The external script supplies only an intended pace and direction. The
// standard motor still chooses the plant, braking and achievable turn.
export function cutOrder(p, aim, face) {
  if (!Array.isArray(aim) || aim.length !== 2 || !aim.every(Number.isFinite))
    throw Error("Missing cut direction for player " + p.id);
  const [x, y] = aim;
  const pace = Math.hypot(x, y);
  if (face != null && (!Array.isArray(face) || face.length !== 2 ||
      !face.every(Number.isFinite) || !Math.hypot(...face)))
    throw Error("Invalid facing for player " + p.id);
  return {
    id: p.id,
    mode: "sprint",
    targetX: p.pos.x + x / (pace || 1),
    targetZ: p.pos.z + y / (pace || 1),
    desiredSpeed: pace,
    arriveRadius: 0,
    ...(face && { faceX: face[0], faceZ: face[1] }),
  };
}

export function defensiveForce(team, force = 0) {
  if (![-1, 0, 1].includes(force) || (force && team !== 1))
    throw Error("Invalid defensive force");
  return force;
}

export function requestTime(value, duration) {
  return Number.isFinite(value) && value >= 0 && value < duration &&
    Math.abs(value * 120 - Math.round(value * 120)) < 1e-8;
}
