// Field x and y are horizontal, height is up. The disc engine stores its
// vertical component second and uses a right-handed quaternion in that frame.
export function liveStates(run, { ticks, summary }) {
  return ticks.flatMap(({ errors, disc, measuredLineup }, i) => {
    const f = run.history[i];
    const { clip, pass, hz } = summary;
    const stamp = { clip, pass, hz, tick: i, t: f.t };
    const players = errors.map(({ player, id, dx, dy, miss }) => {
      const { x, y, vx, vy, facing } = f.players.find((p) => p.id === id);
      return {
        ...stamp, player, x, y, vx, vy, facing,
        source: measuredLineup ? "lineup" : "interpolated", miss, dx, dy,
      };
    });
    const [x, height, y] = f.disc;
    const [vx, vertical, vy] = f.discVelocity;
    const [qx, qy, qz, qw] = f.orientation;
    const [wx, wy, wz] = f.omega;
    return [...players, {
      ...stamp, player: "disc", x, y, height, vx, vy, vertical,
      qx, qy, qz, qw, wx, wy, wz, source: disc == null ? "no depth" : "flight chord",
      miss: disc,
    }];
  });
}
