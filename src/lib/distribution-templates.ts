import { distributeByPercentages } from "./money";

export type DistributionTemplateMode = "FIXED" | "PERCENTAGE";

export interface DistributionTemplateItem {
  envelope_id: string;
  value: number;
}

export interface DistributionTemplateRecord {
  id: string;
  name: string;
  mode: DistributionTemplateMode;
  items: DistributionTemplateItem[];
  updated_at: number;
  deleted_at?: number | null;
}

export function getFlatTemplateTotalCents(
  template: Pick<DistributionTemplateRecord, "mode" | "items">,
): number {
  if (template.mode !== "FIXED") return 0;
  return template.items.reduce(
    (sum, item) => sum + Math.max(0, Math.trunc(item.value)),
    0,
  );
}

export function isFlatTemplateAvailable(
  template: Pick<DistributionTemplateRecord, "mode" | "items">,
  freeBalanceCents: number,
): boolean {
  if (template.mode === "PERCENTAGE") return true;
  const available = Math.max(0, Math.trunc(freeBalanceCents));
  return getFlatTemplateTotalCents(template) <= available;
}

/**
 * Reverse accounting: converts flat cent allocations into percentages relative to
 * `baseCents` (if positive, e.g. free balance) or to the sum of flat cents.
 */
export function convertFlatToPercentages(
  items: Array<{ envelopeId: string; cents: number }>,
  baseCents?: number,
): Record<string, number> {
  const sanitized = items.map((item) => ({
    envelopeId: item.envelopeId,
    cents: Math.max(0, Math.trunc(item.cents)),
  }));

  const flatSum = sanitized.reduce((sum, item) => sum + item.cents, 0);
  const safeBase =
    typeof baseCents === "number" && baseCents > 0
      ? Math.trunc(baseCents)
      : flatSum;

  const result: Record<string, number> = {};
  if (safeBase <= 0 || flatSum <= 0) {
    for (const item of sanitized) {
      result[item.envelopeId] = 0;
    }
    return result;
  }

  let totalPct = 0;
  let largestId: string | null = null;
  let largestPct = -1;

  for (const item of sanitized) {
    const pct =
      item.cents > 0
        ? Math.round(((item.cents * 100) / safeBase) * 100) / 100
        : 0;
    result[item.envelopeId] = pct;
    totalPct += pct;
    if (pct > largestPct) {
      largestPct = pct;
      largestId = item.envelopeId;
    }
  }

  // Clamp minor rounding overshoot above 100%
  if (totalPct > 100 && largestId !== null) {
    const overshoot = Math.round((totalPct - 100) * 100) / 100;
    result[largestId] = Math.max(
      0,
      Math.round((result[largestId] - overshoot) * 100) / 100,
    );
  }

  return result;
}

/**
 * Converts percentage allocations into exact integer cent allocations for a given free balance.
 */
export function convertPercentagesToFlat(
  freeBalanceCents: number,
  items: Array<{ envelopeId: string; percentage: number }>,
): Record<string, number> {
  const safeFree = Math.max(0, Math.trunc(freeBalanceCents));
  if (items.length === 0) return {};

  const percentages = items.map((item) =>
    Number.isFinite(item.percentage) && item.percentage > 0
      ? item.percentage
      : 0,
  );
  const sum = percentages.reduce((acc, p) => acc + p, 0);
  if (sum > 100.0001) {
    return Object.fromEntries(items.map((item) => [item.envelopeId, 0]));
  }

  const centsList = distributeByPercentages(safeFree, percentages);
  const result: Record<string, number> = {};
  items.forEach((item, index) => {
    result[item.envelopeId] = centsList[index] ?? 0;
  });
  return result;
}
