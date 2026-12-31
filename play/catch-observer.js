// A skinned triangle is named for its strongest joint. A label can locate
// the first overlap but cannot establish pressure, control or a legal catch.
export function handOverlap({ technique, hands, parts, t, aim, lead }) {
  const at = Math.round((aim - lead) * 120) / 120;
  if (!technique || t <= at) return "Before reach";
  const labels = (parts ?? "").split(" ").filter(Boolean);
  const involved = new Set();
  for (const label of labels) {
    const hand = /^(?:thumb|index|middle|ring|pinky|hand)\d*_([LR])$/i.exec(label);
    if (!hand) return "Other body part";
    involved.add(hand[1]);
  }
  if (!involved.size) return "No hand";
  if (hands === "both") return involved.size === 2 ? "Both hands" : "One of two";
  return involved.size === 1 && involved.has(hands) ? "Reaching hand" : "Other hand";
}

// Choose a reach to inspect at first contact. A two-hand attempt can
// meet the rim one hand at a time. No post-contact state is available.
export function reachedOnBothClocks([a, b, ...others]) {
  return !!b && !others.length && a.hz === 120 && b.hz === 240 &&
    ["clip", "pass", "id", "receiver", "aim", "lead", "turn", "kind", "technique", "hands"]
      .every((key) => a[key] === b[key]) &&
    ["_L", "_R"].some((suffix) => a.parts?.includes(suffix) && b.parts?.includes(suffix)) &&
    [a, b].every((row) => !row.blocked && row.warning && row.inWindow && row.intersection &&
      ["Reaching hand", "One of two", "Both hands"].includes(handOverlap(row)));
}
