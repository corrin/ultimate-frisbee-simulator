import { greatest, least, scaleLinear } from "d3";
import { Ray, Vector2, Vector3 } from "three";
import { measuredFlight } from "./observed-flight.js";
import { passGrid } from "./pass-clock.js";
import { sunSights } from "./sun-throws.js";
import { isolatedThrow, openingFlight } from "./throw-order.js";
import sightlines from "../examples/pass-sightlines.json" with { type: "json" };

export const target = 0.10; // metres, per runner and for the 3-D centre
const point = (p) => new Vector2(p.x, p.y);
const dist = (a, b) => point(a).distanceTo(b);
const flightMiss = (a, b) =>
  new Vector3().fromArray(a).distanceTo(new Vector3().fromArray(b));
const label = (p) => (p.team ? "D" : "O") + p.id;

function verifyPositions(players, teams) {
  if (
    players.length !== 14 ||
    new Set(players.map((p) => p.id)).size !== 14 ||
    players.some(({ id, team, x, y }) =>
      !Number.isInteger(id) || id < 1 || id > 14 ||
      ![0, 1].includes(team) || teams.get(id) !== team ||
      ![x, y].every(Number.isFinite))
  )
    throw Error("Missing or mismatched player in whole-play comparison");
}

function stopOf({ touch, contact, shift, ground }) {
  if (contact) return { kind: "Review contact", ...contact };
  if (shift) return { kind: shift.kind ?? "Plant moved", ids: [shift.id], t: shift.t };
  if (touch) return { kind: "Possible touch", ...touch };
  if (ground !== undefined) return { kind: "Ground", t: ground, ids: [] };
}

function sameVector(a, b) {
  return Array.isArray(a) && a.length === b.length &&
    b.every((v, i) => Math.abs(a[i] - v) <= 1e-9);
}

// The same opponent and the same down-cut axis apply to both runs. This
// measures the cost of the two position errors to a receiver's lead.
function matchup(opening, end, receiver) {
  const at = (players, id) => players.find((p) => p.id === id);
  const cutter = at(opening, receiver);
  const defender = least(opening.filter((p) => p.team !== cutter.team),
    (p) => dist(p, cutter));
  const axis = point(at(end, receiver)).sub(cutter);
  if (!axis.length()) throw Error("No measured receiving direction");
  axis.normalize();
  return {
    receiver,
    mark: defender.id,
    gap(players) {
      const offset = point(at(players, receiver)).sub(at(players, defender.id));
      return { lead: offset.dot(axis), side: axis.cross(offset) };
    },
  };
}

function plateOnly(plan, duration, through, hz) {
  const view = sightlines.find((s) => s.clip === plan.clip && s.number === plan.number);
  if (!view || view.rays.at(-1).t > duration) throw Error("Missing camera clock");
  const { samples } = measuredFlight(openingFlight(plan), view.rays.map((r) => r.t), 1 / hz);
  return view.rays.map(({ t, video, direction }, i) => {
    const ray = new Ray(new Vector3(...view.origin), new Vector3(...direction));
    if (Math.abs(ray.direction.length() - 1) > 1e-9) throw Error("Invalid viewing ray");
    const miss = samples[i] ? ray.distanceToPoint(new Vector3().fromArray(samples[i])) : null;
    return { t, video, shared: through !== null && t <= through, miss, depth: false };
  });
}

export function wholeScore(plan, check, track, run, hz, review) {
  const { history } = run;
  const stop = stopOf(run);
  const { duration, ordersThrough, pad, lag, rosterAt } = passGrid(plan, check.tag);
  const teams = new Map(plan.orders.map(({ id, team }) => [id, team]));
  if (
    ![120, 240].includes(hz) || !history.length ||
    plan.clip !== check.clip || plan.number !== check.pass ||
    !plan.orders.every((p) => p.cuts.length / p.hz === ordersThrough) ||
    teams.size !== 14 || track.length !== check.tag - plan.frame + 1 + pad ||
    history.some((f, i) => !Number.isFinite(f.t) || Math.abs(f.t - i / hz) > 1e-9) ||
    track.at(-1).holder !== check.receiver ||
    (stop && !Number.isFinite(stop.t)) ||
    (review && (!Number.isFinite(review.t) || review.t < 0 ||
      review.t > history.at(-1).t || Math.abs(review.t * hz - Math.round(review.t * hz)) > 1e-9)) ||
    Math.abs((stop?.t ?? ordersThrough) - (history.length - 1) / hz) > 1e-9 ||
    (history.length - 1) / hz > ordersThrough
  )
    throw Error("Whole-play clocks or teams disagree");
  for (const [i, f] of track.entries()) {
    verifyPositions(f.players, teams);
    if (f.t !== rosterAt(i)) throw Error("Missing 10 Hz lineup");
  }
  const lights = plan.releaseVideo === undefined ? null : sunSights(plan, plan.releaseVideo);
  if (lights && (!plan.launch || lights.at(-1).t > duration))
    throw Error("Opening trial does not cover the camera window");
  const pairs = lights ? lights.filter((r) => r.depth).map(({ t, target, video }) =>
    ({ t, position: target.toArray(), video })) : check.pairs.map(({ t, x, height, y, video }) =>
    ({ t: t - plan.frame / 10, position: [x, height, y], video }));
  if (
    pairs.length < 5 || pairs[0].t < 0 || pairs.at(-1).t > duration ||
    pairs.some((p, i) => !p.position.every(Number.isFinite) ||
      !Number.isInteger(p.video) || !Number.isFinite(p.t) ||
      (i && (p.video <= pairs[i - 1].video || p.t <= pairs[i - 1].t)))
  )
    throw Error("Incomplete disc reference");
  const times = pairs.map((p) => p.t);
  const openingState = openingFlight(plan);
  const flight = measuredFlight(openingState, times, 1 / hz);
  const reference = scaleLinear().domain(times).range(pairs.map((p) => p.position));
  const trajectory = (rows) => {
    const positions = scaleLinear().domain(rows.map((f) => f.t))
      .range(rows.map((f) => [...f.players].sort((a, b) => a.id - b.id)
        .map(({ x, y }) => [x, y])));
    return (t) => positions(t).map(([x, y], i) => ({ x, y, id: i + 1, team: teams.get(i + 1) }));
  };
  const path = trajectory(track);
  const { receiver, mark, gap } = matchup(path(0), track.at(-1).players, check.receiver);
  const compare = (t, running) => {
    const players = path(t);
    const errors = running.map((p) => {
      const q = players[p.id - 1];
      return {
        id: p.id, player: label(p), miss: dist(p, q),
        dx: p.x - q.x, dy: p.y - q.y,
      };
    });
    const leading = gap(players), simulated = gap(running);
    const worst = greatest(errors, (p) => p.miss);
    return {
      t, errors, player: worst.player, playerError: worst.miss,
      lead: leading.lead, simulatedLead: simulated.lead,
      leadError: simulated.lead - leading.lead,
      leadReversed: simulated.lead * leading.lead < 0,
      sideReversed: simulated.side * leading.side < 0,
    };
  };
  const firstDispute = Math.min(review?.t ?? Infinity, stop?.t ?? Infinity);
  const live = history.filter((f, i) => f.t < firstDispute && i <= Math.ceil(duration * hz));
  let checked = 0;
  if (live.length) {
    measuredFlight(openingState, [live.at(-1).t], 1 / hz, (d) => {
      const f = live[checked++];
      if (!f || !sameVector(f.disc, d.pos.toArray()) ||
          !sameVector(f.discVelocity, d.vel.toArray()) ||
          !sameVector(f.orientation, d.orient.toArray()) ||
          !sameVector(f.omega, d.omega.toArray()))
        throw Error("Shared disc state differs from free flight");
    });
    if (checked !== live.length) throw Error("Missing live disc tick or clock mismatch");
  }
  const ticks = live.map((f, i) => {
    verifyPositions(f.players, teams);
    if (f.players.some((p) => ![p.vx, p.vy, p.facing].every(Number.isFinite)))
      throw Error("Missing runner velocity or facing");
    if (i) {
      const before = live[i - 1].players;
      for (const { id, x, y, vx, vy } of f.players) {
        const prior = before.find((p) => p.id === id);
        if (Math.hypot(x - prior.x - vx / hz, y - prior.y - vy / hz) > 1e-9)
          throw Error("Player moved outside the ground step");
      }
    }
    if (f.t > duration + 1e-10) return null;
    const joint = times[0] <= f.t && f.t <= times.at(-1);
    const disc = joint ? flightMiss(f.disc, reference(f.t)) : null;
    return {
      ...compare(f.t, f.players), measuredLineup: lag === 0 && i % (hz / 10) === 0, disc,
    };
  }).filter(Boolean);
  const through = live.length ? Math.min(duration, live.at(-1).t) : null;
  // Check the original 10 Hz lineups on their own clock. Interpolate
  // only between two undisputed positions of the simulated runner.
  const projected = live.length > 1 && trajectory(live);
  const lineups = track.flatMap(({ t }, i) =>
    t < 0 || through === null || t > through + 1e-10 ? [] : [{
      frame: plan.frame + i - pad, ...compare(t, projected ? projected(t) : live[0].players),
    }]);
  // Paired shutter checks use both calibrated lines as well as their
  // midpoint. Only positions interpolate between exposures in the chart.
  const observed = lights && isolatedThrow(plan.launch, lights, hz).exposures.map((e) =>
    ({ ...e, shared: through !== null && e.t <= through }));
  const paired = observed ? observed.filter((d) => d.depth) : pairs.map(({ t, video, position }, i) => ({
    t, video, depth: true, shared: through !== null && t <= through,
    miss: flight.samples[i] ? flightMiss(flight.samples[i], position) : null,
  }));
  const images = observed ? observed.filter((d) => !d.depth) : plateOnly(plan, duration, through, hz);
  const exposures = [...paired, ...images].sort((a, b) => a.video - b.video);
  if (exposures.some((e, i) => i && (e.t <= exposures[i-1].t ||
      e.video <= exposures[i-1].video))) throw Error("Inconsistent camera clock");
  const positions = [...ticks, ...lineups];
  const overlap = ticks.filter((p) => p.disc !== null);
  const shared = positions.filter(({ t }) => times[0] <= t && t <= times.at(-1));
  const seen = paired.filter((e) => e.shared);
  const rays = images.filter((e) => e.shared);
  const runners = positions.map(({ t, player, playerError }) =>
    ({ t, which: player, miss: playerError }));
  const discs = [
    ...overlap.map(({ t, disc }) => ({ t, which: "disc", miss: disc })),
    ...seen.map(({ t, miss }) => ({ t, which: "disc", miss })),
  ];
  if (discs.some((d) => !Number.isFinite(d.miss)))
    throw Error("Ground strike inside the live comparison");
  const lowerBounds = rays.map(({ t, miss }) => ({ t, which: "sightline", miss }));
  const breach = least([...runners, ...discs, ...lowerBounds].filter((p) => p.miss > target), (p) => p.t);
  const peak = (rows, key) => greatest(rows, (p) => p[key])?.[key] ?? null;
  const opening = history[0];
  const thrower = opening.players.find((p) => p.id === track[pad].holder);
  const [x, height, y] = opening.disc;
  const close = greatest(shared, (p) => Math.abs(p.leadError));
  const summary = {
    clip: plan.clip, pass: plan.number, hz, duration, through,
    lineupLag: lag, lineups: lineups.length, expectedLineups: track.length - pad,
    stop: stop?.kind ?? null, ids: stop?.ids.join(" ") ?? "", stopAt: stop?.t ?? null,
    reviewAt: review?.t ?? null,
    thrower: label(thrower), releaseGap: dist(thrower, { x, y }), height,
    receiver, mark,
    firstExposure: times[0], lastExposure: times.at(-1),
    sharedExposures: seen.length, exposures: pairs.length, jointTicks: overlap.length,
    sharedRays: rays.length, rays: images.length, sharedRayPeak: peak(rays, "miss"),
    sharedFrom: least([seen[0]?.t, overlap[0]?.t].filter(Number.isFinite)) ?? null,
    sharedThrough: greatest([seen.at(-1)?.t, overlap.at(-1)?.t].filter(Number.isFinite)) ?? null,
    observedPlayerPeak: peak(lineups, "playerError"),
    playerPeak: peak(positions, "playerError"),
    worstPlayer: greatest(positions, (p) => p.playerError)?.player ?? null,
    jointPlayerPeak: peak(shared, "playerError"), jointDiscPeak: peak(discs, "miss"),
    sharedExposurePeak: peak(seen, "miss"),
    freeFlightPeak: flight.ground === null ? peak(paired, "miss") : null,
    freeRayPeak: images.every((v) => v.miss !== null) ? peak(images, "miss") : null,
    freeGround: flight.ground,
    leadError: close?.leadError ?? null,
    leadReversed: shared.some((p) => p.leadReversed),
    sideReversed: shared.some((p) => p.sideReversed),
    firstBreach: breach?.t ?? null, offender: breach?.which ?? null,
  };
  return { summary, ticks, exposures, lineups };
}
