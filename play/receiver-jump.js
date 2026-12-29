import { max, minIndex } from "d3";
import { scoreRead } from "./read-score.js";
import { lookOptions } from "./early-look.js";

export function jumpOptions(shoulder, at, hz) {
  if (
    !["left", "firstRight"].includes(shoulder) ||
    ![null, 0.7, 0.8, 0.9].includes(at) ||
    ![120, 240].includes(hz)
  )
    throw Error("Unknown O10 jump trial");
  return {
    ...lookOptions(shoulder),
    dt: 1 / hz,
    duration: 2,
    inspectJump: true,
    jumpRequest: (t) =>
      at !== null && Math.abs(t - at) < 1e-8 ? 10 : undefined,
  };
}

export function reviewJump(play, request, reference) {
  const id = 10,
    tag = 1.2;
  const o10 = (list) => list.find((p) => p.id === id);
  const clash = play.contact ?? play.landing.find((f) => f.contact)?.contact;
  const shifted = play.shift?.t ?? play.landing.find((f) => f.shift)?.t;
  const disputed = clash?.t ?? shifted ?? Infinity;
  const states = play.jumps.map(o10).filter((p) => p.t < disputed);
  const finish = play.landing
    .filter((f) => f.t < disputed)
    .map((f) => o10(f.players));
  const motion = [...states, ...finish];
  const up = motion.filter((p) => p.airborne);
  const recovery = up.length
    ? motion[motion.indexOf(up.at(-1)) + 1]
    : undefined;
  const through = states.filter(
    (p) =>
      p.t <= tag + 1e-8 && p.t < (play.ground ?? play.touch?.t ?? Infinity),
  );
  if (!through.length) throw Error("No clear airborne pass before the stop");
  const reached = through.at(-1);
  const closest = through[minIndex(through, (p) => p.wristGap)];
  const history = play.history.slice(0, through.length);
  const decisions = play.decisions.filter(
    (d) => d.delivered <= reached.t + 1e-8,
  );
  const { metrics } = scoreRead({ history, decisions }, reference, request);
  const tagFrame = Math.abs(reached.t - tag) < 1e-8;
  const stopped = play.history.at(-1).t;
  return {
    through: reached.t,
    takeoff: up[0]?.t,
    lastAir: up.at(-1)?.t,
    land: recovery?.t,
    landState: recovery?.state,
    afterGround: finish.length,
    airtimeSamples: up.length,
    lift: max(up, (p) => p.lift),
    airChange: max(up, (p) => Math.hypot(p.vx - up[0].vx, p.vy - up[0].vy)),
    rising: up.some((p, i) => i > 0 && p.vertical >= up[i - 1].vertical),
    spans: up.length
      ? motion.indexOf(up.at(-1)) - motion.indexOf(up[0]) + 1
      : 0,
    stopped,
    contact: clash?.t,
    contactPair: clash?.ids?.join(" "),
    reason: clash?.kind,
    shift: shifted,
    ground: play.ground,
    possibleTouch: play.touch?.t,
    who: play.touch?.ids.join(" "),
    o10Views: metrics.o10Views,
    see: metrics.o10Sight,
    pursue: metrics.o10FirstMove,
    handRequest: decisions.find((d) => d.id === id && d.action.reach)
      ?.delivered,
    firstWrist: through[0].wristGap,
    minWrist: closest.wristGap,
    closest: closest.t,
    openingMiss: metrics.requestMiss,
    path: metrics.path,
    gapError: metrics.gapError,
    tagWrist: tagFrame ? reached.wristGap : undefined,
    tagLift: tagFrame ? reached.lift : undefined,
    reachHeight: tagFrame ? reached.reach : undefined,
    discHeight: tagFrame ? metrics.discHeight : undefined,
    tagPosition: tagFrame ? metrics.o10Position : undefined,
    tagDisc: tagFrame ? metrics.o10Disc : undefined,
  };
}
