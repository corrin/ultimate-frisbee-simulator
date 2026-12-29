import { passage } from "./recording.js";
import { positionFrame } from "./approach-vector.js";
import locked from "../examples/square.json" with { type: "json" };

const frame = locked.start_s * 10;
const series = passage({ source: "2_1", start: frame - 10, end: frame });
const u9 = ({ players }) => players.find((p) => p.id === 9);
const velocity = (n) => {
  const { vx, vy } = u9(positionFrame(series, series.length - 1, n));
  return [vx, vy];
};
const positions = series.map((f) => [u9(f).x, u9(f).y]);
console.log(
  JSON.stringify({
    frame,
    positions,
    velocities: {
      locked: locked.players.U9.velocity_m_s,
      two: velocity(2),
      three: velocity(3),
    },
  }),
);
