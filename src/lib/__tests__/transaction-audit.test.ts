import { describe, expect, it } from "vitest";
import type { NewTransactionInput, TransactionRecord } from "../ledger";
import { syncPayloadSchema } from "../schemas/sync";
import {
  appendTransactionEditHistory,
  buildTransactionEditSummary,
} from "../transaction-audit";

function makeBaseTx(overrides: Partial<TransactionRecord> = {}): TransactionRecord {
  return {
    id: "01900000-0000-7000-8000-000000000001",
    type: "EXPENSE",
    amount_cents: 5000,
    description: "Café",
    date: "2026-12-01",
    payment_method: "PIX_DEBIT",
    status: "PAID",
    from_envelope_id: "env-1",
    to_envelope_id: null,
    third_party_id: null,
    bank_id: "bank-1",
    to_bank_id: null,
    created_at: 1_700_000_000_000,
    edit_history: [],
    updated_at: 1_700_000_000_000,
    deleted_at: null,
    ...overrides,
  };
}

describe("transaction-audit", () => {
  it("builds a concise PT-BR diff summary for modified fields", () => {
    const prev = makeBaseTx();
    const next: NewTransactionInput = {
      type: "EXPENSE",
      amount_cents: 6500,
      description: "Café e pão",
      date: "2026-12-01",
      payment_method: "PIX_DEBIT",
      status: "PAID",
      from_envelope_id: "env-1",
      to_envelope_id: null,
      third_party_id: null,
      bank_id: "bank-1",
      to_bank_id: null,
    };

    expect(buildTransactionEditSummary(prev, next)).toBe("Valor, Descrição");
  });

  it("accumulates edit_history entries, preserves created_at, and caps at 20", () => {
    let tx = makeBaseTx();
    for (let i = 1; i <= 22; i++) {
      const next: NewTransactionInput = {
        type: tx.type,
        amount_cents: 5000 + i * 100,
        description: `Edit ${i}`,
        date: tx.date,
        payment_method: tx.payment_method,
        status: tx.status,
        from_envelope_id: tx.from_envelope_id,
        to_envelope_id: tx.to_envelope_id,
        third_party_id: tx.third_party_id,
        bank_id: tx.bank_id,
        to_bank_id: tx.to_bank_id,
      };
      const audit = appendTransactionEditHistory(tx, next, 1_700_000_000_000 + i * 1000);
      tx = {
        ...tx,
        ...next,
        created_at: audit.created_at,
        edit_history: audit.edit_history,
        updated_at: 1_700_000_000_000 + i * 1000,
      };
    }

    expect(tx.created_at).toBe(1_700_000_000_000);
    expect(tx.edit_history).toHaveLength(20);
    expect(tx.edit_history?.[0].edited_at).toBe(1_700_000_003_000);
    expect(tx.edit_history?.[19].edited_at).toBe(1_700_000_022_000);

    const parsed = syncPayloadSchema.safeParse({
      last_synced_at: 0,
      changes: {
        transactions: [
          {
            id: tx.id,
            type: tx.type,
            amount_cents: tx.amount_cents,
            description: tx.description,
            date: tx.date,
            payment_method: tx.payment_method,
            status: tx.status,
            from_envelope_id: tx.from_envelope_id,
            to_envelope_id: tx.to_envelope_id,
            third_party_id: tx.third_party_id,
            bank_id: tx.bank_id,
            to_bank_id: tx.to_bank_id,
            created_at: tx.created_at,
            edit_history: tx.edit_history,
            updated_at: tx.updated_at,
            deleted_at: null,
          },
        ],
      },
    });
    expect(parsed.success).toBe(true);
  });
});
