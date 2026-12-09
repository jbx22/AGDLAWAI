export const RISK_LEVELS = [
  { name: "low", ar: "منخفض", en: "Low", min: 4, max: 16, color: "#CDE5D3" },
  { name: "moderate", ar: "متوسط", en: "Moderate", min: 20, max: 36, color: "#F4E8B9" },
  { name: "high", ar: "مرتفع", en: "High", min: 40, max: 60, color: "#F4CCA8" },
  { name: "critical", ar: "حرج", en: "Critical", min: 64, max: 100, color: "#E9B0B0" },
] as const;
export function assessRisk(likelihood: number | null, impact: number | null) {
  if (likelihood === null || impact === null || !Number.isInteger(likelihood) || !Number.isInteger(impact) ||
      likelihood < 1 || likelihood > 5 || impact < 1 || impact > 5) return null;
  const score = likelihood * impact * 4;
  const level = RISK_LEVELS.find(row => score >= row.min && score <= row.max)!;
  return { score, level };
}
export const RISK_GUIDANCE = "Likelihood: 1 remote, 2 unlikely, 3 possible, 4 likely, 5 very likely. Impact: 1 minor, 2 limited, 3 material, 4 severe, 5 critical. These are ordinal screening ratings, not measured probabilities. Score = likelihood × impact × 4. Low 4–16, moderate 20–36, high 40–60, critical 64–100. Without sufficient clause evidence or defensible ratings, report unassessed; do not assign a score. Use the maximum supported material score, state coverage and unknowns separately. Never infer that an unassessed contract is safe.";
