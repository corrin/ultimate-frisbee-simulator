import cameras from "../examples/pass-cameras.json" with { type: "json" };
import starts from "../examples/early-throws.json" with { type: "json" };
import { range } from "d3";

// Exposure zero is the nominal release. Step from the original shutter
// clock each time so the NTSC fraction never accumulates a rounding error.
export function exposureTicks(hz, last, [n, d]) {
  if (![120, 240].includes(hz) || !Number.isInteger(last) || last < 0 || !(n > 0 && d > 0))
    throw Error("Invalid pass review clock");
  return range(Math.ceil((last + 1) * n / (d * hz)))
    .map((frame) => Math.round(frame * d * hz / n)).filter((i) => i <= last);
}

// A UFA roster sample and the middle of the release bracket can be
// different exposures. All fourteen players share the same time offset.
export function lineupLag({ clip, number, frame, releaseVideo }) {
  const camera = cameras.find((c) => c.clip === clip);
  if (releaseVideo !== undefined && !starts.some((s) =>
    s.clip === clip && s.pass === number && s.trial === releaseVideo))
    throw Error("Unregistered opening exposure");
  const release = releaseVideo ?? camera?.passes[number - 1]?.release[1];
  const lag = (camera?.offset + 3 * frame - release) * 1001 / 30000;
  if (!(lag >= 0 && lag < 0.1)) throw Error("Release outside the UFA lineup interval");
  return lag;
}

export function passGrid(plan, tag) {
  const lag = plan.lineupLag ?? 0;
  if ((plan.releaseVideo !== undefined && plan.lineupLag === undefined) ||
      (plan.lineupLag !== undefined && (!Number.isFinite(plan.lineupLag) || Math.abs(lag - lineupLag(plan)) > 1e-12)))
    throw Error("Roster and camera clocks disagree");
  const pad = Number(lag > 0);
  return {
    lag, pad,
    duration: (tag - plan.frame) / 10 + lag,
    ordersThrough: (tag - plan.frame + pad) / 10,
    rosterAt: (i) => (i - pad) / 10 + lag,
  };
}
