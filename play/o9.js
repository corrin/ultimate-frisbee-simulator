// Frame 125 is the local pause before O9 accelerates into the lane replay.
export const pauseFrame = 125;

export function sprintStart(play, scoring, pause, isolated) {
  const t = (pauseFrame - play.start) / 10;
  const runner = pause.players.find((p) => p.id === 9);
  if (!runner || pause.holder !== scoring.holder || t >= 0)
    throw Error("Unexpected O9 starting lineup");
  const initial = isolated
    ? {
        ...scoring,
        t,
        players: scoring.players.map((p) => (p.id === 9 ? runner : p)),
      }
    : { ...pause, t };
  const moves = play.moves.map(([at, id, ...order]) => [
    at === 0 && id === 9 ? t : at,
    id,
    ...order,
  ]);
  return { initial, scenario: { ...play, moves } };
}
