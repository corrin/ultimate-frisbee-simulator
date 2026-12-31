import { techniques } from "./catch-choice.js";
import { fieldRunner, readFilm } from "./surface-film.js";

export const labels = {
  middle: "Middle", high: "High", low: "Low", left: "Left", right: "Right", wide: "Too wide",
};

export async function stationFilm(r) {
  const film = await readFilm(r.film);
  const { steps, face, reach, lineup } = film;
  if (r.hz !== film.hz || r.name !== film.name || steps.length !== r.tick + 1 ||
      lineup.length !== 1 || lineup[0].id !== 9 || ![120, 240].includes(r.hz) ||
      r.t !== steps.at(-1).t || r.height !== reach[1] || r.id !== 9 ||
      !Object.hasOwn(labels, r.name) || !Object.hasOwn(techniques, r.technique))
    throw Error("Wrong receiver or throw in the station review");
  const poses = [];
  const history = steps.map(({ t, disc, rim, players, hand_L, hand_R, toDisc, bend, ...shirt }, i) => {
    if (Math.abs(t * r.hz - i) > 1e-9 || players.length !== 1 || players[0].id !== 9 ||
        ![...disc, ...rim, ...hand_L, ...hand_R].every(Number.isFinite) ||
        ![toDisc, bend].every((a) => a?.length === 2 && a.every((v) => Number.isFinite(v) && v >= 0)))
      throw Error("Missing receiver or disc at tick " + i);
    poses.push(new Map([[9, fieldRunner(shirt)]]));
    return { t, disc, rim, players, hand_L, hand_R, toDisc, bend };
  });
  const { toDisc, bend } = history.at(-1);
  if (toDisc[0] !== r.leftGap || toDisc[1] !== r.rightGap ||
      bend[0] !== r.bendL || bend[1] !== r.bendR ||
      history.slice(0, -1).some((step) => step.toDisc.includes(0)) ||
      toDisc.includes(0) !== r.intersection)
    throw Error("The first hand overlap or wrist angle differs from the drill");
  return { history, lineup, poses, face, reach };
}
