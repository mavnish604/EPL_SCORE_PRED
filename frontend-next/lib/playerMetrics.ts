export function statValue(value: unknown) {
  return typeof value === "number" && Number.isFinite(value)
    ? value.toLocaleString("en-GB", { maximumFractionDigits: 3 }) : "—";
}

const metricLabels: Record<string, string> = {
  avg_rating: "Average rating", xa: "Expected assists", npxg: "Non-penalty expected goals", sot: "Shots on target",
  xg_chain: "xG chain", xg_buildup: "xG buildup", succ_dribbles: "Successful dribbles",
  psxg_minus_ga: "Post-shot xG minus goals conceded", goal_conversion_rate: "Goal conversion",
};

export function metricLabel(field: string) {
  const key = field.replace(/_(p90|pct)$/, "");
  if (metricLabels[key]) return metricLabels[key];
  const words = key.replaceAll("_plus_", " + ").replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

