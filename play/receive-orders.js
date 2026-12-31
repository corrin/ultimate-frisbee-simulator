import { Quaternion, Vector3 } from "three";
import { openingFlight } from "./throw-order.js";
import { measuredFlight } from "./observed-flight.js";
import cameras from "../examples/pass-cameras.json" with { type: "json" };

export const clapOrder = Object.freeze({
  angle: 0, spread: 0, depth: -.25, above: "L", guide: "plate", lead: .1,
});

export function clapSignal(close, order = clapOrder) {
  const { angle, spread, depth, above, guide } = order;
  return { angle, spread, depth, above, guide, close };
}

// The coach can specify a hand orientation. Keep the opening along the
// incoming path while allowing for bank. Body +Z is the flight plate normal.
export function plateNormal(sample) {
  const normal = new Vector3(0, 0, 1).applyQuaternion(new Quaternion().fromArray(sample, 3));
  return (normal.y < 0 ? normal.negate() : normal).toArray();
}

export function receivingPlane(sample, incoming) {
  const normal = new Vector3(...plateNormal(sample));
  const plane = normal.projectOnPlane(incoming.clone().normalize()).normalize();
  if (plane.y < 0) plane.negate();
  return plane.y > 0 ? plane.toArray() : undefined;
}

export function arrivalBracket({ clip, number, releaseVideo }) {
  const film = cameras.find((p) => p.clip === clip).passes[number - 1];
  return film.arrival.map((n) => (n - (releaseVideo ?? film.release[1])) * 1001 / 30000);
}

// Before the test the coach knows the chosen throw. Aim once for its
// predicted crossing. The motor gets just a look, turn and reach request.
export function receiveOrder(plan, id, aimTime, lead, turn, bank = false) {
  const [start, end] = arrivalBracket(plan);
  if (aimTime < start || aimTime > end || lead <= 0 || aimTime < lead)
    throw Error("Reception must target the photographed arrival");
  const dt = 1 / 120;
  const { samples } = measuredFlight(openingFlight(plan), [aimTime - dt, aimTime], dt);
  if (!samples[1]) throw Error("No airborne crossing");
  const aim = new Vector3().fromArray(samples[1]);
  const velocity = aim.clone().sub(new Vector3().fromArray(samples[0])).divideScalar(dt);
  const reachAt = Math.round((aimTime - lead) / dt) * dt;
  const turnAt = turn ? Math.max(0, reachAt - 0.1) : reachAt;
  return {
    id, reachAt, turnAt, reach: aim.toArray(), incoming: velocity.toArray(),
    closeAt: Math.max(reachAt, Math.round((aimTime - clapOrder.lead) / dt) * dt),
    ...(turn && { face: [-velocity.x, -velocity.z] }),
    ...(bank && { plane: receivingPlane(samples[1], velocity), plate: plateNormal(samples[1]) }),
  };
}
