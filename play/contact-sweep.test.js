import { assistedStop } from "./lane-fixtures.js";
import test from "node:test";
import assert from "node:assert/strict";
import { reviewContact, cover } from "./run.js";
import { capturePass, contest, possessionReview } from "./contest.js";
import { settled } from "./disc.js";
import { passage } from "./recording.js";
import play from "../examples/lane.json" with { type: "json" };

test("an off-disc crossing between clear samples needs review in either roster order", () => {
  const pair = (x, y) => [
    { id: 4, x: 0, y: 0, radius: 0.3 },
    { id: 13, x, y, radius: 0.3 },
  ];
  const t = 1 / 120;
  const start = pair(-0.04, 0.599);
  const end = pair(0.04, 0.599);
  assert.equal(reviewContact(start, 0), undefined);
  assert.equal(reviewContact(end, t), undefined);
  assert.deepEqual(reviewContact(end, t, start.toReversed()), {
    kind: "Review contact",
    ids: [4, 13],
    distance: 0.599,
    t,
  });
  assert.equal(
    reviewContact(pair(0.04, 0.601), t, pair(-0.04, 0.601)),
    undefined,
  );
  assert.throws(() => reviewContact(end, t, start.slice(1)), /roster/);
});
test("only events through the ruling and current replay time can dispute possession", () => {
  const r = { outcome: "completion", t: 1.75, holder: 2 };
  assert.equal(
    possessionReview({ contact: { t: 1.76 }, firstShift: 1.8 }, r),
    undefined,
  );
  assert.equal(possessionReview({ contact: { t: 1.75 } }, r, 1.74), undefined);
  assert.equal(possessionReview({ contact: { t: 1.75 } }, r), "contact");
  assert.equal(possessionReview({ firstShift: 1.7 }, r), "foot shift");
  assert.equal(possessionReview({}, { ...r, call: "strip" }), "call");
});
test("the spacing assist changes a disputed D1 completion into an interception", () => {
  const trace = capturePass(passage(play)[0], cover(play, 0.5), settled);
  const trial = contest(trace, 394065380);
  assert.equal(trial.outcome, "completion");
  assert.equal(possessionReview(trace, trial), "contact");
  const comparison = capturePass(passage(play)[0], cover(play, 0.5), assistedStop);
  const raw = contest(comparison, 394065380);
  assert.equal(raw.outcome, "interception");
  assert.equal(possessionReview(comparison, raw), "contact");
});
