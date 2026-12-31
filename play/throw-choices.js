import { group, least } from "d3";
import sites from "../reports/release-site.json" with { type: "json" };
import transfers from "../reports/cross-launch.json" with { type: "json" };
import { fittedLaunch, throwRequest } from "./throw-order.js";

export function savedThrow(plan, file) {
  const order = JSON.parse(file);
  throwRequest(order);
  return { position: plan.launch.position, order };
}

export function saveOrder({ clip, number }, { order }) {
  throwRequest(order);
  const link = document.createElement("a");
  const file = JSON.stringify(order, null, 2) + "\n";
  link.href = URL.createObjectURL(new Blob([file], { type: "application/json" }));
  link.download = "UFA-" + clip + "-" + number + "-" + order.hand + "-" + order.type + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function sameStateTrials(plan) {
  return transfers.filter((r) => r.clip === plan.clip && r.number === plan.number);
}

export function throwChoices(plan, mode) {
  if (!["shared", "transfer", "separate"].includes(mode)) throw Error("Invalid release comparison");
  const same = (r) => r.clip === plan.clip && r.number === plan.number;
  const pool = sites.filter((r) => same(r) && r.shared === (mode === "shared"));
  const key = (r) => (r.hand ?? "R") + "-" + r.style;
  const options = group(pool.filter((r) => r.status === "airborne"), key);
  const card = (launch, label) => ({
    launch, label, id: launch.order.hand + "-" + launch.order.type,
  });
  const team = card(plan.launch, "Team replay");
  const choices = [team];
  for (const [id, cases] of options) {
    if (id === team.id) continue;
    const launch = fittedLaunch(least(cases, (r) => r.worst));
    if (mode === "transfer") launch.position = plan.launch.position;
    choices.push(card(launch));
  }
  return choices;
}
