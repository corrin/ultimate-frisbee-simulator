import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { autoType, csvParse, groups } from "d3";

const read = (file) =>
  csvParse(readFileSync("reports/" + file + ".csv", "utf8"), autoType);
for (const [sport, file, count, allowed] of [
  ["Ultimate", "lab-routes", 27, /^Q2-[1-5]$/],
  ["Football", "lab-football-routes", 12, /^(J03WMX|J03WN1)$/],
])
  test(
    sport +
      " development cuts preserve the reactive control and the same route request",
    () => {
      const original = read("lab-cuts").filter((r) => r.sport === sport);
      const cases = groups(read(file), (r) => r.cut);
      assert.equal(cases.length, count);
      for (const [id, runs] of cases) {
        const source = original[id - 1];
        assert.match(source.match, allowed);
        assert.equal(runs.length, 4);
        for (const row of runs) {
          for (const key of [
            "match",
            "player",
            "pace",
            "angle",
            "entry",
            "degrees",
            "exit",
          ])
            assert.equal(row[key], source[key]);
          assert.ok(
            Number.isFinite(row.meanGap) && Number.isFinite(row.baselineGap),
          );
          if (row.seconds === null || row.simSeconds === null)
            assert.equal(row.timing, null);
        }
        for (const hold of [true, false]) {
          const pair = runs.filter((r) => r.hold === hold);
          assert.deepEqual(
            pair.map((r) => r.planned),
            [false, true],
          );
          assert.equal(pair[0].baselineGap, pair[1].baselineGap);
        }
        assert.equal(runs[0].simExit, source.simExit);
        assert.equal(runs[0].simDegrees, source.simDegrees);
      }
    },
  );
