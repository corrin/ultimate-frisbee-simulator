import { readFileSync } from "node:fs";
import { autoType, csvParse, quantile, maxIndex } from "d3";
import { passage } from "./recording.js";
import { positionFrame } from "./approach-vector.js";
import u9 from "../examples/square.json" with { type: "json" };
import d5 from "../examples/cut.json" with { type: "json" };

const rows = (name) =>
  csvParse(readFileSync("reports/m03/" + name + ".csv", "utf8"), autoType);

// Match native samples at the 10 Hz tracking instants. A steering
// request and an animation proxy are both distinct from the pelvis.
function trial(track, title, group, points, rate, score, vx, vy, note) {
  const path = points
    .filter((p) => p.tick % (rate / 10) === 0)
    .map((p, i) => {
      const a = track[i];
      if (!a || p.tick !== (i * rate) / 10) throw Error("Broken cut clock");
      const x = p.x_m ?? p.x,
        y = p.y_m ?? p.y;
      return { x, y, error: Math.hypot(x - a.x, y - a.y) };
    });
  if (
    path.length !== 56 ||
    path[0].error > 1e-6 ||
    ![vx, vy, ...path.flatMap((p) => [p.x, p.y, p.error])].every(
      Number.isFinite,
    )
  )
    throw Error("Incomplete running trial");
  const worst = maxIndex(path, (p) => p.error);
  for (const [col, stat] of [
    ["median_m", quantile(path, 0.5, (p) => p.error)],
    ["p95_m", quantile(path, 0.95, (p) => p.error)],
    ["worst_m", path[worst].error],
  ]) {
    if (!Number.isFinite(score[col]) || Math.abs(score[col] - stat) > 1e-5)
      throw Error("Cut disagrees with the grader for " + title + " at " + col);
  }
  if (track[worst].frame !== score.worst_frame)
    throw Error("Incorrect peak miss");
  return {
    title,
    group,
    note,
    vx,
    vy,
    path,
    worst,
    median: score.median_m,
    p95: score.p95_m,
    approach: score.approach_m_s,
    exit: score.exit_m_s,
    turn: score.turn_deg,
    peak: score.peak_frame,
  };
}

export function cutCases() {
  const matches = rows("matching-cuts"),
    samples = rows("matching-paths");
  const prompts = ["motivo", "motivo-diagonal"].map((name) => ({
    scores: rows(name + "-cuts"),
    poses: rows(name + "-paths"),
  }));
  return [
    [u9, 1, 9, "square"],
    [d5, 10, 5, "cut"],
  ].map(([play, clip, id, name]) => {
    const [runner] = Object.keys(play.players);
    const start = Math.round(play.start_s * 10);
    const frames = passage({
      source: "2_" + clip,
      start: start - 5,
      end: start + 55,
      velocities: true,
    });
    const player = (f) => f.players.find((p) => p.id === id);
    const { vx, vy } = player(positionFrame(frames, 5));
    const track = frames.slice(5).map((f, i) => {
      const p = player(f);
      return { frame: start + i, x: p.x, y: p.y, vx: p.vx, vy: p.vy };
    });
    const aims = play.decisions.map((d) => ({
      frame: Math.round(d.at_s * 10),
      x: d.target_m[0],
      y: d.target_m[1],
    }));
    const trials = [];
    if (name === "square")
      for (const [basis, title] of [
        ["jog", "Jog"],
        ["lane", "Run"],
        ["jog-tracked", "Jog · export"],
        ["lane-tracked", "Run · export"],
        ["settle", "Arrival brake"],
        ["combined", "Turn and brake"],
      ]) {
        const path = rows(basis + "-path");
        const entry = rows(basis + "-entries")[0];
        const note = basis.includes("tracked")
          ? "The exported velocity uses later positions. This start misses the locked velocity and cannot qualify."
          : "The lane motor models a planted foot with gait phase. This cannot verify ground forces.";
        trials.push(
          trial(
            track,
            title,
            "Lane motor",
            path,
            120,
            entry,
            path[0].vx,
            path[0].vy,
            note,
          ),
        );
      }
    for (const m of matches.filter((r) => r.cut === name)) {
      const group = samples.filter(
        (r) => r.cut === name && r.matcher === m.matcher && r.pace === m.pace,
      );
      const title =
        (m.matcher === "database" ? "Database" : "Learned") +
        " · " +
        (m.pace === "jog" ? "jog" : "entry pace");
      trials.push(
        trial(
          track,
          title,
          "Motion matching",
          group,
          60,
          m,
          m.entry_vx_m_s,
          m.entry_vy_m_s,
          "Kinematic animation. The toe can still move while locked. No ground force measurement.",
        ),
      );
    }
    for (const [i, { scores, poses }] of prompts.entries()) {
      for (const s of scores.filter((s) => s.request === name)) {
        const group = poses.filter(
          (r) => r.request === name && r.method === s.method,
        );
        const title =
          (s.method === "reward_wr_inference" ? "Weighted" : "Ordinary") +
          " · " +
          (i ? "8" : "4") +
          " directions";
        trials.push(
          trial(
            track,
            title,
            "Meta Motivo M-1",
            group,
            30,
            s,
            group[0].vx_m_s,
            group[0].vy_m_s,
            "HumEnv uses chest-relative movement requests. The pelvis moved away from the current aim on " +
              s.away_steps +
              " of " +
              s.steps +
              " steps.",
          ),
        );
      }
    }
    return {
      runner,
      clip,
      track,
      aims,
      trials,
      locked: play.players[runner].velocity_m_s,
      history: [vx, vy],
    };
  });
}
