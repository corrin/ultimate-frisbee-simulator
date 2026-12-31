import views from "../examples/reception-review.json" with { type: "json" };
import { fieldLens } from "./field-view.js";

export const cameras = Object.keys(views);
const rate = 60000 / 1001;

// Both clocks count decoded images. The first broadcast cut shows O9
// already gathering. Earlier exposures exist only on the right camera.
export function receptionView(method, hz, first) {
  if (!cameras.includes(method)) return;
  const entry = views[method];
  if (![120, 240].includes(hz) || first !== 397) throw Error("Unknown O9 camera clock");
  const { high, right, light, disc, first: start, last, offset } = entry;
  const zero = first * 2 + offset;
  const frames = Array.from({ length: last - start + 1 }, (_, i) =>
    Math.round(((start + i - zero) * hz) / rate));
  return {
    ...entry[hz], hz, firstTime: (start - zero) / rate, right: fieldLens(right), high: fieldLens(high), light, frames,
    image(t) {
      const frame = zero + Math.round(t * rate);
      if (frame < start || frame > last) return;
      const offset = (frame - zero) / rate - t;
      return { frame, disc: disc[frame], offset, delta: Math.abs(offset) };
    },
  };
}

export function checkReach(result, survey) {
  const { at, through, capsuleAt, capsules, envelope } = survey;
  if (result.trial !== "rim" || result.history.at(-1)?.t !== at ||
      result.history.at(-2)?.t !== through || result.touch?.ids.join() !== "9" ||
      result.capsules?.length !== capsules || result.capsules[0]?.t !== capsuleAt ||
      result.capsules.at(-1)?.t !== at || (envelope && envelope.length !== capsules) ||
      result.capsules.some((q, i) => envelope ?
        q.ids.join() !== String(envelope[i][1]) || Math.abs(q.t * survey.hz - envelope[i][0]) > 1e-9 :
        q.ids.join() !== "9"))
    throw Error("The hand and disc clocks disagree");
}
