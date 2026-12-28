import {
  buildRig,
  randomBodyParams,
} from "../upstream/disc/src/entities/PlayerRig.ts";
import { Rng } from "../upstream/disc/src/sim/Rng.ts";
export function laneRig(p) {
  const body = randomBodyParams(new Rng(340 + p.id));
  body.height = p.attr.height;
  return buildRig(body, { charDetail: 0.6, levels: 1 });
}
