import { autoType, csvFormat, csvParse, min, quantile } from "d3";
import { readFileSync, writeFileSync } from "node:fs";
import { MathUtils, Vector2 } from "three";
import { CATCH_REACH } from "./contact.js";
import { lineup } from "./disc.js";
import { incomingOrder, runApproach } from "./receiver.js";
import { passage } from "./recording.js";
import { matchup } from "./spacing.js";

// Compare the last half second before scoring at the same 10 Hz in both traces.
function approach(from, to) {
  const displacement = new Vector2(to.x - from.x, to.y - from.y);
  return {
    speed: 2 * displacement.length(),
    heading: displacement.lengthSq()
      ? MathUtils.radToDeg(displacement.angle())
      : null,
  };
}

export function approaches(
  { clip, frame, id, holder },
  flags,
  lead,
  traffic,
  orderFrames = lead,
  leadMode,
) {
  if (
    leadMode !== undefined &&
    (!lead || !["run", "sprint"].includes(leadMode))
  )
    throw Error("Expected a moving run or sprint request");
  if (
    !["team", "solo"].includes(traffic) ||
    !Number.isInteger(lead) ||
    (lead !== 0 && lead < 5) ||
    !Number.isInteger(orderFrames) ||
    orderFrames > lead ||
    (lead === 0 ? orderFrames !== 0 : orderFrames < 5)
  )
    throw Error("Invalid approach window or lineup");
  const key = { clip, frame, id, lead, traffic };
  const first = frame - 18 - lead;
  if (first < 0) return [{ ...key, excluded: "short" }];
  const source = passage({
    source: "2_" + clip,
    start: frame - 18 - Math.max(lead, 5),
    end: frame,
  });
  const roster = matchup(source.slice(-24), true);
  const cutter = roster[0];
  if (cutter.order.id !== id || source.at(-19).holder !== holder)
    throw Error("Unexpected reception");
  const actors = traffic === "team" ? roster : roster.slice(0, 1);
  if (lead && source.slice(0, -18).some((f) => f.holder !== holder))
    return [{ ...key, excluded: "pivot" }];
  const tracking = flags.some(
    (f) =>
      f.clip === clip &&
      f.frame >= first &&
      f.frame <= frame &&
      (traffic === "team" || f.id === id),
  );
  const initial = (r) =>
    lead ? source[0].players.find((p) => p.id === r.order.id) : r.samples[0];
  const players = actors.map(initial).sort((a, b) => a.id - b.id);
  const incoming = lead
    ? actors
        .map((r) =>
          r.order.id === holder
            ? r.order
            : incomingOrder(
                r.samples[0],
                source
                  .at(-19 - orderFrames)
                  .players.find((p) => p.id === r.order.id),
                orderFrames,
              ),
        )
        .sort((a, b) => a.id - b.id)
    : null;
  const receiver = (ps) => ps.find((p) => p.id === id);
  const request = incoming?.find((order) => order.id === id);
  if (leadMode) request.mode = leadMode;
  const ref = cutter.samples;
  const target = ref.at(-1);
  const observed = approach(receiver(source.at(-24).players), ref[0]);
  const distance = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
  const entry = (ps) => {
    const i = ps.findIndex((p) => distance(p, target) <= CATCH_REACH);
    return i < 0 ? null : i / 10;
  };
  const rows = [];
  for (const mode of ["run", "sprint"])
    for (const bend of [false, true])
      for (const braking of ["stop", "arrival", "native"]) {
        const runner = lineup(
          { players, holder: traffic === "team" ? holder : undefined },
          true,
          undefined,
          braking === "stop" ? id : undefined,
          braking === "native" ? id : undefined,
        );
        const routes = actors
          .map(({ order, cue }) =>
            order.id === id
              ? { order: { ...order, mode }, cue: bend ? cue : null }
              : { order, cue },
          )
          .sort((a, b) => a.order.id - b.order.id);
        const result = runApproach(runner, routes, incoming, lead);
        const track = result.frames.map(receiver);
        const start = lead
          ? approach(receiver(result.approach.at(-5)), track[0])
          : { speed: 0, heading: null };
        const defender = roster[1];
        const mark = result.frames
          .at(-1)
          .find((p) => p.id === defender.order.id);
        rows.push({
          ...key,
          ...(leadMode
            ? {
                leadMode,
                requested: request.desiredSpeed,
                targetX: request.targetX,
                targetZ: request.targetZ,
                boundarySpeed: track[0].speed,
              }
            : {}),
          mode,
          bend,
          braking,
          tracking,
          contact: result.contact?.t,
          first: result.contact?.ids.join("/"),
          shifts: result.shifts,
          observedSpeed: observed.speed,
          observedHeading: observed.heading,
          speed: start.speed,
          heading: start.heading,
          initialError: distance(track[0], ref[0]),
          p95: quantile(track, 0.95, (p, i) => distance(p, ref[i])),
          closest: min(track, (p) => distance(p, target)),
          recorded: entry(ref),
          entry: entry(track),
          gapError: mark
            ? Math.abs(
                distance(track.at(-1), mark) -
                  distance(target, defender.samples.at(-1)),
              )
            : null,
        });
      }
  return rows;
}

if (import.meta.main) {
  const read = (name) =>
    csvParse(readFileSync("reports/" + name + ".csv", "utf8"), autoType);
  const flags = read("ufa-flags");
  const rows = [];
  for (const r of read("roster").filter((r) => r.variant === "direct")) {
    for (const lead of [0, 5, 13, 14, 15]) {
      if ((r.clip === 3 && r.frame === 287) || (r.clip === 5 && r.frame === 71))
        rows.push(...approaches(r, flags, lead, "solo"));
      rows.push(...approaches(r, flags, lead, "team"));
    }
  }
  writeFileSync("reports/o6-approach.csv", csvFormat(rows) + "\n");
}
