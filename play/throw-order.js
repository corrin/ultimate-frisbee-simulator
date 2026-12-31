import { MathUtils, Ray, Vector3 } from "three";
import cameras from "../examples/pass-sightlines.json" with { type: "json" };
import { passExposures } from "./observed-flight.js";
import { DiscRuntime } from "../upstream/disc/src/sim/DiscRuntime.ts";
import { discNormal, THROW_SPECS } from "../upstream/disc/src/sim/DiscPhysics.ts";
import {
  SOLVE_BANK_MAX, SOLVE_ELEV_LO, SOLVE_ELEV_HI,
} from "../upstream/disc/src/sim/aero/ThrowSolver.ts";

export function observations(plan, check) {
  const camera = cameras.find((c) => c.clip === plan.clip && c.number === plan.number);
  if (!camera || plan.clip !== check.clip || plan.number !== check.pass)
    throw Error("Wrong film for this throw");
  const plates = camera.rays.map(({ direction, t, video }) => ({
    video, t, target: new Ray(new Vector3(...camera.origin), new Vector3(...direction)), depth: false,
  }));
  const sites = check.pairs.map(({ t, x, y, height, video }) => ({
    video, t: t - plan.frame / 10, target: new Vector3(x, height, y), depth: true,
  }));
  return [...plates, ...sites].sort((a, b) => a.t - b.t);
}

// The order describes an attempt. The release site belongs to the disc
// at the instant of separation and cannot be supplied by the thrower.
export function throwRequest(command) {
  const { type, hand, heading, angle, power, spin, bank, nose } = command;
  if (Object.keys(command).length !== 8 ||
      typeof type !== "string" || !Object.hasOwn(THROW_SPECS, type) || !["R", "L"].includes(hand) ||
      ![heading, angle, power, spin, bank, nose].every(Number.isFinite) ||
      power < 0 || power > 1 || spin < 0 || spin > 1 ||
      angle < SOLVE_ELEV_LO || angle > SOLVE_ELEV_HI ||
      Math.abs(bank) > SOLVE_BANK_MAX || Math.abs(nose) > Math.PI / 2)
    throw Error("Invalid throw order");
  const aim = new Vector3(Math.cos(heading), 0, Math.sin(heading));
  return { type, hand, aim, angle, power, spin, bank, nose };
}

export function fittedLaunch({ style: type, shot, spin, hand = "R" }) {
  const [x, y, height, heading, power, angle, bank, nose] = shot;
  const order = { type, hand, heading, power, angle, bank, nose, spin };
  return { position: [x, height, y], order };
}

// Test the instant of free flight in isolation. A camera estimate of
// the release position does not grant a player access to that position.
export function throwAtRelease({ position, order }) {
  if (!Array.isArray(position) || position.length !== 3 ||
      !position.every(Number.isFinite) || position[1] <= 0)
    throw Error("Missing release position");
  const runtime = new DiscRuntime();
  runtime.release({ ...throwRequest(order), from: new Vector3(...position) });
  return runtime;
}

export function openingFlight({ launch, flight }) {
  if (!launch) return flight;
  if (flight) throw Error("Cannot combine throw order and preloaded flight");
  const { pos, vel, orient, omega } = throwAtRelease(launch).state;
  return {
    position: pos.toArray(), velocity: vel.toArray(), orient: orient.toArray(), omega: omega.toArray(),
  };
}

export function releaseDetails(launch) {
  const { order } = launch;
  const { state } = throwAtRelease(launch);
  const { vel, omega } = state;
  const { power, spin, type, hand, heading, angle, bank, nose } = order;
  const spec = THROW_SPECS[type];
  const deg = MathUtils.radToDeg;
  return {
    type, hand, headingDeg: deg(heading), power, angleDeg: deg(angle),
    bankDeg: deg(bank), noseDeg: deg(nose), spin,
    speed: vel.length(), elevationDeg: deg(spec.elevation + angle),
    rpm: omega.z * 60 / (2 * Math.PI),
    normal: discNormal(state).toArray(),
  };
}

// The film only supplies times during flight. Read each residual after
// integration, including the exposures that fall between physics ticks.
export function isolatedThrow(launch, evidence, hz, inspectTick) {
  const { state } = throwAtRelease(launch);
  const exposures = [], ticks = [];
  const { ground } = passExposures(state, evidence.map((s) => s.t), 1 / hz,
    (disc, landed) => {
      const { t, video, target, depth, plate, shade, image } = evidence[exposures.length];
      const point = landed ? null :
        depth ? disc.pos.distanceTo(target) : target.distanceToPoint(disc.pos);
      const seen = (ray) => !landed && ray ? ray.distanceToPoint(disc.pos) : null;
      const light = !plate && !shade ? {} : {
        point: depth ? point : null, plate: seen(plate), shade: seen(shade),
        image: !landed && image ? disc.pos.distanceTo(image) : null,
      };
      const miss = landed ? null : Math.max(point, light.plate ?? 0, light.shade ?? 0);
      exposures.push({ t, video, depth, miss, ...light, measured: depth ? target.y : null,
        height: landed ? null : disc.pos.y });
    }, (d) => {
      ticks.push({ t: d.t, height: d.pos.y });
      inspectTick?.(d);
    });
  return { exposures, ticks, ground: ground ?? null };
}
