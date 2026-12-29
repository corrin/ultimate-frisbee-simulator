import { csvFormat, max } from "d3";
import { Vector3 } from "three";
import { writeFileSync } from "node:fs";
import { passage } from "./recording.js";
import { aimedPass } from "./possession-pass.js";
import { throwMotion } from "./throw-motion.js";
import play from "../examples/lane.json" with { type: "json" };
import windows from "../examples/possession-windows.json" with { type: "json" };

const rows = [];
function check(clip, frame, player, pass, side, rates) {
  for (const hz of rates) {
    const { anchor, mount } = throwMotion(player, pass, { side, dt: 1 / hz });
    const peak = (trial) => max(trial.history, (s) => s.jump);
    const offset = mount.history.map((s, i) =>
      s.pos.distanceTo(anchor.history[i].pos),
    );
    rows.push({
      clip,
      frame,
      id: player.id,
      type: pass.type,
      side,
      hz,
      aimX: pass.aim[0],
      aimY: pass.aim[1],
      power: pass.power,
      spin: pass.spin,
      blocked: mount.history.find((s) => s.blocked)?.blocked,
      anchorPeakDeg: peak(anchor),
      mountPeakDeg: peak(mount),
      maxOffsetM: max(offset),
      endOffsetM: offset.at(-1),
      exitMps: mount.release.exitSpeed,
      handMps: mount.release.handSpeed,
      coilErrorMps: mount.coil.velocityChange,
      releaseErrorMps: mount.release.velocityChange,
      coilErrorDeg: mount.coil.normalChange,
      releaseErrorDeg: mount.release.normalChange,
    });
  }
}

const handler = passage(play)[0].players.find((p) => p.id === play.pass.id);
for (const type of ["backhand", "forehand"])
  for (const side of [-1, 1])
    check(
      10,
      play.start,
      handler,
      { ...play.pass, type },
      side,
      [120, 240, 480],
    );

// Tag locations supply offline mock decisions. All trials isolate a stationary pivot.
for (const { clip, end, passes } of windows) {
  const frames = passage({ source: "2_" + clip, start: 0, end });
  for (const { release, receiver, tag } of passes) {
    const frame = release[1];
    const pivot = frames[frame];
    const player = pivot.players.find((p) => p.id === pivot.holder);
    const target = frames[tag].players.find((p) => p.id === receiver);
    const aim = [target.x, target.y].map((x) => Math.round(x * 2) / 2);
    for (const type of ["backhand", "forehand"]) {
      const { power, spin } = aimedPass(
        new Vector3(player.x, 0, player.y),
        target,
        type,
      );
      check(
        clip,
        frame,
        player,
        { id: player.id, at: play.pass.at, aim, power, spin, type },
        -1,
        [120, 240],
      );
    }
  }
}
writeFileSync("reports/throw-motion.csv", csvFormat(rows) + "\n");
