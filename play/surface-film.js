import { Quaternion, Vector3 } from "three";

export function groundReview(turf, through, hz) {
  const last = Math.floor(through * hz + 1e-9);
  if (!Number.isInteger(last) || last < 0 || last >= turf.length || ![120, 240].includes(hz))
    throw Error("Unreviewed high pass clock");
  const below = new Set(), crossed = new Set();
  let firstCross = null, wrist = null;
  let worst = null, lowest = 0;
  for (let tick = 0; tick <= last; tick++) {
    if (turf[tick].length !== 14) throw Error("Missing player in the ground review");
    for (const [i, shoe] of turf[tick].entries()) {
      const { low, id, stepL, stepR } = shoe;
      if (id !== i + 1 || ![low, stepL, stepR].every(Number.isFinite) ||
          Math.min(stepL, stepR) < 0 || (!tick && (stepL || stepR)))
        throw Error("Missing shoe in the ground review");
      const { crossing, wristL, wristR } = shoe;
      if (![wristL, wristR].every(Number.isFinite) || Math.min(wristL, wristR) < 0 ||
          (!tick && (wristL || wristR)) ||
          (crossing !== null && (!crossing?.left?.endsWith("_L") || !crossing?.right?.endsWith("_R") ||
            ![crossing.faceL, crossing.faceR].every((f) => Number.isInteger(f) && f >= 0))))
        throw Error("Missing hand in the reception review");
      if (crossing) {
        crossed.add(id);
        firstCross ??= { id, tick, ...crossing };
      }
      const reach = Math.max(wristL, wristR);
      if (!wrist || reach > wrist.step) wrist = { id, tick, step: reach, side: wristL >= wristR ? "L" : "R" };
      if (low < 0) below.add(id);
      lowest = Math.min(lowest, low);
      const step = Math.max(stepL, stepR);
      if (!worst || step > worst.step) worst = { id, tick, step, side: stepL >= stepR ? "L" : "R" };
    }
  }
  return { below: below.size, lowest, worst, crossed: crossed.size, firstCross, wrist,
    status: below.size ? "Review ground support" : "Unverified" };
}

export async function readFilm(data) {
  const packed = await fetch("data:application/gzip;base64," + data);
  return new Response(packed.body.pipeThrough(new DecompressionStream("gzip"))).json();
}

export function fieldRunner({ pos, hip, rotation, joints }) {
  const bytes = Uint8Array.from(atob(joints), (c) => c.charCodeAt(0));
  const rotations = new Float32Array(bytes.buffer);
  const root = new Quaternion().fromArray(rotation);
  if (!rotations.length || rotations.length % 4 || !rotations.every(Number.isFinite) ||
      ![...pos, ...hip, ...rotation].every(Number.isFinite) || Math.abs(root.lengthSq() - 1) > 1e-6)
    throw Error("Incomplete reception pose");
  return {
    pos: new Vector3().fromArray(pos), hip: new Vector3().fromArray(hip),
    rotation: root, rotations,
  };
}

// Only the observer reads the checked frames. The athlete and the throw
// scripts have no access to the camera archive.
export async function surfaceFilm(data, method, hz) {
  const film = await readFilm(data);
  if (film.hz !== hz || ![120, 240].includes(hz) || !Object.hasOwn(film.cuts, method) ||
      film.lineup.length !== 14 || film.lineup.some((p, i) => p.id !== i + 1))
    throw Error("Unknown contact replay");
  const { steps, flight, ...event } = film.cuts[method];
  if (event.trial === "rim") {
    if (!event.capsules?.length || event.touch?.ids?.join() !== "9" ||
        !Number.isFinite(event.touch.t) || event.touch.t !== steps.at(-1)?.jump?.t ||
        event.capsules.at(-1).ids.join() !== "9" ||
        event.capsules.some((p, i) =>
          (p.ids.join() !== "9" && !(method === "pincer-feet" && p.ids.join() === "12" &&
            Math.round(p.t * hz) === i)) || !Number.isFinite(p.t) ||
          p.t !== steps[Math.round(p.t * hz)]?.jump?.t || (i && p.t <= event.capsules[i - 1].t)) ||
        (flight ? flight.length !== steps.length : Object.keys(film.cuts).length !== 1))
      throw Error("Incomplete O9 rim evidence");
  } else if (event.trial !== "surface" || flight || event.capsules)
    throw Error("Mismatched disc in contact replay");
  if (!steps.length || steps.length > film.field.length) throw Error("Missing reception frames");
  const poses = [], jumps = [], turf = [];
  let jointCount;
  const history = steps.map(({ receiver, jump }, tick) => {
    const { others } = film.field[tick];
    const disc = flight ? flight[tick] : film.field[tick].disc;
    const shirts = [...others, receiver].sort((a, b) => a.player.id - b.player.id);
    if (shirts.length !== 14 || shirts.some((s, i) =>
      s.player.id !== i + 1 || s.turf.id !== s.player.id || s.player.team !== film.lineup[i].team ||
      s.turf.stepL < 0 || s.turf.stepR < 0 ||
      ![s.turf.ankle, s.turf.low, s.turf.stepL, s.turf.stepR, ...s.pos, ...s.rotation, ...s.hip, ...s.head].every(Number.isFinite)) ||
        disc?.disc?.length !== 3 || disc?.rim?.length !== 4 ||
        ![...disc.disc, ...disc.rim].every(Number.isFinite) ||
        !Number.isFinite(disc.t) || Math.abs(disc.t * hz - tick) > 1e-9 ||
        receiver.player.id !== 9 || jump.id !== 9 || jump.t !== disc.t)
      throw Error("Incomplete reception lineup");
    jumps.push([jump]);
    turf.push(shirts.map((s) => s.turf));
    poses.push(new Map(shirts.map(({ player, pos, hip, rotation, joints }) => {
      const pose = fieldRunner({ pos, hip, rotation, joints });
      jointCount ??= pose.rotations.length;
      if (pose.rotations.length !== jointCount) throw Error("Incomplete reception pose");
      return [player.id, pose];
    })));
    return {
      ...disc, players: shirts.map((s) => s.player),
      landmarks: new Map(shirts.map(({ player, head }) => [player.id, { head }])),
    };
  });
  return { ...event, history, lineup: film.lineup, poses, jumps, turf };
}
