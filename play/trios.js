import { autoType, csvParse } from "d3";
import { readFileSync } from "node:fs";
export const plays = csvParse(
  readFileSync("reports/contact-order.csv", "utf8"),
  autoType,
).filter(
  (r) =>
    r.engine === "disc" &&
    r.registration === [r.id, r.defense, r.third].join("-"),
);
if (plays.length !== 22) throw Error("Incomplete reception corpus");
