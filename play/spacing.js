import { least, quantile } from "d3";
import { bendOrder, receiverPoints } from "./bends.js";
import { lineup } from "./disc.js";
import { runApproach, incomingOrder } from "./receiver.js";
import { CATCH_REACH } from "./contact.js";

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function matchup(source, full = false) {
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
  const actors = [cutter, defender];
  const holder = frames[0].holder;
  if (full) {
    if (
      !holder ||
      holder === cutter.id ||
      frames.slice(0, -1).some((f) => f.holder !== holder)
    )
      throw Error("No stable pivot");
    actors.push(...end.players.filter((p) => !actors.includes(p)));
  }
  return actors.map(({ id, x, y }, i) => {
    const samples = frames.map((f) => f.players.find((p) => p.id === id));
    const targetX = Math.round(x * 2) / 2,
      targetZ = Math.round(y * 2) / 2;
    return {
      leadFrames,
      lead: source[0].players.find((p) => p.id === id),
      samples: i < 2 ? samples : [samples[0]],
      order:
        full && id === holder
          ? { id, mode: "idle" }
          : { id, mode: "run", targetX, targetZ },
      cue:
        full && id === holder
          ? null
          : bendOrder(receiverPoints(samples), targetX, targetZ),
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
  arrival = true,
) {
  if (!variants.includes(variant)) throw Error("Unknown route selection");
  const players = pair.map((r) => (leading ? r.lead : r.samples[0]));
  if (!["stop", "arrival", "native", "team", "finish"].includes(braking))
    throw Error("Invalid braking choice");
  const holder = pair.find((r) => r.order.mode === "idle")?.order.id;
  if (holder && leading)
    throw Error("Full roster requires a shared stationary start");
  // Scoring puts the receiver and nearest defender first. Motor registration
  // and intent processing must be independent of that retrospective choice.
  const byId = (a, b) => a.id - b.id;
  const runner = lineup(
    { players: [...players].sort(byId), holder },
    arrival,
    undefined,
    braking === "team" || braking === "finish"
      ? players.filter((p) => p.id !== holder).map((p) => p.id)
      : braking === "stop"
        ? players[0].id
        : undefined,
    braking === "native" ? players[0].id : undefined,
  );
  const { frames, contact, shifts, shifted } = runApproach(
    runner,
    pair
      .map(({ order, cue }, i) => ({
        order: i === 0 && sprint ? { ...order, mode: "sprint" } : order,
        through: braking === "finish",
        cue:
          variant === "turn" ||
          (i < 2 && variant === (i ? "defender" : "cutter"))
            ? cue
            : null,
      }))
      .sort((a, b) => byId(a.order, b.order)),
    leading
      ? pair
          .map((r) => incomingOrder(r.samples[0], r.lead, r.leadFrames))
          .sort(byId)
      : null,
    pair[0].leadFrames,
  );
  const tracks = players.map((p) =>
    frames.map((f) => f.find((q) => q.id === p.id)),
  );
  const point = pair[0].samples.at(-1);
  const recorded = spacing(
    pair.slice(0, 2).map((r) => r.samples),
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
    shifted,
    error: errors.at(-1),
    p95: quantile(errors, 0.95),
  };
}

// Hold the help defender's starting width until the scheduled turn.
export function holdWidth(route) {
  if (!route.cue) return route;
  return {
    ...route,
    cue: { ...route.cue, targetZ: Math.round(route.samples[0].y * 2) / 2 },
  };
}

// Clip 1: D5 runs toward lower field x past both O6 and D12.
export function crossing([cutter, mark, help]) {
  const margin = help.map((p, i) => Math.min(cutter[i].x, mark[i].x) - p.x);
  const first = margin.findIndex((d) => d > 0);
  return { clearAt: first < 0 ? null : first / 10, clearance: margin.at(-1) };
}
