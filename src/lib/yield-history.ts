import {
  type EnvelopeRecord,
  isActive,
  type ReconciliationRecord,
  type TransactionRecord,
} from "./ledger";

export interface YieldHistoryEntry {
  id: string;
  date: string;
  amountCents: number;
  description: string;
  envelopeName: string;
  updatedAt: number;
}

export interface YieldHistorySummary {
  entries: YieldHistoryEntry[];
  totalSentCents: number;
  totalReportedYieldCents: number;
  lastSentDate: string | null;
}

function isYieldIncomeTransaction(
  tx: TransactionRecord,
  emergencyEnvelopeIds: Set<string>,
): boolean {
  if (!isActive(tx) || tx.type !== "INCOME" || tx.to_envelope_id == null) {
    return false;
  }
  const desc = tx.description.toLowerCase();
  if (desc.includes("rendimento")) return true;
  return (
    emergencyEnvelopeIds.has(tx.to_envelope_id) &&
    desc.includes("conciliado")
  );
}

/**
 * Computes chronological yield history from yield transfers sent to envelopes
 * (especially the Emergency Fund) and reported bank yields in reconciliations.
 */
export function computeYieldHistory(
  reconciliations: ReconciliationRecord[],
  transactions: TransactionRecord[],
  envelopes: EnvelopeRecord[],
): YieldHistorySummary {
  const envelopesById = new Map(
    envelopes.filter(isActive).map((env) => [env.id, env]),
  );
  const emergencyEnvelopeIds = new Set(
    envelopes
      .filter((env) => isActive(env) && env.is_emergency_fund)
      .map((env) => env.id),
  );

  const entries: YieldHistoryEntry[] = [];
  const seenTimestamps = new Set<number>();

  for (const tx of transactions) {
    if (!isYieldIncomeTransaction(tx, emergencyEnvelopeIds)) continue;
    const envelope = tx.to_envelope_id
      ? envelopesById.get(tx.to_envelope_id)
      : undefined;
    entries.push({
      id: tx.id,
      date: tx.date,
      amountCents: Math.trunc(tx.amount_cents),
      description: tx.description,
      envelopeName: envelope?.name ?? "Reserva de Emergência",
      updatedAt: tx.updated_at,
    });
    seenTimestamps.add(tx.updated_at);
  }

  let totalReportedYieldCents = 0;
  for (const rec of reconciliations) {
    if (!isActive(rec)) continue;
    if (rec.yield_cents > 0) {
      totalReportedYieldCents += Math.trunc(rec.yield_cents);
    }
    // Fallback for legacy reconciliations that sent surplus before transaction logging
    if (
      rec.discrepancy_cents > 0 &&
      rec.notes.toLowerCase().includes("reserva") &&
      !seenTimestamps.has(rec.updated_at) &&
      entries.every((e) => e.date !== rec.date || e.amountCents !== rec.discrepancy_cents)
    ) {
      entries.push({
        id: rec.id,
        date: rec.date,
        amountCents: Math.trunc(rec.discrepancy_cents),
        description: rec.notes || "Sobra de rendimento conciliada",
        envelopeName: "Reserva de Emergência",
        updatedAt: rec.updated_at,
      });
    }
  }

  entries.sort((a, b) => {
    if (b.date !== a.date) return b.date.localeCompare(a.date);
    return b.updatedAt - a.updatedAt;
  });

  const totalSentCents = entries.reduce(
    (sum, item) => sum + item.amountCents,
    0,
  );
  const lastSentDate = entries.length > 0 ? entries[0].date : null;

  return {
    entries,
    totalSentCents,
    totalReportedYieldCents,
    lastSentDate,
  };
}

/**
 * Computes the remaining yield in integer cents to send when the user checks
 * the total accumulated yield displayed in their bank apps.
 */
export function calculatePendingYieldToSend(
  bankAccumulatedYieldCents: number,
  totalSentCents: number,
): number {
  return Math.trunc(bankAccumulatedYieldCents) - Math.trunc(totalSentCents);
}
