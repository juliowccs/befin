import { describe, expect, it } from "vitest";
import type {
  EnvelopeRecord,
  ReconciliationRecord,
  TransactionRecord,
} from "../ledger";
import {
  calculatePendingYieldToSend,
  computeYieldHistory,
} from "../yield-history";

const ENVELOPES: EnvelopeRecord[] = [
  {
    id: "env-emergency",
    name: "Reserva de Emergência",
    color: "mint",
    icon: "ShieldCheck",
    is_emergency_fund: true,
    updated_at: 100,
    deleted_at: null,
  },
];

describe("yield-history", () => {
  it("computes chronological yield history without duplicating paired reconciliation + transaction", () => {
    const txs: TransactionRecord[] = [
      {
        id: "tx-y1",
        type: "INCOME",
        amount_cents: 1250,
        description: "Rendimento conciliado → Reserva de Emergência",
        date: "2026-11-10",
        payment_method: "PIX_DEBIT",
        status: "PAID",
        from_envelope_id: null,
        to_envelope_id: "env-emergency",
        third_party_id: null,
        bank_id: null,
        updated_at: 2000,
        deleted_at: null,
      },
      {
        id: "tx-y2",
        type: "INCOME",
        amount_cents: 1800,
        description: "Rendimento conciliado → Reserva de Emergência",
        date: "2026-12-01",
        payment_method: "PIX_DEBIT",
        status: "PAID",
        from_envelope_id: null,
        to_envelope_id: "env-emergency",
        third_party_id: null,
        bank_id: null,
        updated_at: 3000,
        deleted_at: null,
      },
    ];

    const recs: ReconciliationRecord[] = [
      {
        id: "rec-1",
        date: "2026-11-10",
        expected_cents: 100000,
        actual_cents: 101250,
        yield_cents: 1250,
        discrepancy_cents: 1250,
        notes: "Sobra de rendimento enviada para Reserva de Emergência",
        updated_at: 2000,
        deleted_at: null,
      },
    ];

    const summary = computeYieldHistory(recs, txs, ENVELOPES);
    expect(summary.entries).toHaveLength(2);
    expect(summary.entries[0].date).toBe("2026-12-01");
    expect(summary.totalSentCents).toBe(3050);
    expect(summary.totalReportedYieldCents).toBe(1250);
    expect(summary.lastSentDate).toBe("2026-12-01");
  });

  it("calculates pending yield difference in integer cents", () => {
    expect(calculatePendingYieldToSend(5000, 3050)).toBe(1950);
    expect(calculatePendingYieldToSend(3050, 3050)).toBe(0);
    expect(calculatePendingYieldToSend(2000, 3050)).toBe(-1050);
  });
});
