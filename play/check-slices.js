import { readFileSync, writeFileSync } from "node:fs";
import { autoType, csvParse, csvFormat, mean, quantile } from "d3";
import { passage } from "./recording.js";
import { approachOrders, replaySlice } from "./slice.js";
import { runApproach } from "./receiver.js";
import { matchup } from "./spacing.js";
import { CATCH_REACH } from "./contact.js";

const read = (name) =>
  csvParse(readFileSync("reports/" + name + ".csv", "utf8"), autoType);
const flags = read("ufa-flags");
const trials = read("lead-speed").filter(
  (r) =>
    r.traffic === "team" &&
    r.lead === r.limit &&
    r.orderFrames === r.limit &&
    r.mode === "sprint" &&
    !r.bend &&
    r.braking === "arrival",
);
const rows = [],
  vectors = [];
const windows = [],
  releases = [];
for (const clip of [1, 2, 3, 4, 5]) {
  const frames = passage({ source: "2_" + clip, start: 0, velocities: true });
  for (const script of ["continuous", "split", "history"]) {
    const { states, contact, shifts } = replaySlice(
      frames,
      1,
      frames.length - 2,
      0,
      script,
    );
    windows.push({
      clip,
      script,
      samples: states.length,
      velocityError: mean(states, (p) => p.velocityError),
      motionError: mean(states, (p) => p.motionError),
      sourceDifference: mean(states, (p) => p.sourceDifference),
      positionError: mean(states, (p) => p.positionError),
      contact: !!contact,
      shifts,
    });
  }
  for (const {
    frame,
    id,
    lead,
    initialError,
    p95,
    gapError,
    entry,
  } of trials.filter((r) => r.clip === clip)) {
    const boundary = frame - 18,
      start = boundary - lead;
    const prior = start
      ? frames.findLastIndex(
          (f, i) => i < start && f.holder !== frames[start - 1].holder,
        ) + 1
      : 0;
    const roster = matchup(frames.slice(frame - 23, frame + 1), true);
    const routes = roster
      .map(({ order, cue }) =>
        order.id === id
          ? { order: { ...order, mode: "sprint" } }
          : { order, cue },
      )
      .sort((a, b) => a.order.id - b.order.id);
    const incoming = approachOrders(frames[start], frames[boundary], lead);
    const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const variants = start
      ? ["restart", "continuous", "split", "history", "recent"]
      : ["restart"];
    const releaseFrames =
      clip === 5 && frame === 71 ? [11, 12, 13, 14, 15, 16, 17, 18] : [];
    for (const { variant, releaseFrame } of [
      ...variants.map((variant) => ({ variant })),
      ...releaseFrames.map((releaseFrame) => ({
        variant: "history",
        releaseFrame,
      })),
    ]) {
      const origin =
        variant === "restart"
          ? start
          : variant === "recent"
            ? Math.max(prior, start - 15)
            : prior;
      const key = { clip, frame, id, start, origin, variant };
      const { team, states, contact, shifts, attempts } = replaySlice(
        frames,
        start,
        start,
        origin,
        variant === "restart"
          ? "continuous"
          : variant === "recent"
            ? "history"
            : variant,
        releaseFrame === undefined ? undefined : [releaseFrame],
      );
      if (releaseFrame === undefined)
        vectors.push(
          ...states.map((s) => ({ clip, transfer: frame, variant, ...s })),
        );
      const result = runApproach(team, routes, incoming, lead);
      const track = result.frames.map((ps) => ps.find((p) => p.id === id));
      const ref = roster[0].samples;
      const mark = roster[1].samples.at(-1);
      const defender = result.frames.at(-1).find((p) => p.id === mark.id);
      const index = track.findIndex(
        (p) => distance(p, ref.at(-1)) <= CATCH_REACH,
      );
      const receiver = states.find((p) => p.id === id);
      const row = {
        ...key,
        velocityError: receiver.velocityError,
        positionError: receiver.positionError,
        teamVelocity: mean(states, (p) => p.velocityError),
        sourceDifference: mean(states, (p) => p.sourceDifference),
        teamMotion: mean(states, (p) => p.motionError),
        teamPosition: mean(states, (p) => p.positionError),
        initialError: distance(track[0], ref[0]),
        p95: quantile(track, 0.95, (p, i) => distance(p, ref[i])),
        gapError: Math.abs(
          distance(track.at(-1), defender) - distance(ref.at(-1), mark),
        ),
        entry: index < 0 ? null : index / 10,
        tracking: flags.some(
          (f) => f.clip === clip && f.frame >= origin && f.start <= frame,
        ),
        contact: !!(contact || result.contact),
        shifts: shifts + result.shifts,
      };
      if (
        origin === start &&
        (row.entry !== entry ||
          [initialError, p95, gapError].some(
            (v, i) =>
              Math.abs(v - [row.initialError, row.p95, row.gapError][i]) > 1e-8,
          ))
      )
        throw Error("Unmatched control");
      if (releaseFrames.length && variant === "history")
        releases.push({
          ...row,
          releaseFrame: releaseFrame ?? null,
          blocked: attempts[0]?.blocked,
          simVx: receiver.simVx,
          simVy: receiver.simVy,
        });
      if (releaseFrame === undefined) rows.push(row);
    }
  }
}
if (rows.length !== 84) throw Error("Expected 16 groups and four clip starts");
if (
  releases.length !== 9 ||
  releases[0].entry !== null ||
  releases
    .slice(1)
    .some(
      (r) =>
        r.blocked !== "Hand through disc" ||
        Object.keys(releases[0]).some(
          (key) => key !== "releaseFrame" && key !== "blocked" && r[key] !== releases[0][key],
        ),
    )
)
  throw Error("Review clip 5 release sensitivity");
writeFileSync("reports/slices.csv", csvFormat(rows) + "\n");
writeFileSync("reports/slice-vectors.csv", csvFormat(vectors) + "\n");
writeFileSync("reports/slice-windows.csv", csvFormat(windows) + "\n");
writeFileSync("reports/slice-release.csv", csvFormat(releases) + "\n");
