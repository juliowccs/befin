import { describe, expect, it } from "vitest";
import {
  addMonthsClamped,
  buildInstallmentTransactions,
  groupFutureInstallmentsByMonth,
} from "../installments";
import type { NewTransactionInput, TransactionRecord } from "../ledger";

describe("installments", () => {
  it("clamps month-end dates safely across months and leap years", () => {
    expect(addMonthsClamped("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonthsClamped("2024-01-31", 1)).toBe("2024-02-29");
    expect(addMonthsClamped("2026-11-15", 2)).toBe("2027-01-15");
  });

  it("splits total cents across installments with exact integer sum", () => {
    const base: NewTransactionInput = {
      type: "EXPENSE",
      amount_cents: 10000,
      description: "Notebook",
      date: "2026-12-04",
      payment_method: "CREDIT",
      status: "PENDING",
      from_envelope_id: "env-1",
      to_envelope_id: null,
      third_party_id: null,
      bank_id: null,
      to_bank_id: null,
    };

    const result = buildInstallmentTransactions(base, 3);
    expect(result).toHaveLength(3);
    expect(result.map((r) => r.amount_cents)).toEqual([3334, 3333, 3333]);
    expect(result.reduce((s, r) => s + r.amount_cents, 0)).toBe(10000);
    expect(result.map((r) => r.date)).toEqual([
      "2026-12-04",
      "2027-01-04",
      "2027-02-04",
    ]);
    expect(result[0].description).toBe("Notebook (1/3)");
    expect(result[2].installment_number).toBe(3);
    expect(result[2].installment_total).toBe(3);
    expect(result[0].installment_group_id).toBe(result[1].installment_group_id);
  });

  it("groups only active pending future-month installments chronologically", () => {
    const makeTx = (overrides: Partial<TransactionRecord>): TransactionRecord => ({
      id: "tx-1",
      type: "EXPENSE",
      amount_cents: 5000,
      description: "Parcela",
      date: "2027-01-10",
      payment_method: "CREDIT",
      status: "PENDING",
      from_envelope_id: "env-1",
      to_envelope_id: null,
      third_party_id: null,
      bank_id: null,
      updated_at: 1000,
      deleted_at: null,
      installment_group_id: "grp-1",
      installment_number: 2,
      installment_total: 3,
      ...overrides,
    });

    const groups = groupFutureInstallmentsByMonth(
      [
        makeTx({ id: "curr", date: "2026-12-20", installment_number: 1 }),
        makeTx({ id: "jan-1", date: "2027-01-10", amount_cents: 4000 }),
        makeTx({ id: "jan-2", date: "2027-01-15", amount_cents: 6000 }),
        makeTx({ id: "feb-paid", date: "2027-02-10", status: "PAID" }),
        makeTx({ id: "mar-1", date: "2027-03-10", amount_cents: 3500 }),
        makeTx({ id: "single", date: "2027-03-12", installment_total: 1 }),
      ],
      "2026-12-04",
    );

    expect(groups.map((g) => g.monthKey)).toEqual(["2027-01", "2027-03"]);
    expect(groups[0].totalCents).toBe(10000);
    expect(groups[0].items).toHaveLength(2);
    expect(groups[1].totalCents).toBe(3500);
  });
});
