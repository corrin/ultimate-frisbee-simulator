import { MathUtils, Vector2 } from "three";
import { passViewer } from "./bodycam.js";
import { bodyHeading, fieldLens, fieldPixels } from "./field-view.js";
import { referencePass } from "./rehearse.js";
import lens from "../examples/field-view.json" with { type: "json" };

// Each full camera exposure has a known simulated roster. Estimate
// direction from its shirt, then compare with the actual shoulder line.
export function facingReview(screen) {
  const camera = fieldLens();
  const viewer = passViewer(screen, lens.size[0]);
  const degrees = (v) => MathUtils.radToDeg(Math.atan2(v.y, v.x));
  const position = (p) => fieldPixels(camera, p);
  let run, clock;
  return {
    async begin({ play, hz, last }) {
      const id = play.clip + "-" + play.number;
      const view = lens.passes[id];
      const throughTick = Math.round(last * hz);
      run = await referencePass(play, { hz, throughTick, inspectBody: true, bake: true });
      if (run.contact || run.shift || run.touch || run.ground !== undefined ||
          run.history.length !== throughTick + 1)
        throw Error("Disputed run in facing review");
      clock = { view, hz, last, focus: play.reception?.id ?? play.orders[0].id };
    },
    show(video) {
      const { view, hz, last, focus } = clock;
      const t = (video - view.video) * lens.rate[1] / lens.rate[0];
      const tick = Math.round(t * hz);
      if (t < 0 || tick > Math.round(last * hz)) throw Error("Shoulders beyond the shared play");
      viewer(run, tick, focus, camera, view.light);
      const frame = run.history[tick];
      return frame.players.map(({ id, team, x, y, vx, vy, facing }) => {
        const body = frame.landmarks.get(id);
        const { upperArm_L, upperArm_R, thigh_L, thigh_R, foot_L, foot_R } = body;
        const [u, v] = position([x, 0, y]);
        const [a, b] = position(foot_L), [c, d] = position(foot_R);
        const axis = degrees(new Vector2(x - camera.position.x, y - camera.position.z));
        return { id, team, tick, t: frame.t, axis, u, v, x, y, vx, vy,
          leftU: a, leftV: b, rightU: c, rightV: d, headV: position(body.head)[1],
          shoulders: bodyHeading(upperArm_L, upperArm_R), hips: bodyHeading(thigh_L, thigh_R),
          facing: 90 - MathUtils.radToDeg(facing) };
      });
    },
  };
}
