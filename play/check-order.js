import { csvParse, autoType, csvFormat } from "d3";
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { challengers, scoreReceptions, summary } from "./contact-score.js";
import { passage } from "./recording.js";
import { compareContact, referenceContacts } from "./contact-order.js";
for (const [name, commit] of [
  ["disc", "eddbffef66be01c21e28a91253151da7a19115e6"],
  ["ultimate-sim", "f7a2c193130e01f2bc6bd22e7f5e0e8cf28fcc8e"],
]) {
  const git = (...args) =>
    execFileSync("git", ["-C", "upstream/" + name, ...args], {
      encoding: "utf8",
    }).trim();
  if (
    git("rev-parse", "HEAD") !== commit ||
    git("status", "--porcelain", "--", "src")
  )
    throw Error("Expected pinned " + name);
}
const read = (name) =>
  csvParse(readFileSync("reports/" + name + ".csv", "utf8"), autoType);
const flags = read("ufa-flags");
const rows = [],
  conflicts = [];
for (const { clip, frame, id, defense, variant } of read("spacing")) {
  if (variant !== "turn") continue;
  const source = passage({
    source: "2_" + clip,
    start: frame - 23,
    end: frame,
  });
  const last = source.at(-1).players;
  const cutter = last.find((p) => p.id === id);
  const distance = (p) => Math.hypot(p.x - cutter.x, p.y - cutter.y);
  const third = last
    .filter((p) => p.team === 1 && p.id !== defense)
    .sort((a, b) => distance(a) - distance(b))[0].id;
  const trio = [id, defense, third];
  const hits = referenceContacts(source, frame).filter(
    (r) => trio.includes(r.a) && trio.includes(r.b),
  );
  conflicts.push(...hits.map((hit) => ({ clip, transfer: frame, ...hit })));
  const tracking =
    hits.length > 0 ||
    flags.some(
      (f) =>
        f.clip === clip &&
        [id, defense, third].includes(f.id) &&
        f.frame >= frame - 18 &&
        f.frame <= frame,
    );
  for (const r of compareContact(source, third))
    rows.push({ clip, frame, tracking, ...r });
}
writeFileSync("reports/reference-contact.csv", csvFormat(conflicts) + "\n");
writeFileSync("reports/contact-order.csv", csvFormat(rows) + "\n");
const scores = challengers.flatMap((challenger) => {
  const group = scoreReceptions(rows, challenger);
  if (group.length !== 22) throw Error("Incomplete reception corpus");
  console.log(challenger, summary(group));
  return group;
});
writeFileSync("reports/contact-score.csv", csvFormat(scores) + "\n");
