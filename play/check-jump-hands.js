import { once } from "node:events";
import { Vector3 } from "three";
import openings from "../examples/clip5-airborne.json" with { type: "json" };
import { positionFrame } from "./approach-vector.js";
import { passage } from "./recording.js";
import { openPass, readPass } from "./read-pass.js";
import { jumpOptions } from "./receiver-jump.js";
import { catchPatches, receivingPalms } from "./check-sweeps.js";

const request = positionFrame(passage({ source: "2_5", start: 23, end: 25 }), 2);
for (const hz of [120, 240]) {
  const entry = openPass(request, openings.forehand);
  entry.start.players = entry.start.players.filter((p) => p.id === 10);
  const q = await readPass(entry, {
    ...jumpOptions("firstRight", 0.8, hz),
    inspectBody: true,
    inspectSurfaces: [10],
    inspectHands: true,
  });
  const opening = q.jumps.flat().find((p) => p.opening);
  if (q.contact || q.shift || q.touch || !q.ground || !opening ||
      !q.landing.length || q.landing.some((f) => f.contact || f.shift) ||
      q.landing.at(-1).players[0].state !== "landing")
    throw Error("Incomplete O10 approach");
  const release = q.decisions.find((d) => d.delivered > opening.t && !d.action.reach);
  if (!release) throw Error("O10 never stops reaching");
  const { index, skin, joints } = q.surfaces[0].bodies[0];
  const hands = catchPatches({
    geometry: { index, attributes: skin },
    skeleton: { bones: joints.map((name) => ({ name })) },
  });
  let before;
  const bodies = q.surfaces.concat(q.landing);
  for (const [tick, frame] of bodies.entries()) {
    const point = (q.history[tick] ?? frame).landmarks.get(10);
    const step = (side) => new Vector3(...point[side]).distanceTo(new Vector3(...before[side]));
    const packet = {
      hz, tick, t: frame.t, positions: receivingPalms(hands, frame.bodies[0].position.array),
      wrist: tick ? Math.max(step("hand_L"), step("hand_R")) : 0,
      ...(tick === 0 && {
        faces: hands.map((h) => h.faces), request: 0.8,
        cue: opening.t, release: release.delivered, technique: opening.technique, hand: opening.hands,
        ...opening.opening, ground: q.ground, landing: q.landing.at(-1).t,
      }),
    };
    if (!process.stdout.write(JSON.stringify(packet) + "\n")) await once(process.stdout, "drain");
    before = point;
  }
}
