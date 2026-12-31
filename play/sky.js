import { mean } from "d3";
import { arrivalBracket, receiveOrder } from "./receive-orders.js";

// Select a precomputed approach in the offline coach. The world receives
// only the present run, reach and jump instructions at their due ticks.
export function highPass(source, route, { jumpAt, order }, {
  aim = mean(arrivalBracket(source)), lead = 0.25, turn = false, kind, bank = false,
} = {}) {
  if (source.clip !== 2 || source.number !== 4 || source.releaseVideo !== 397 ||
      order?.id !== 9 || !["track", "crown", "hips"].includes(route))
    throw Error("Expected O9's route for the high pass");
  const plan = structuredClone(source);
  const i = plan.orders.findIndex((p) => p.id === order.id);
  if (i < 0) throw Error("Missing O9");
  if (route !== "track") plan.orders[i] = structuredClone(order);
  plan.reception = {
    ...receiveOrder(plan, order.id, aim, lead, turn, bank),
    ...(kind && { kind }),
    ...(jumpAt !== null && { jumpAt }),
  };
  return plan;
}
