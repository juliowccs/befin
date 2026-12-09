import {
  type BankRecord,
  type DistributionTemplateRecord,
  type EnvelopeRecord,
  type ThirdPartyRecord,
  type TransactionRecord,
  type TransactionType,
  isActive,
} from "./ledger";

export type DeletedEntityType =
  | "envelope"
  | "transaction"
  | "bank"
  | "third_party"
  | "distribution_template";

export interface RecentDeletionItem {
  id: string;
  entityType: DeletedEntityType;
  title: string;
  subtitle?: string;
  amountCents?: number;
  deletedAt: number;
}

export const MAX_RECENT_DELETIONS = 10;

const ENTITY_TYPE_LABELS: Record<DeletedEntityType, string> = {
  envelope: "Caixinha",
  transaction: "Movimentação",
  bank: "Banco",
  third_party: "Pessoa",
  distribution_template: "Template",
};

const TRANSACTION_TYPE_LABELS: Record<TransactionType, string> = {
  INCOME: "Receita",
  EXPENSE: "Despesa",
  TRANSFER: "Transferência",
};

export function getEntityTypeLabel(type: DeletedEntityType): string {
  return ENTITY_TYPE_LABELS[type];
}

function formatIsoDatePtBr(isoDate: string): string {
  const parts = isoDate.split("-");
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return isoDate;
}

/**
 * Returns a strictly increasing Unix timestamp (ms) relative to `previousUpdatedAt`
 * so Turso LWW sync (`excluded.updated_at > table.updated_at`) never drops rapid
 * delete + undo operations occurring within the same millisecond.
 */
export function nextMonotonicTimestamp(
  previousUpdatedAt?: number | null,
  now = Date.now(),
): number {
  const safeNow = Math.trunc(now);
  const safePrev =
    previousUpdatedAt != null && Number.isFinite(previousUpdatedAt)
      ? Math.trunc(previousUpdatedAt)
      : 0;
  return Math.max(safeNow, safePrev + 1);
}

/**
 * Computes the field update for restoring a soft-deleted envelope while preserving
 * the invariant that at most one active envelope has `is_emergency_fund = true`.
 */
export function resolveEnvelopeRestoreUpdate(
  existing: EnvelopeRecord,
  otherEnvelopes: EnvelopeRecord[],
  now = Date.now(),
): {
  deleted_at: null;
  updated_at: number;
  is_emergency_fund?: boolean;
} {
  const hasOtherActiveEmergency =
    Boolean(existing.is_emergency_fund) &&
    otherEnvelopes.some(
      (env) => env.id !== existing.id && isActive(env) && Boolean(env.is_emergency_fund),
    );

  return {
    deleted_at: null,
    updated_at: nextMonotonicTimestamp(existing.updated_at, now),
    ...(hasOtherActiveEmergency ? { is_emergency_fund: false } : {}),
  };
}

/**
 * Merges soft-deleted records across all restorable tables, ordered newest-first
 * and capped at `limit` (default 10).
 */
export function buildRecentDeletions(
  data: {
    envelopes: EnvelopeRecord[];
    transactions: TransactionRecord[];
    banks: BankRecord[];
    thirdParties: ThirdPartyRecord[];
    distributionTemplates: DistributionTemplateRecord[];
  },
  limit = MAX_RECENT_DELETIONS,
): RecentDeletionItem[] {
  if (limit <= 0) return [];

  const items: RecentDeletionItem[] = [];

  for (const env of data.envelopes) {
    if (env.deleted_at == null) continue;
    items.push({
      id: env.id,
      entityType: "envelope",
      title: env.name,
      subtitle: env.is_emergency_fund ? "Reserva de Emergência" : undefined,
      deletedAt: Math.trunc(env.deleted_at),
    });
  }

  for (const tx of data.transactions) {
    if (tx.deleted_at == null) continue;
    const typeLabel = TRANSACTION_TYPE_LABELS[tx.type];
    items.push({
      id: tx.id,
      entityType: "transaction",
      title: tx.description || "Movimentação",
      subtitle: `${typeLabel} • ${formatIsoDatePtBr(tx.date)}`,
      amountCents: tx.amount_cents,
      deletedAt: Math.trunc(tx.deleted_at),
    });
  }

  for (const bank of data.banks) {
    if (bank.deleted_at == null) continue;
    items.push({
      id: bank.id,
      entityType: "bank",
      title: bank.name,
      amountCents: bank.balance_cents,
      deletedAt: Math.trunc(bank.deleted_at),
    });
  }

  for (const person of data.thirdParties) {
    if (person.deleted_at == null) continue;
    items.push({
      id: person.id,
      entityType: "third_party",
      title: person.name,
      deletedAt: Math.trunc(person.deleted_at),
    });
  }

  for (const tpl of data.distributionTemplates) {
    if (tpl.deleted_at == null) continue;
    items.push({
      id: tpl.id,
      entityType: "distribution_template",
      title: tpl.name,
      subtitle: tpl.mode === "FIXED" ? "Valor fixo (R$)" : "Percentual (%)",
      deletedAt: Math.trunc(tpl.deleted_at),
    });
  }

  items.sort((a, b) => {
    if (b.deletedAt !== a.deletedAt) {
      return b.deletedAt - a.deletedAt;
    }
    return b.id.localeCompare(a.id);
  });

  return items.slice(0, limit);
}
