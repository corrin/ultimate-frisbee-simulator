import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { csvFormat } from "d3";
import prior from "../examples/whole-play.json" with { type: "json" };
import registered from "../examples/registered.json" with { type: "json" };
import fits from "../reports/whole-play-fits.json" with { type: "json" };
import { fittedLaunch, openingFlight, throwAtRelease, throwRequest } from "./throw-order.js";
import { options } from "./check-throw-orders.js";
import { savedThrow, throwChoices } from "./throw-choices.js";
import { isolatedThrow, observations, releaseDetails } from "./throw-order.js";
import { comparison } from "./check-whole.js";

test("the thrower can ask for a release but cannot choose its site or the flight state", () => {
  const { launch } = registered[2];
  const req = throwRequest(launch.order);
  assert.ok(!("from" in req) && !("velocity" in req));
  for (const extra of [
    { from: launch.position }, { speed: 7 }, { type: "invented" },
    { power: 1.01 }, { spin: -1 }, { bank: Infinity }, { hand: "Z" },
    { angle: -8 }, { heading: NaN }, { aim: [0, 1] }, { path: [] }, { type: ["push"] },
  ]) {
    assert.throws(() => throwRequest({ ...launch.order, ...extra }), /throw order/);
  }
  assert.throws(() => throwAtRelease({ order: launch.order }), /release position/);
  assert.throws(() => openingFlight({ launch, flight: prior[2].flight }), /combine/);
  const first = throwAtRelease(launch);
  const second = throwAtRelease({ order: launch.order, position: [40, 1.2, 13] });
  assert.deepEqual(second.state.pos.toArray(), [40, 1.2, 13]);
  assert.equal(second.mode, "flight");
  for (const k of ["vel", "orient", "omega"]) assert.ok(first.state[k].equals(second.state[k]));
});

test("an exported order travels between release sites without the film or a flight state", () => {
  const [p, q] = registered;
  const file = JSON.stringify(p.launch.order);
  assert.deepEqual(savedThrow(p, file), p.launch);
  assert.deepEqual(savedThrow(q, file), { position: q.launch.position, order: p.launch.order });
  assert.throws(() => savedThrow(p, JSON.stringify({ ...p.launch.order, position: p.launch.position })));
  assert.throws(() => savedThrow(p, JSON.stringify(prior[0].flight)));
});

test("orders from one fixed site can fit the same O12 pass with either hand and either spin", () => {
  for (const plan of registered) {
    const views = observations(plan, comparison(plan).check);
    const choices = throwChoices(plan, "shared");
    assert.deepEqual(choices[0].launch, plan.launch);
    assert.equal(new Set(choices.map((r) => r.id)).size, choices.length);
    for (const { launch } of choices) {
      assert.deepEqual(launch.position, plan.launch.position);
      for (const hz of [120, 240]) {
        const { ground, exposures } = isolatedThrow(launch, views, hz);
        assert.equal(ground, null);
        assert.equal(exposures.length, views.length);
        const peak = Math.max(...exposures.map((e) => e.miss));
        if (plan.clip === 2) assert.ok(peak < 0.077);
        if (plan.number === 1) assert.ok(peak > 0.20);
      }
    }
    if (plan.clip === 2) {
      assert.equal(choices.length, 6);
      const rpm = choices.map((r) => releaseDetails(r.launch).rpm);
      assert.ok(Math.min(...rpm) < 0 && Math.max(...rpm) > 0);
    }
    for (const c of throwChoices(plan, "transfer")) {
      const separate = throwChoices(plan, "separate").find((r) => r.id === c.id);
      assert.deepEqual(c.launch.order, separate.launch.order);
      assert.deepEqual(c.launch.position, plan.launch.position);
    }
  }
});

test("one command recreates every fitted opening from the release site", () => {
  assert.equal(registered.length, 4);
  for (const [i, plan] of registered.entries()) {
    assert.equal(plan.flight, undefined);
    assert.deepEqual(plan.launch, fittedLaunch(fits[i].attempts[fits[i].choice]));
    assert.deepEqual(openingFlight(plan), prior[i].flight);
  }
});

test("repeating an order is exact even when opposite spins fit the same film", () => {
  const rows = options();
  assert.equal(rows.length, 4 * 3 * 2 * 2);
  assert.equal(csvFormat(rows), readFileSync("reports/throw-orders.csv", "utf8").trim().replaceAll("\r\n", "\n"));
  for (const hz of [120, 240]) {
    const selected = rows.filter((r) => r.hz === hz && r.selected);
    assert.equal(selected.length, 4);
    for (const row of selected) {
      assert.equal(row.ground, null);
      assert.equal(row.seen, row.expected);
      assert.equal(row.siteDistance, 0);
      assert.equal(row.sharedPeak, row.worst);
      assert.ok(row.repeatTicks > hz / 2);
      assert.equal(row.worst < 0.10, row.pass !== 1);
    }
    const o12 = rows.filter((r) => r.clip === 2 && r.hz === hz && r.seen === 33 &&
      r.worst < 0.067 && r.sharedSeen === 33 && r.sharedPeak < 0.085);
    assert.ok(o12.some((r) => r.type === "backhand" && r.rpm < -590));
    assert.ok(o12.some((r) => r.type === "forehand" && r.rpm > 530));
  }
});
