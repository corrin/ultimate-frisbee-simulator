import { Line3, Vector3 } from "three";
import { RELEASE_REVIEW, standingReach } from "./disc.js";

// The lane's grounded body discs travel between consecutive motor samples.
export function closestGap(a, b, c, d) {
  const relative = (p, q) => new Vector3(p.x - q.x, 0, p.y - q.y);
  const path = new Line3(relative(a, b), relative(c, d));
  const nearest =
    path.distanceSq() === 0
      ? path.start
      : path.closestPointToPoint(new Vector3(), true, new Vector3());
  return nearest.length();
}

export function overlap(a, b, c, d) {
  return closestGap(a, b, c, d) < a.radius + b.radius;
}

export function laneSpace() {
  let last, flag;
  return {
    sample(t, players) {
      const pair = [1, 2].map((id) => players.find((p) => p.id === id));
      if (!flag && last && overlap(...last, ...pair)) flag = { t };
      last = pair;
    },
    get flag() {
      return flag;
    },
  };
}

export function control(trace, seconds) {
  if (!(seconds >= 0 && Number.isFinite(seconds)))
    throw Error("Missing control interval");
  let since, receiver, first;
  if (trace.attempt?.blocked) return { kind: "failed release" };
  if (trace.obstruction)
    return {
      kind: "unresolved",
      first: trace.obstruction.t,
      t: trace.obstruction.t,
    };
  for (const { t, players, disc } of trace.samples) {
    const thrower = players.find((p) => p.id === 7);
    const contact = standingReach(
      players,
      disc,
      thrower,
      t - trace.releaseTime,
    );
    if (contact?.kind === RELEASE_REVIEW)
      return { kind: "unresolved", first: t, t };
    if (contact?.kind === "Ground")
      return { kind: first == null ? "miss" : "brief touch", first, t };
    if (!contact) {
      since = undefined;
      continue;
    }
    first ??= t;
    const id = contact.ids[0];
    if (contact.ids.length > 1 || (since != null && id !== receiver))
      return { kind: "unresolved", first, t };
    if (contact.kind === "Defensive reach")
      return { kind: "possible block", first, t };
    if (since == null) {
      since = t;
      receiver = id;
    }
    if (t - since + 1e-9 >= seconds)
      return { kind: "control", first, t, holder: id };
  }
  return { kind: "unresolved", first };
}
