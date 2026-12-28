import { Scene, Vector3 } from "three";
import { bakeLane } from "./athlete.js";
import { settled } from "./disc.js";
import { passage } from "./recording.js";
import play from "../examples/lane.json" with { type: "json" };

// Replay only. The matcher sees current velocity and facing. Positions score drift.
export function laneMotion() {
  const rows = [];
  bakeLane(
    new Scene(),
    new Map(),
    passage(play)[0],
    play,
    settled,
    (t, p, rig) => {
      if (p.id === play.pass.id) return;
      rows.push({
        id: p.id,
        team: p.team,
        t,
        x: p.pos.x,
        z: p.pos.z,
        vx: p.vel.x,
        vz: p.vel.z,
        facing: p.facing,
        joints: ["pelvis", "toe_L", "toe_R"].map((name) =>
          rig.bones[name].getWorldPosition(new Vector3()).toArray(),
        ),
        plant: p.foot.contact ? p.foot.planted : null,
      });
    },
  );
  return rows;
}
if (import.meta.main) process.stdout.write(JSON.stringify(laneMotion()));
