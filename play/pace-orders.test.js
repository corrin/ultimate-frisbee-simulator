import test from "node:test";
import assert from "node:assert/strict";
import { paceOrders, pacedLane } from "./pace-orders.js";
import { passage } from "./recording.js";
import play from "../examples/lane.json" with { type: "json" };

test("lane pace changes only the gait of each existing decision", () => {
  const ref = passage(play);
  const inferred = pacedLane(ref, play);
  const keep = ({ moves, ...rest }) => ({
    ...rest,
    moves: moves.map((m) => m.slice(0, 4)),
  });
  assert.deepEqual(keep(inferred), keep(play));
  assert.deepEqual(
    pacedLane(
      ref.map((f) => ({ ...f, players: f.players.toReversed() })),
      play,
    ),
    inferred,
  );
  assert.equal(inferred.moves.find((m) => m[1] === 2)[4], "jog");
  assert.equal(play.moves.find((m) => m[1] === 2)[4], "run");
});
test("each cut ends at the next cue and missing data cannot imply a stationary cutter", () => {
  const track = {
    id: 5,
    points: [
      [0, 0],
      [0, 0],
      [1, 0],
    ],
    orders: [
      [0, 1, 0],
      [1, 3, 0],
    ],
  };
  assert.deepEqual(paceOrders(track), [
    [0, 5, 1, 0, "idle"],
    [1, 5, 3, 0, "sprint"],
  ]);
  assert.throws(
    () =>
      paceOrders({
        ...track,
        points: [
          [0, 0],
          [null, 0],
          [1, 0],
        ],
      }),
    /Incomplete/,
  );
  assert.throws(() => paceOrders({ ...track, orders: [[2, 1, 0]] }), /Invalid/);
});
