import { readFileSync, writeFileSync } from "node:fs";
import { autoType, csvFormat, csvParse, max, pairs } from "d3";
import { Vector2 } from "three";
import { derive, Locomotion } from "../upstream/disc/src/sim/Locomotion.ts";
import { route } from "./bends.js";
import { lineup } from "./disc.js";
import { incomingOrder, runApproach } from "./receiver.js";
import { passage } from "./recording.js";

function spread(track, i) {
  if (i < 5) return null;
  return max(track.slice(i - 5, i), (p) => p.distanceTo(track[i]));
}

export function departures(frames, clip, flags, radius) {
  const starts = [];
  for (const { id } of frames[0].players) {
    const track = route(frames, id);
    for (let i = 5; i + 20 < frames.length; i++) {
      if (
        spread(track, i) > radius ||
        spread(track, i + 1) <= radius ||
        track[i].distanceTo(track[i + 20]) < 4
      )
        continue;
      if (
        frames.slice(i - 5, i + 21).some((f) => f.holder === id) ||
        flags.some(
          (f) =>
            f.clip === clip &&
            f.id === id &&
            f.start <= i + 20 &&
            f.frame >= i - 5,
        ) ||
        pairs(track.slice(i - 5, i + 21), (a, b) => a.distanceTo(b)).some(
          (d) => d > 1.2,
        )
      )
        continue;
      starts.push({ clip, id, start: i, lead: 20 });
      i += 25;
    }
  }
  return starts;
}

export function progress(
  frames,
  { clip, id, start, lead },
  mode,
  traffic,
  full = false,
) {
  const track = route(frames, id);
  const origin = track[start];
  const axis = track[start + lead].clone().sub(origin).normalize();
  const along = (p) => p.clone().sub(origin).dot(axis);
  const team = traffic === "team";
  const holder = team ? frames[start].holder : undefined;
  const players = frames[start].players
    .filter((p) => team || p.id === id)
    .sort((a, b) => a.id - b.id);
  const incoming = players.map((p) =>
    p.id === holder
      ? { id: holder, mode: "idle" }
      : incomingOrder(
          frames[start + lead].players.find((q) => q.id === p.id),
          p,
          lead,
        ),
  );
  const order = incoming.find((o) => o.id === id);
  order.mode = mode;
  const body = new Locomotion().create({ id });
  const cap = derive(body.attr, body.stamina, 0, mode).modeCap;
  if (full) order.desiredSpeed = cap;
  const runner = lineup({ players, holder }, true);
  const result = runApproach(
    runner,
    incoming.map((order) => ({ order })),
    incoming,
    lead,
  );
  const history = spread(track, start);
  // The maximum-effort probe ends before even the shortest aim can be crossed.
  return [...result.approach, result.frames[0]]
    .slice(0, full ? 11 : lead + 1)
    .map((line, i) => {
      const p = line.find((p) => p.id === id);
      const observed = along(track[start + i]);
      const simulated = along(new Vector2(p.x, p.y));
      return {
        clip,
        id,
        start,
        lead,
        history,
        traffic,
        mode,
        full,
        requested: order.desiredSpeed,
        cap,
        t: i / 10,
        observed,
        simulated,
        lag: observed - simulated,
        error: track[start + i].distanceTo(p),
        speed: p.speed,
      };
    });
}

if (import.meta.main) {
  const read = (name) =>
    csvParse(readFileSync("reports/" + name + ".csv", "utf8"), autoType);
  const flags = read("ufa-flags");
  const receptions = read("lead-speed").filter(
    (r) =>
      r.traffic === "team" &&
      r.lead === r.limit &&
      r.orderFrames === r.limit &&
      r.mode === "sprint" &&
      !r.bend &&
      r.braking === "arrival",
  );
  if (receptions.length !== 20) throw Error("Expected 20 paired approaches");
  const rows = [];
  for (const clip of [1, 2, 3, 4, 5, 10]) {
    const frames = passage({ source: "2_" + clip, start: 0 });
    for (const radius of [0.1, 0.2, 0.3]) {
      const starts = departures(frames, clip, flags, radius);
      console.log(clip, radius, starts.length);
      if (radius === 0.2)
        for (const key of starts)
          for (const full of [false, true])
            rows.push(
              ...progress(frames, key, "sprint", "solo", full).map((r) => ({
                group: "departure",
                ...r,
              })),
            );
    }
    for (const r of receptions.filter((r) => r.clip === clip)) {
      const key = { ...r, start: r.frame - 18 - r.lead };
      for (const mode of ["run", "sprint"]) {
        const trace = progress(frames, key, mode, "team");
        const expected = mode === "run" ? r.initialError : r.sprintInitialError;
        if (
          !Number.isFinite(expected) ||
          !(Math.abs(trace.at(-1).error - expected) <= 1e-8)
        )
          throw Error("Approach does not reproduce team replay");
        rows.push(...trace.map((p) => ({ group: "reception", ...p })));
      }
    }
  }
  writeFileSync("reports/acceleration.csv", csvFormat(rows) + "\n");
}
