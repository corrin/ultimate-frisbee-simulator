import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { csvParse, csvFormat, autoType, groups, extent } from "d3";
import {
  compareContact,
  nearestGaps,
  referenceContacts,
} from "./contact-order.js";
import { passage } from "./recording.js";

test("the help defender can close the lane before the transfer defender", () => {
  const cutter = [
    { x: 1, y: 1 },
    { x: 2, y: 2 },
  ];
  const mark = [
    { x: 4, y: 5 },
    { x: 2, y: 3 },
  ];
  const help = [
    { x: 1, y: 3 },
    { x: 5, y: 6 },
  ];
  assert.deepEqual(nearestGaps([cutter, mark, help]), [2, 1]);
  assert.deepEqual(nearestGaps([cutter, help, mark]), [2, 1]);
});

test("both upstream motors replay all six registrations at the recording clock", () => {
  const data = csvParse(
    readFileSync("reports/contact-order.csv", "utf8"),
    autoType,
  );
  const cases = groups(data, (r) => r.clip + "/" + r.frame);
  assert.equal(cases.length, 22);
  for (const [, rows] of cases) {
    const { clip, frame, third } = rows[0];
    const source = passage({
      source: "2_" + clip,
      start: frame - 23,
      end: frame,
    });
    const actual = compareContact(source, third);
    assert.equal(rows.length, 6 * (challengers.length + 1));
    assert.equal(csvFormat(actual), csvFormat(rows, Object.keys(actual[0])));
    for (const [engine, runs] of groups(actual, (r) => r.engine)) {
      assert.equal(new Set(runs.map((r) => r.registration)).size, 6);
      for (const r of runs) {
        assert.ok(r.nearestGap <= r.gap);
        assert.ok(Number.isFinite(r.nearestP95));
      }
      if (engine === "lab") assert.ok(runs.every((r) => r.shifts === null));
      else assert.ok(runs.every((r) => r.change === 0));
      if (clip === 1 && frame === 113) {
        assert.equal(third, 5);
        assert.ok(runs.every((r) => r.contact != null));
        const entries = runs.filter((r) => r.entry !== null);
        assert.equal(entries.length, engine === "disc" ? 6 : 0);
        assert.ok(entries.every((r) => r.entry === 1.8));
        const [lo, hi] = extent(runs, (r) => r.gap);
        if (engine === "visual") {
          assert.equal(runs[0].nearestP95.toFixed(3), "0.368");
          assert.equal(runs[0].gapP95.toFixed(3), "0.476");
        }
        if (engine === "disc") {
          assert.equal(runs[0].nearestP95.toFixed(3), "0.642");
          assert.equal(runs[0].gapP95.toFixed(3), "0.878");
          assert.ok(runs.every((r) => r.cutImpulses === 2));
        }
        if (engine === "lab") assert.ok(hi - lo > 0.2);
        else assert.equal(hi, lo);
      }
    }
  }
});

import { challengers, scoreReceptions, summary } from "./contact-score.js";
test("comparison scores each recording once and rejects incomplete opponents", () => {
  const runs = csvParse(
    readFileSync("reports/contact-order.csv", "utf8"),
    autoType,
  );
  const scores = scoreReceptions(runs);
  const visual = scoreReceptions(runs, "visual");
  assert.equal(
    csvFormat(challengers.flatMap((name) => scoreReceptions(runs, name))) +
      "\n",
    readFileSync("reports/contact-score.csv", "utf8").replaceAll("\r\n", "\n"),
  );
  assert.equal(scores.length, 22);
  assert.ok(scores.every((r) => r.review && r.candidatePlant === "unknown"));
  const { win, loss, tie } = summary(scores);
  assert.equal(win + loss + tie, 22);
  assert.throws(() => scoreReceptions(runs.slice(1)), /Mismatched/);
  assert.equal(visual.length, 22);
  assert.deepEqual(
    scores.filter((r) => r.candidateUnstable).map((r) => r.frame),
    [113],
  );
  assert.equal(summary(visual).candidateUnstable, 0);
  assert.equal(summary(visual).sharedEntries, 15);
  assert.ok(visual.every((r) => r.review));
  assert.ok(challengers.flatMap((name) => scoreReceptions(runs, name))
    .every((r) => r.review || (!r.discCut && r.candidateCut === false)));
  assert.ok(
    visual
      .filter((r) => r.candidateMiss)
      .every((r) => r.candidateTiming === null),
  );
  const missing = runs.map((r) => ({ ...r }));
  delete missing[0].nearestP95;
  assert.throws(() => scoreReceptions(missing), /Invalid spacing/);
  const bad = runs.slice(0, 12);
  bad[0] = { ...bad[0], registration: bad[1].registration };
  assert.throws(() => scoreReceptions(bad), /Incomplete/);
});

import { labArrival } from "./lab-contest.js";
test("Cutting Lab passes a speed request without changing body feedback or target", () => {
  const body = Object.freeze({ x: 59.32, y: 39.04, vx: 0, vy: 0 });
  const order = Object.freeze({
    id: 6,
    mode: "run",
    targetX: 62.5,
    targetZ: 39.5,
  });
  const { desiredSpeed, arriveRadius, ...aim } = labArrival(body, order);
  assert.deepEqual(aim, order);
  assert.ok(desiredSpeed > 0 && Number.isFinite(desiredSpeed));
  assert.equal(arriveRadius, 0);
  assert.equal(
    labArrival(body, { ...order, targetX: body.x, targetZ: body.y })
      .desiredSpeed,
    0,
  );
});

test("combination results keep missed receptions visible beside spacing improvements", () => {
  const runs = csvParse(
    readFileSync("reports/contact-order.csv", "utf8"),
    autoType,
  );
  for (const name of ["labDefense", "labSpeed", "stopAll"]) {
    const scored = scoreReceptions(runs, name);
    const result = summary(scored);
    assert.equal(result.plays, 22);
    assert.equal(result.candidateMiss, name === "labSpeed" ? 8 : 7);
    assert.ok(result.candidate < result.disc);
    assert.equal(result.candidateUnstable, 0);
    assert.equal(scored.filter((r) => r.candidatePlant === "shift").length, 0);
  }
});
import { playMatchup, matchup } from "./spacing.js";
import { labDefense, labHeading } from "./lab-contest.js";
import { mean, quantile } from "d3";

test("combined defense preserves champion orders and reports every team approach", () => {
  const rows = csvParse(
    readFileSync("reports/combined-roster.csv", "utf8"),
    autoType,
  );
  assert.equal(rows.length, 44);
  for (const row of rows) {
    const { clip, frame, variant } = row;
    const frames = passage({
      source: "2_" + clip,
      start: frame - 23,
      end: frame,
    });
    const actors = matchup(frames, true);
    for (const [name, arrival] of [
      ["disc", true],
      ["labDefense", labDefense],
      ["heading", { heading: labHeading }],
      ["headingDefense", { heading: labHeading, defenseOnly: true }],
    ]) {
      const run = playMatchup(actors, variant, false, false, "stop", arrival);
      assert.equal(row[name], run.p95);
      assert.equal(row[name + "Entry"], run.simulated.cutter);
      assert.equal(row[name + "Shifts"], run.shifts);
      assert.equal(row[name + "CutImpulses"], run.cutExits.length);
      if (name !== "disc" && run.cutExits.length) assert.ok(row[name + "Review"]);
      assert.equal(row[name + "Contact"], run.contact?.t ?? null);
      const errors = run.tracks.map((track) =>
        quantile(
          track.map((p, i) => {
            const q = frames[5 + i].players.find((r) => r.id === p.id);
            return Math.hypot(p.x - q.x, p.y - q.y);
          }),
          0.95,
        ),
      );
      assert.equal(row[name + "Team"], mean(errors));
      assert.equal(row[name + "Worst"], Math.max(...errors));
    }
  }
  assert.equal(rows.filter((r) => r.labDefenseTeam < r.discTeam).length, 38);
  assert.ok(rows.every((r) => r.headingShifts === 0));
  assert.equal(rows.filter((r) => r.headingEntry == null).length, 15);
  assert.equal(rows.filter((r) => r.headingDefenseEntry == null).length, 13);
  assert.equal(labDefense({}, {}, 0), null);
});
import { matchesCard, receptionCard } from "./reception-card.js";
test("only matching champion commands can display a three-player scorecard", () => {
  const read = (file) =>
    csvParse(readFileSync("reports/" + file + ".csv", "utf8"), autoType);
  const orders = read("contact-order"),
    scores = read("contact-score");
  for (const { clip, frame, id, fast, edge } of read("receiver-audit")) {
    const card = receptionCard(orders, scores, clip, frame);
    if (fast || edge) {
      assert.equal(card, null);
      continue;
    }
    assert.equal(card.id, id);
    const source = passage({
      source: "2_" + clip,
      start: frame - 23,
      end: frame,
    });
    const actors = matchup(source, true).filter((r) =>
      [id, card.defense, card.third].includes(r.order.id),
    );
    const replay = playMatchup(actors, "turn");
    assert.ok(matchesCard(card, actors, "turn", "stop", replay));
    assert.ok(!matchesCard(card, actors, "direct", "stop", replay));
    assert.ok(!matchesCard(card, actors, "turn", "native", replay));
    assert.ok(!matchesCard(card, actors.slice(0, 2), "turn", "stop", replay));
    assert.equal(card.rows.length, challengers.length + 1);
    if (clip === 1 && frame === 113)
      assert.equal(
        card.rows.find((r) => r.name === "Disc · contact only").entries,
        6,
      );
  }
});

test("O6 timing alone hides the loss of coverage with a longer approach", () => {
  const source = passage({ source: "2_1", start: 80, end: 113 });
  for (const lead of [0, 5, 15]) {
    const trio = matchup(source.slice(-(19 + (lead || 5))), true).filter((r) =>
      [5, 6, 12].includes(r.order.id),
    );
    assert.deepEqual(
      trio.map((r) => r.order.id),
      [6, 12, 5],
    );
    for (const sprint of [false, true]) {
      for (const brake of ["stop", "arrival", "native"]) {
        const run = playMatchup(trio, "turn", lead > 0, sprint, brake);
        assert.equal(run.recorded.cutter, 1.6);
        assert.ok(run.contact);
        assert.equal(run.shifts, 0);
        if (lead < 15) {
          assert.equal(run.simulated.cutter, !lead && brake === "stop" ? 1.8 : null);
          if (!lead) assert.ok(run.cutExits.length);
          continue;
        }
        const onTime = !sprint && brake !== "stop";
        assert.equal(run.simulated.cutter, brake === "stop" ? 1.5 : onTime ? 1.6 : 1.7);
        assert.ok(run.cutExits.length > 0);
        assert.ok(run.error > 1);
        if (onTime) {
          assert.equal(run.simulated.gap.toFixed(3), brake === "arrival" ? "2.102" : "2.172");
          assert.equal(run.recorded.gap.toFixed(3), "0.640");
        }
      }
    }
  }
});

test("the recorded trio conflicts stay visible before judging any engine", () => {
  const controls = csvParse(
    readFileSync("reports/contact-order.csv", "utf8"),
    autoType,
  ).filter(
    (r) =>
      r.engine === "disc" &&
      r.registration === [r.id, r.defense, r.third].join("-"),
  );
  const hits = controls.flatMap(
    ({ clip, frame, id, defense, third, tracking }) => {
      const source = passage({
        source: "2_" + clip,
        start: frame - 23,
        end: frame,
      });
      const ids = [id, defense, third];
      const overlap = referenceContacts(source, frame).filter(
        (r) => ids.includes(r.a) && ids.includes(r.b),
      );
      if (overlap.length) assert.equal(tracking, true);
      return overlap.map((r) => ({ clip, transfer: frame, ...r }));
    },
  );
  assert.equal(
    csvFormat(hits),
    readFileSync("reports/reference-contact.csv", "utf8")
      .trim()
      .replaceAll("\r\n", "\n"),
  );
  assert.deepEqual(
    hits.map((r) => r.frame),
    [102, 68, 69, 70, 71, 72],
  );
  assert.deepEqual(
    [hits[0].a, hits[0].b, hits[0].distance.toFixed(3)],
    [5, 6, "0.348"],
  );
});
