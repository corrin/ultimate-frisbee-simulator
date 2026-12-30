import { Vector3 } from "three";
import { openingFlight } from "./throw-order.js";
import { measuredFlight } from "./observed-flight.js";
import cameras from "../examples/pass-cameras.json" with { type: "json" };

export function arrivalBracket({ clip, number, releaseVideo }) {
  const film = cameras.find((p) => p.clip === clip).passes[number - 1];
  return film.arrival.map((n) => (n - (releaseVideo ?? film.release[1])) * 1001 / 30000);
}

// Before the test the coach knows the chosen throw. Aim once for its
// predicted crossing. The motor gets just a look, turn and reach request.
export function receiveOrder(plan, id, aimTime, lead, turn) {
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
    ...(turn && { face: [-velocity.x, -velocity.z] }),
  };
}
