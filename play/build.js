import { catchFilms } from "./project-catches.js";
import { build } from "esbuild";
import { gzipSync } from "node:zlib";
import { csvParse, autoType } from "d3";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { referenceContacts } from "./contact-order.js";
import { matchup } from "./spacing.js";
import { passage, canLead } from "./recording.js";
import { scrimmages } from "./ultimate-track.js";
import { cutCases } from "./cut-cases.js";
import { bendOrder, receiverPoints } from "./bends.js";
import { pauseFrame } from "./o9.js";
import play from "../examples/lane.json" with { type: "json" };
import prefix from "../examples/lead-in.json" with { type: "json" };
import { defensiveLead } from "./pace-orders.js";
import airborne from "../examples/clip5-airborne.json" with { type: "json" };
import attempts from "../examples/registered.json" with { type: "json" };
import turns from "../examples/facing.json" with { type: "json" };
import openings from "../examples/opening.json" with { type: "json" };
import chases from "../examples/chase.json" with { type: "json" };
import { comparison } from "./check-whole.js";
import { broadcast, pincers, recordedPass, surfacePlan } from "./sweep-records.js";
import { receptionFilm } from "./project-strides.js";

execFileSync("git", [
  "diff",
  "--exit-code",
  "--ignore-submodules=none",
  "HEAD",
  "--",
  "upstream/disc",
]);
const revision = execFileSync("git", ["rev-parse", "HEAD:upstream/disc"], {
  encoding: "utf8",
}).trim();
const reference = passage(play);
const results = (name) =>
  csvParse(readFileSync("reports/" + name + ".csv", "utf8"), autoType);
const practice = process.argv[2] === "--catches";
const { engine, checks: controls } = JSON.parse(readFileSync("reports/surface-reviews.json", "utf8"));
const checks = practice ? controls : [...controls, ...pincers];
if (engine !== revision || !checks.includes("pace") || new Set(checks).size !== checks.length)
  throw Error("The moving-surface reviews require a matching engine and a complete running control");
const sweeps = checks.flatMap((method) => [120, 240].map((hz) =>
  recordedPass(method, hz, [...broadcast, ...pincers].includes(method) ? "rim" : "surface")));
const movie = (hz, methods) => receptionFilm(
  sweeps.filter((r) => methods.includes(r.summary.method)), hz,
  methods === controls ? results("turf") : methods.flatMap((name) => results(name + "-turf")),
);
const reviews = (report) => ["facing", "registered", "chase", "opening"].flatMap((method) =>
  results(method + "-" + report).map((r) => ({ ...r, method }))).concat(
  sweeps.flatMap((r) => report === "play" ? r.summary : r.runners),
);
const chaseGuide = ["check", "pursuit", "pursuit-check"].flatMap((name) =>
  results(name + "-poses").filter((p) => p.model === "soccer" && p.clip === 2 &&
    p.video >= 399 && p.video <= 438)
    .map(({ id, video, headU, headV }) => [id, video, headU, headV]));
const evidence = attempts.map((plan) => {
  const facing = turns.find((p) => p.clip === plan.clip && p.number === plan.number);
  if (!facing || JSON.stringify(plan.launch) !== JSON.stringify(facing.launch))
    throw Error("The turning comparison must use the same throw");
  const chase = chases.find((p) => p.clip === plan.clip && p.number === plan.number);
  if (chase && JSON.stringify(plan.launch) !== JSON.stringify(chase.launch))
    throw Error("The camera comparison must use the same throw");
  const opening = openings.find((p) => p.clip === plan.clip && p.number === plan.number);
  return { plan, facing, ...comparison(plan), chase, opening,
    ...(opening && Object.fromEntries(checks.map((method) => [method, surfacePlan(method)]))),
    earlyTrack: opening && comparison(opening, "opening").track,
    earlyPublished: opening && comparison(opening).track,
    chaseTrack: chase && comparison(chase, "chase").track };
});
import { receptionCard } from "./reception-card.js";
const orders = results("contact-order"),
  scores = results("contact-score");
const audits = results("receiver-audit");
const flags = results("ufa-flags");
const receivers = results("receptions")
  .filter((r) => !r.exclude)
  .map(({ clip, frame, id, targetX, targetZ }) => {
    if (![1, 2, 3, 4, 5].includes(clip))
      throw Error("Outside receiver development set");
    const source = passage({
      source: "2_" + clip,
      start: frame - 23,
      end: frame,
    });
    const positions = source.map((f) => f.players.find((p) => p.id === id));
    const audit = audits.find(
      (r) => r.clip === clip && r.frame === frame && r.id === id,
    );
    if (!audit) throw Error("Missing receiver audit");
    const extended =
      frame >= 33 && !audit.edge && !audit.fast
        ? passage({ source: "2_" + clip, start: frame - 33, end: frame })
        : null;
    const available = (frames) => frames && canLead(frames, id);
    return {
      crossingHelp:
        clip === 1 && frame === 113
          ? source.slice(-19).map((f) => f.players.find((p) => p.id === 5))
          : null,
      conflicts: referenceContacts(source, frame),
      card: receptionCard(orders, scores, clip, frame),
      extended: available(extended) ? matchup(extended) : null,
      pair: audit.fast || audit.edge ? null : matchup(source, true),
      flaggedIds: [
        ...new Set(
          flags
            .filter(
              (f) =>
                f.clip === clip && f.frame >= frame - 18 && f.frame <= frame,
            )
            .map((f) => f.id),
        ),
      ],
      audit,
      clip,
      frame,
      id,
      targetX,
      targetZ,
      cue: bendOrder(receiverPoints(positions.slice(5)), targetX, targetZ),
      lead: available(source) ? positions[0] : null,
      reference: positions.slice(5),
    };
  });
const lead = passage({ ...play, start: prefix.start, end: play.start });
const initial = lead[0];
initial.t = (prefix.start - play.start) / 10;
const motion = Array.from({ length: 20 }, (_, i) =>
  gzipSync(
    JSON.stringify(
      passage({ source: "2_" + (i + 1), start: 0, velocities: true }),
    ),
  ).toString("base64"),
);
const nagoya = Object.fromEntries(
  Array.from(scrimmages(), ({ clip, frames, ...metadata }) => [
    clip,
    { ...metadata, data: gzipSync(JSON.stringify(frames)).toString("base64") },
  ]),
);
const catchDrills = JSON.stringify(await catchFilms());
const bundle = await build({
  ...(practice ? {
    stdin: {
      contents: `import { catchesPanel } from "./play/catches-view.js";
document.getElementById("catchesPanel").hidden = false;
catchesPanel().show();`,
      resolveDir: process.cwd(),
    },
  } : { entryPoints: ["play/view.js"] }),
  bundle: true,
  format: "esm",
  write: false,
  minify: true,
  supported: { "template-literal": false },
  metafile: true,
  define: practice ? { CATCH_FILMS: catchDrills } : {
    PLAY_EVIDENCE: JSON.stringify(evidence),
    PLAY_RESULTS: JSON.stringify(reviews("play")),
    CATCH_FILMS: catchDrills,
    SURFACE_RECORDS: JSON.stringify({
      120: await movie(120, controls),
      240: await movie(240, controls),
      pincers: { 120: await movie(120, pincers), 240: await movie(240, pincers) },
    }),
    CHASE_GUIDE: JSON.stringify(chaseGuide),
    SHIRT_ANGLES: JSON.stringify(["facing", "chase", "opening", ...checks].flatMap((source) =>
      results(source + "-angles").filter((r) => r.supported && r.before != null && r.after != null)
        .map((r) => ({ ...r, source })))),
    DEFENSIVE_LEAD: JSON.stringify(defensiveLead(lead, prefix)),
    CUTTER_ROWS: JSON.stringify(results("cutter-possession")),
    APPROACH_ROWS: JSON.stringify(results("approach-possession")),
    LANE_ROWS: JSON.stringify(results("lane-possession")),
    HANDOFF_ROWS: JSON.stringify(results("handoff")),
    GRIP_TRIALS: JSON.stringify(results("grip-contest")),
    POSSESSION_ROWS: JSON.stringify(results("possession")),
    REFERENCE: JSON.stringify(reference),
    TRACKS: JSON.stringify(motion),
    CUT_CASES: JSON.stringify(cutCases()),
    CUT_OVERLAP: JSON.stringify(
      results("m03/overlap").filter((r) => r.status === "above"),
    ),
    SCRIMMAGES: JSON.stringify(nagoya),
    SWINGS: JSON.stringify(
      gzipSync(readFileSync("reports/swing-poses.json")).toString("base64"),
    ),
    PASS_SITES: JSON.stringify(
      results("return-arc")
        .filter((r) => r.lens === "fixed" && r.calibration === "both")
        .map(({ clip, pass, video, track, x, y, height }) => ({
          clip,
          pass,
          video,
          track,
          x,
          y,
          height,
        })),
    ),
    ARC_STARTS: JSON.stringify(airborne),
    ARC_PREFIX: JSON.stringify(passage({ source: "2_5", start: 16, end: 25 })),
    O10_CHECK: JSON.stringify(
      results("receiver-shadow")
        .filter(
          (r) =>
            r.camera === "fixed" &&
            r.id === 10 &&
            r.video >= 297 &&
            (r.clear === "True" || r.video === 333),
        )
        .map(
          ({
            frame,
            video,
            id,
            clear,
            trackX,
            trackY,
            x,
            y,
            discX,
            discY,
            toHeadXY,
            toTrackXY,
          }) => ({
            frame,
            video,
            id,
            clear: clear === "True",
            trackX,
            trackY,
            x,
            y,
            discX,
            discY,
            toHeadXY,
            toTrackXY,
          }),
        ),
    ),
    ARC_SITES: JSON.stringify(
      results("clip5-arc")
        .filter(
          (r) => r.lens === "fixed" && r.players === "both" && r.frame >= 297,
        )
        .map(({ x, y, height, frame }) => ({
          video: frame,
          x,
          y,
          height,
          t: ((frame - 264) * 1001) / 30000 - 1.1,
        })),
    ),
    ARC_TRACK: JSON.stringify(
      passage({ source: "2_5", start: 18, end: 37, velocities: true }),
    ),
    CAP_CHECK: JSON.stringify(
      results("camera-entry").find(
        (r) =>
          r.method === "source" &&
          r.phase === "opening" &&
          r.height === 1.7 &&
          r.radial === "False",
      ),
    ),
    RECEIVERS: JSON.stringify(receivers),
    EARLY: JSON.stringify(initial),
    PAUSE_LINEUP: JSON.stringify(
      passage({ ...play, start: pauseFrame, end: pauseFrame })[0],
    ),
    REVISION: JSON.stringify(revision),
    CONTEST: JSON.stringify(results("contest")),
    PAIR: JSON.stringify(results("pair-contest")),
    SETTLED: JSON.stringify([
      ...results("settled-contest"),
      ...results("settled-pair-contest"),
    ]),
  },
});
const licenses = new Set(["upstream/disc"]);
for (const [file, info] of Object.entries(
  Object.values(bundle.metafile.outputs)[0].inputs,
)) {
  if (info.bytesInOutput && file.startsWith("node_modules/"))
    licenses.add(
      file
        .split("/")
        .slice(0, file.startsWith("node_modules/@") ? 3 : 2)
        .join("/"),
    );
}
const read = (path) => readFileSync(path, "utf8");
const credits =
  read("LICENSE") +
  "\n\nUltimateTrack · Nagoya University scrimmage · https://github.com/shunsuke-iwashita/VTCS\n" +
  read("upstream/VTCS/LICENSE.md").replace(/[ \t]+$/gm, "") +
  "\n\n" +
  [...licenses].map((dir) => dir + "\n" + read(dir + "/LICENSE")).join("\n");
const shell = read("play/index.html");
const page = practice ? shell.slice(0, shell.indexOf("<main>") + 6)
  .replace("<title>Ultimate Frisbee Simulator", "<title>Catch practice · Ultimate") +
  "\nCATCH_PANEL\n" + shell.slice(shell.indexOf("<details><summary>Project licence")) : shell;
if (practice) mkdirSync("artifacts", { recursive: true });
writeFileSync(
  practice ? "artifacts/Catch-practice.html" : "Play.html",
  page
    .replace("PHYSICS_PANEL", () => read("play/physics.html"))
    .replace("CATCH_PANEL", () => practice ?
      read("play/catches.html").replace('href="#hands"', 'href="../Play.html#hands"') :
      read("play/catches.html"))
    .replace("STEREO_PANEL", () => read("play/stereo.html"))
    .replace("MOTION_PANEL", () => read("play/motion.html"))
    .replace("CUT_PANEL", () => read("play/cut.html"))
    .replace("FLIGHT_PANEL", () => read("play/flight.html"))
    .replace("READ_PANEL", () => read("play/read.html"))
    .replace("SWING_PANEL", () => read("play/swing.html"))
    .replace("CREDITS", () =>
      credits.replaceAll("&", "&amp;").replaceAll("<", "&lt;"),
    )
    .replace("BUNDLE", () => bundle.outputFiles[0].text)
    .replaceAll("\r\n", "\n"),
);
