import type {
  NewTransactionInput,
  TransactionEditEntry,
  TransactionRecord,
} from "./ledger";
import { getUuidV7Timestamp } from "./utils";

const MAX_EDIT_HISTORY_ENTRIES = 20;

/**
 * Builds a concise PT-BR summary of which fields changed in a transaction edit.
 */
export function buildTransactionEditSummary(
  prev: TransactionRecord,
  next: NewTransactionInput,
): string {
  const changed: string[] = [];

  if (Math.trunc(prev.amount_cents) !== Math.trunc(next.amount_cents)) {
    changed.push("Valor");
  }
  if (prev.description.trim() !== next.description.trim()) {
    changed.push("Descrição");
  }
  if (prev.date !== next.date) {
    changed.push("Data");
  }
  if (prev.type !== next.type) {
    changed.push("Tipo");
  }
  if (prev.payment_method !== next.payment_method) {
    changed.push("Pagamento");
  }
  if (prev.status !== next.status) {
    changed.push("Status");
  }
  if (
    (prev.from_envelope_id ?? null) !== (next.from_envelope_id ?? null) ||
    (prev.to_envelope_id ?? null) !== (next.to_envelope_id ?? null)
  ) {
    changed.push("Caixinha");
  }
  if ((prev.third_party_id ?? null) !== (next.third_party_id ?? null)) {
    changed.push("Terceiro");
  }
  if (
    (prev.bank_id ?? null) !== (next.bank_id ?? null) ||
    (prev.to_bank_id ?? null) !== (next.to_bank_id ?? null)
  ) {
    changed.push("Banco");
  }

  return changed.length > 0 ? changed.join(", ") : "Dados atualizados";
}

export function resolveTransactionCreatedAt(tx: TransactionRecord): number {
  return tx.created_at ?? getUuidV7Timestamp(tx.id) ?? tx.updated_at;
}

export function appendTransactionEditHistory(
  existing: TransactionRecord,
  next: NewTransactionInput,
  editedAt: number,
): {
  created_at: number;
  edit_history: TransactionEditEntry[];
} {
  const createdAt = resolveTransactionCreatedAt(existing);
  const summary = buildTransactionEditSummary(existing, next);
  const prevHistory = Array.isArray(existing.edit_history)
    ? existing.edit_history
    : [];

  const nextHistory = [
    ...prevHistory,
    { edited_at: editedAt, summary },
  ].slice(-MAX_EDIT_HISTORY_ENTRIES);

  return {
    created_at: createdAt,
    edit_history: nextHistory,
  };
}
