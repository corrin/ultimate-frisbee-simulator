import { PolynomialRegression } from "ml-regression-polynomial";
import { positionFrame } from "./approach-vector.js";
import cameras from "../examples/o10-starts.json" with { type: "json" };

export const approaches = {
  positions: "Last three positions",
  trackLine: "Five tracker positions",
  head: "Camera position only",
  motion: "Camera velocity only",
  both: "Camera position and velocity",
};

export function o10Start(prefix, method, calibration = "fixed") {
  if (prefix.length !== 5 || !Object.hasOwn(approaches, method))
    throw Error("Expected five frames of O10’s approach");
  const request = positionFrame(prefix, 4);
  const runner = request.players.find((p) => p.id === 10);
  if (method === "positions") return request;
  if (method === "trackLine") {
    for (const key of ["x", "y"]) {
      const values = prefix.map(
        (f) => f.players.find((p) => p.id === 10)?.[key],
      );
      if (!values.every(Number.isFinite)) throw Error("Missing O10 position");
      runner["v" + key] = new PolynomialRegression(
        [-0.4, -0.3, -0.2, -0.1, 0],
        values,
        1,
      ).coefficients[1];
    }
    return request;
  }
  if (!Object.hasOwn(cameras, calibration))
    throw Error("Unknown camera calibration");
  const { x, y, vx, vy } = cameras[calibration];
  if (method !== "motion") Object.assign(runner, { x, y });
  if (method !== "head") Object.assign(runner, { vx, vy });
  return request;
}

export function throughApproach(history, marks) {
  const run = history.filter(
    (f) =>
      Math.abs(f.t * 10 - Math.round(f.t * 10)) < 1e-7 && f.t <= 0.8 + 1e-9,
  );
  if (run.length < 9) return [];
  if (
    marks.length !== 9 ||
    marks.some(
      (r, i) =>
        r.video !== 297 + 3 * i ||
        r.id !== 10 ||
        r.clear !== true ||
        ![r.x, r.y, r.trackX, r.trackY].every(Number.isFinite),
    )
  )
    throw Error("Expected only O10's visible head and shadow before the jump");
  const players = run.map((f) => f.players.find((p) => p.id === 10));
  return players.map((p, i) => {
    const head = marks[i];
    const dx = p.x - head.x,
      dy = p.y - head.y;
    return {
      frame: head.frame,
      headGap: Math.hypot(dx, dy),
      displacementGap: Math.hypot(
        dx - (players[0].x - marks[0].x),
        dy - (players[0].y - marks[0].y),
      ),
      trackGap: Math.hypot(p.x - head.trackX, p.y - head.trackY),
    };
  });
}
