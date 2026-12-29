import bends from "../examples/bend-orders.json" with { type: "json" };

// The lead-in and any later switch orders keep their own clocks.
export function laneTurns(play, pair) {
  const ids = pair ? [1, 2] : [2];
  return {
    ...play,
    moves: play.moves.flatMap((m) =>
      m[0] === 0 && ids.includes(m[1])
        ? bends.filter(([, id]) => id === m[1])
        : [m],
    ),
  };
}
