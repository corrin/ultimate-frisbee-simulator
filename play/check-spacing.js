import { csvParse, autoType, csvFormat, mean } from "d3";
import { readFileSync, writeFileSync } from "node:fs";
import { passage, canLead } from "./recording.js";
import { matchup, playMatchup, variants } from "./spacing.js";
const read = (name) =>
  csvParse(readFileSync("reports/" + name + ".csv", "utf8"), autoType);
const flags = read("ufa-flags");
for (const sprint of [false, true])
  for (const leading of [false, true]) {
    const rows = [];
    for (const { clip, frame, id, fast, edge } of read("receiver-audit")) {
      if (fast || edge) continue;
      if (clip < 1 || clip > 5) throw Error("Outside development clips");
      const source = passage({
        source: "2_" + clip,
        start: frame - 23,
        end: frame,
      });
      if (leading && !canLead(source, id)) continue;
      const pair = matchup(source);
      if (pair[0].order.id !== id) throw Error("Receiver mismatch");
      const defense = pair[1].order.id;
      const flagged = flags.some(
        (f) =>
          f.clip === clip &&
          f.id === defense &&
          f.frame >= frame - 18 &&
          f.frame <= frame,
      );
      const results = variants.map((turn) =>
        playMatchup(pair, turn, leading, sprint),
      );
      const warning = (r) => r.contact || r.shifts || r.cutExits.length;
      const review = flagged || results.slice(0, 2).some(warning);
      const reviewFour = flagged || results.some(warning);
      for (const [i, r] of results.entries()) {
        const { recorded: a, simulated: b } = r;
        rows.push({
          clip,
          frame,
          id,
          defense,
          variant: variants[i],
          flagged,
          review,
          reviewFour,
          contact: r.contact?.t,
          shifts: r.shifts,
          cutExits: r.cutExits.length,
          firstExit: r.cutExits[0]?.t,
          recordedGap: a.gap,
          gap: b.gap,
          error: r.error,
          p95: r.p95,
          recordedO: a.cutter,
          entryO: b.cutter,
          recordedD: a.defender,
          entryD: b.defender,
        });
      }
    }
    writeFileSync(
      "reports/spacing" +
        (sprint ? "-sprint" : "") +
        (leading ? "-starts" : "") +
        ".csv",
      csvFormat(rows) + "\n",
    );
    for (const variant of variants)
      for (const clean of ["all", "review", "reviewFour"]) {
        const group = rows.filter(
          (r) => r.variant === variant && (clean === "all" || !r[clean]),
        );
        console.log(
          variant,
          sprint,
          leading,
          clean,
          group.length,
          mean(group, (r) => r.error),
          mean(group, (r) => r.p95),
        );
        for (const side of ["O", "D"]) {
          const entries = group.map((r) => [
            r["recorded" + side],
            r["entry" + side],
          ]);
          const both = entries.filter(([a, b]) => a != null && b != null);
          console.log(
            side,
            both.length,
            mean(both, ([a, b]) => Math.abs(a - b)),
            "miss",
            entries.filter(([a, b]) => a != null && b == null).length,
            "extra",
            entries.filter(([a, b]) => a == null && b != null).length,
          );
        }
      }
  }
