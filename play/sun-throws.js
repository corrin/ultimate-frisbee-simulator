import { Ray, Vector3 } from "three";
import { max } from "d3";
import measurements from "../examples/sun-sights.json" with { type: "json" };
import lens from "../examples/field-view.json" with { type: "json" };
import fits from "../reports/sun-disc120-orders.json" with { type: "json" };
import { fittedLaunch, isolatedThrow } from "./throw-order.js";

const period = lens.rate[1] / lens.rate[0];
const evidence = (plan) => measurements.find((v) => v.clip === plan.clip && v.number === plan.number);
const names = { midpoint: "Both lines + midpoint", lines: "Two lines", image: "Image fit" };

export function timedReleases(plan) {
  const { trial, nominal } = evidence(plan);
  const cards = [];
  for (const method of Object.keys(names)) {
    const rows = fits.filter((r) => r.clip === plan.clip && r.number === plan.number && r.method === method);
    for (const r of rows) {
      if (r.launch !== trial || r.choice == null || r.model !== "disc120")
        throw Error("Missing release trial");
      cards.push({
        launch: fittedLaunch(r.attempts[r.choice]), video: trial,
        id: method + (r.early ? "-early" : "-all"), method: names[method], early: r.early,
        label: names[method] + (r.early ? " · early" : " · full"),
        gap: r.gap, through: r.through,
      });
    }
  }
  cards.push({ launch: plan.launch, video: plan.releaseVideo ?? nominal, id: "team", label: "Team release" });
  return cards;
}

export function sunSights(plan, start) {
  const play = evidence(plan);
  if (start !== play.nominal && start !== play.trial) throw Error("Unknown release clock");
  function line(points) {
    if (!points) return;
    const [a, b] = points;
    if (!a.every(Number.isFinite) || b.length !== 3 || a.length !== 3 ||
        !b.every(Number.isFinite) || Math.abs(Math.hypot(...b) - 1) > 1e-9)
      throw Error("Invalid disc sightline");
    return new Ray(new Vector3(...a), new Vector3(...b));
  }
  return play.observations.filter((o) => o.video >= start).map((o) => {
    const t = (o.video - start) * period, depth = !!o.midpoint;
    const plate = line(o.plate), shade = line(o.shade);
    if ((!plate && !shade) || depth !== !!(plate && shade) || depth !== !!o.image)
      throw Error("Incomplete plate or shadow");
    const target = depth ? new Vector3(...o.midpoint) : plate ?? shade;
    const image = depth && new Vector3(...o.image);
    return { t, video: o.video, depth, target, plate, shade, image };
  });
}

export function splitMiss(exposures, through) {
  const worst = (part) =>
    !part.length || part.some((v) => v.miss == null) ? null : max(part, (v) => v.miss);
  return {
    fit: worst(exposures.filter((v) => v.video <= through)),
    later: worst(exposures.filter((v) => v.video > through)),
  };
}

// wholeScore verifies the shared disc against this same release up to
// the first disputed interaction. Compare only exposures inside that span.
export function teamEvidence(plan, hz, through) {
  const { nominal, observations } = evidence(plan);
  const { exposures } = isolatedThrow(plan.launch, sunSights(plan, plan.releaseVideo ?? nominal), hz);
  const shared = exposures.filter((e) => e.t <= through && e.miss != null);
  return {
    before: observations.length - exposures.length,
    samples: shared, count: shared.length, peak: max(shared, (e) => e.miss), first: shared.find((e) => e.miss > 0.1)?.t,
  };
}
