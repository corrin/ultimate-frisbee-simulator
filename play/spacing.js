import { least, quantile } from "d3";
import { bendOrder, receiverPoints } from "./bends.js";
import { lineup } from "./disc.js";
import { runApproach, incomingOrder } from "./receiver.js";
import { CATCH_REACH } from "./contact.js";

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function matchup(source) {
  const leadFrames = source.length - 19;
  if (![5, 15].includes(leadFrames))
    throw Error("Expected a half-second or 1.5 second approach");
  const frames = source.slice(leadFrames);
  const end = frames.at(-1);
  const cutter = end.players.find((p) => p.id === end.holder);
  const defender = least(
    end.players.filter((p) => p.team === 1),
    (p) => distance(p, cutter),
  );
  return [cutter, defender].map(({ id, x, y }) => {
    const samples = frames.map((f) => f.players.find((p) => p.id === id));
    const targetX = Math.round(x * 2) / 2,
      targetZ = Math.round(y * 2) / 2;
    return {
      leadFrames,
      lead: source[0].players.find((p) => p.id === id),
      samples,
      order: { id, mode: "run", targetX, targetZ },
      cue: bendOrder(receiverPoints(samples), targetX, targetZ),
    };
  });
}

export function spacing([off, def], point) {
  const gaps = off.map((p, i) => distance(p, def[i]));
  function entry(track) {
    const i = track.findIndex((p) => distance(point, p) <= CATCH_REACH);
    return i < 0 ? null : i / 10;
  }
  return { gap: gaps.at(-1), gaps, cutter: entry(off), defender: entry(def) };
}

export const variants = ["direct", "turn", "cutter", "defender"];
export function playMatchup(
  pair,
  variant,
  leading = false,
  sprint = false,
  braking = "stop",
) {
  if (!variants.includes(variant)) throw Error("Unknown route selection");
  const players = pair.map((r) => (leading ? r.lead : r.samples[0]));
  if (!["stop", "arrival", "native"].includes(braking))
    throw Error("Invalid braking choice");
  const runner = lineup(
    { players },
    true,
    undefined,
    braking === "stop" ? players[0].id : undefined,
    braking === "native" ? players[0].id : undefined,
  );
  const { frames, contact, shifts } = runApproach(
    runner,
    pair.map(({ order, cue }, i) => ({
      order: i === 0 && sprint ? { ...order, mode: "sprint" } : order,
      cue:
        variant === "turn" || variant === (i ? "defender" : "cutter")
          ? cue
          : null,
    })),
    leading
      ? pair.map((r) => incomingOrder(r.samples[0], r.lead, r.leadFrames))
      : null,
    pair[0].leadFrames,
  );
  const tracks = players.map((p) =>
    frames.map((f) => f.find((q) => q.id === p.id)),
  );
  const point = pair[0].samples.at(-1);
  const recorded = spacing(
    pair.map((r) => r.samples),
    point,
  );
  const simulated = spacing(tracks, point);
  const errors = simulated.gaps.map((g, i) => Math.abs(g - recorded.gaps[i]));
  return {
    recorded,
    simulated,
    tracks,
    contact,
    shifts,
    error: errors.at(-1),
    p95: quantile(errors, 0.95),
  };
}
