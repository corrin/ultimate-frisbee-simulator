import { squareTrials } from "./square.js";
process.stdout.write(
  JSON.stringify(squareTrials(process.argv[2], process.argv[3] === "tracked")),
);
