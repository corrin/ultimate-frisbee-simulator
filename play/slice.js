import { csvFormat } from "d3";
import { passage } from "./recording.js";
import { replaySlice } from "./motion.js";
export * from "./motion.js";

if (import.meta.main) {
  const [
    source,
    start,
    end,
    script,
    release,
    opening = "stride",
    from = "clip",
  ] = process.argv.slice(2);
  if (!/^2_([1-9]|1[0-9]|20)$/.test(source))
    throw Error("Expected Q2 source, first and last frame");
  const frames = passage({ source, start: 0, velocities: true });
  if (!["clip", "slice"].includes(from))
    throw Error("Expected clip or slice origin");
  const { states, attempts, contact, shifts } = replaySlice(
    frames,
    Number(start),
    Number(end),
    from === "slice" ? Number(start) : 0,
    script,
    !release || release === "-" ? undefined : release.split(",").map(Number),
    undefined,
    opening,
  );
  if (contact || shifts) console.error("Review movement", { contact, shifts });
  for (const a of attempts) if (a.blocked) console.error("Blocked release", a);
  console.log(csvFormat(states));
}
