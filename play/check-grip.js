import { csvFormat } from "d3";
import { writeFileSync } from "node:fs";
import { Vector3 } from "three";
import { Animator } from "../upstream/disc/src/entities/Animator.ts";
import { lineup } from "./disc.js";
import { seatDisc } from "./grip.js";
import { laneRig } from "./lane-rig.js";

export function standWithDisc(id, handed) {
  let player;
  const team = lineup(
    { holder: id, players: [{ id, x: 45, y: 27, team: 0 }] },
    true,
    (t, players) => { [player] = players; },
  );
  team.present(0);
  const anim = new Animator({ detail: 0.65 });
  const rig = laneRig(player);
  const actor = anim.add(rig, player, { id, handed });
  actor.carrying = true;
  anim.update(0);
  return { plate: seatDisc(anim, id), rig, height: player.attr.height };
}

// Independently pose the edge using Three's full skinning path.
export function edgeInDisc(rig, plate) {
  const mesh = rig.skinnedMesh;
  rig.root.updateMatrixWorld(true);
  return plate.userData.conflict.edge.map((v) =>
    plate.worldToLocal(mesh.localToWorld(mesh.getVertexPosition(v, new Vector3()))),
  );
}

if (import.meta.main) {
  const rows = [];
  for (let id = 1; id <= 14; id++) {
    for (const handed of [-1, 1]) {
      const { rig, plate, height } = standWithDisc(id, handed);
      const issue = plate.userData.conflict;
      const row = { id, hand: plate.parent.name, height, issue: issue?.kind };
      if (issue) {
        const [a, b] = edgeInDisc(rig, plate);
        Object.assign(row, {
          face: issue.face, from: issue.edge[0], to: issue.edge[1],
          low: a.z, high: b.z, radius: Math.max(Math.hypot(a.x, a.y), Math.hypot(b.x, b.y)),
        });
      }
      rows.push(row);
    }
  }
  writeFileSync("reports/palm.csv", csvFormat(rows) + "\n");
}
