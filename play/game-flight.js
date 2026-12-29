import { range, mean, max } from "d3";
import { Matrix3, Vector2, Vector3 } from "three";
import { FIXED_DT } from "../upstream/disc/src/sim/DiscPhysics.ts";
import { measuredFlight } from "./observed-flight.js";
import { models } from "./flight-lab.js";

function point(xyz) {
  if (!Array.isArray(xyz) || xyz.length !== 3 || !xyz.every(Number.isFinite))
    throw Error("Missing field position");
  return new Vector3().fromArray(xyz);
}

// The launch estimate, model and sampling clock are independent of the scoring sites.
export function predictGame(
  { opening, samples, cutAt },
  model,
  start,
  end,
  dt,
  clock,
) {
  if (!Object.hasOwn(models, model)) throw Error("Unknown flight model");
  const from = cutAt ?? start;
  if (
    !Number.isInteger(start) ||
    !Number.isInteger(from) ||
    from < start ||
    from >= end ||
    !Number.isInteger(end) ||
    end <= start ||
    !Number.isFinite(dt) ||
    dt <= 0 ||
    (clock !== undefined &&
      (!Array.isArray(clock) ||
        clock.length !== end - start + 1 ||
        clock[0] !== 0 ||
        !clock.every((t, i) => Number.isFinite(t) && (!i || t > clock[i - 1]))))
  )
    throw Error("Invalid flight clock");
  const frames = range(from, end + 1);
  const live = model === "disc120" || model === "disc240";
  const path = live
    ? measuredFlight(
        opening,
        frames.map((f) =>
          clock ? clock[f - start] - clock[from - start] : (f - from) * dt,
        ),
        model === "disc120" ? FIXED_DT : FIXED_DT / 2,
      ).samples.map((s) => s && s.slice(0, 3))
    : samples[model];
  if (
    !Array.isArray(path) ||
    path.length !== frames.length ||
    point(path[0]).distanceTo(point(opening.position)) > 1e-8
  )
    throw Error("Check the starting disc position and clock");
  let grounded = false;
  const predicted = frames.map((frame, i) => {
    const p = path[i];
    if (p === null) grounded = true;
    else if (grounded) throw Error("Flight resumed after ground contact");
    return { frame, pos: p === null ? undefined : point(p) };
  });
  return [
    ...range(start, from).map((frame) => ({ frame, pending: true })),
    ...predicted,
  ];
}

export function scoreGame(
  predicted,
  { frames, measured, start, cut, end, plate, center, image, mask, partial },
) {
  const projection = mask === "first" || mask === "none";
  if (mask !== undefined && !projection)
    throw Error("Unknown drone shadow selection");
  if (
    !frames.length ||
    (projection
      ? !plate ||
        measured !== undefined ||
        !Array.isArray(partial) ||
        !partial.every((n) => n > cut && frames.includes(n))
      : measured?.length !== frames.length) ||
    !frames.every(
      (n, i) =>
        Number.isInteger(n) &&
        n >= start &&
        n <= end &&
        (!i || n > frames[i - 1]),
    ) ||
    frames[0] !== start ||
    !frames.includes(cut) ||
    cut >= end ||
    frames.at(-1) !== end ||
    predicted.length !== end - start + 1 ||
    !predicted.every(
      (s, i) => s.frame === i + start && (!s.pending || s.frame < cut),
    )
  )
    throw Error("Check the throw's fit and scoring windows");
  if (
    plate &&
    (plate.length !== frames.length ||
      image?.length !== predicted.length ||
      center?.length !== 3)
  )
    throw Error("Incomplete drone calibration");
  const sites = new Map(
    frames.map((n, i) => [
      n,
      {
        pos: projection ? undefined : point(measured[i]),
        pixel: plate ? new Vector2().fromArray(plate[i]) : undefined,
      },
    ]),
  );
  const rows = predicted.map(({ frame, pos, pending }) => {
    const obs = sites.get(frame);
    let pixel;
    if (plate && pos) {
      // Engine +y is height. The camera's third coordinate points down.
      const h = new Matrix3().fromArray(image[frame - start]);
      const ray = new Vector3(
        pos.x - center[0],
        pos.z - center[1],
        -pos.y - center[2],
      ).applyMatrix3(h);
      pixel = new Vector2(ray.x, ray.y).divideScalar(ray.z);
      if (
        !Number.isFinite(pixel.length()) ||
        (obs && !Number.isFinite(obs.pixel.length()))
      )
        throw Error("Missing drone image point");
    }
    return {
      frame,
      pending,
      pos,
      obs,
      pixel,
      pixelMiss: pixel && obs ? pixel.distanceTo(obs.pixel) : undefined,
      fit: frame <= cut,
      miss: pos && obs?.pos ? pos.distanceTo(obs.pos) : undefined,
      vertical: pos && obs?.pos ? pos.y - obs.pos.y : undefined,
    };
  });
  const scored = rows.filter((r) => r.obs && !r.fit);
  const complete = scored.every((r) => r.pos);
  const clear = projection
    ? scored.filter((s) => !partial.includes(s.frame))
    : scored;
  return {
    rows,
    scored: scored.length,
    pixelRms:
      complete && plate
        ? Math.sqrt(mean(scored, (s) => s.pixelMiss ** 2))
        : undefined,
    clearRms:
      complete && projection && clear.length
        ? Math.sqrt(mean(clear, (s) => s.pixelMiss ** 2))
        : undefined,
    worstPixel: complete && plate ? max(scored, (s) => s.pixelMiss) : undefined,
    rms:
      complete && !projection
        ? Math.sqrt(mean(scored, (s) => s.miss ** 2))
        : undefined,
    heightRMS:
      complete && !projection
        ? Math.sqrt(mean(scored, (s) => s.vertical ** 2))
        : undefined,
    worst: complete && !projection ? max(scored, (s) => s.miss) : undefined,
  };
}
