import { describe, expect, it } from "vitest";
import {
  type BankRecord,
  type EnvelopeRecord,
  type ThirdPartyRecord,
  type TransactionRecord,
  calculateBankReconciliationSnapshot,
  calculateLedgerSnapshot,
  calculatePerBankReconciliations,
  calculateReconciliation,
  createDistributionTransfers,
  getTransactionBankImpacts,
  isTransactionMissingBank,
  settleTransactions,
} from "@/lib/ledger";

const BASE_TIME = 1_700_000_000_000;

const envelopes: EnvelopeRecord[] = [
  {
    id: "env-emergency",
    name: "Reserva de Emergência",
    color: "mint",
    icon: "ShieldCheck",
    is_emergency_fund: true,
    updated_at: BASE_TIME,
    deleted_at: null,
  },
  {
    id: "env-essentials",
    name: "Essenciais",
    color: "lavender",
    icon: "House",
    is_emergency_fund: false,
    updated_at: BASE_TIME,
    deleted_at: null,
  },
  {
    id: "env-leisure",
    name: "Lazer",
    color: "peach",
    icon: "Sparkle",
    is_emergency_fund: false,
    updated_at: BASE_TIME,
    deleted_at: null,
  },
];

const thirdParties: ThirdPartyRecord[] = [
  { id: "tp-1", name: "Pessoa A", updated_at: BASE_TIME, deleted_at: null },
  { id: "tp-2", name: "Pessoa B", updated_at: BASE_TIME, deleted_at: null },
];

const banks: BankRecord[] = [
  {
    id: "bank-nubank",
    name: "Nubank",
    balance_cents: 0,
    updated_at: BASE_TIME,
    deleted_at: null,
  },
  {
    id: "bank-itau",
    name: "Itaú",
    balance_cents: 0,
    updated_at: BASE_TIME,
    deleted_at: null,
  },
  {
    id: "bank-deleted",
    name: "Banco Antigo",
    balance_cents: 0,
    updated_at: BASE_TIME,
    deleted_at: BASE_TIME + 50,
  },
];

function makeTx(
  overrides: Partial<TransactionRecord> & Pick<TransactionRecord, "id" | "type" | "amount_cents">
): TransactionRecord {
  return {
    description: "Teste",
    date: "2026-11-16",
    payment_method: "PIX_DEBIT",
    status: "PAID",
    from_envelope_id: null,
    to_envelope_id: null,
    third_party_id: null,
    bank_id: null,
    updated_at: BASE_TIME,
    deleted_at: null,
    ...overrides,
  };
}

describe("ledger domain rules", () => {
  it("routes INCOME with to_envelope_id = null to Free Balance and preserves wealth on distribution (R$ and %)", () => {
    const initialTxs: TransactionRecord[] = [
      makeTx({
        id: "tx-1",
        type: "INCOME",
        amount_cents: 100000, // R$ 1.000,00
        to_envelope_id: null,
      }),
    ];

    const snapBefore = calculateLedgerSnapshot(initialTxs, envelopes, thirdParties);
    expect(snapBefore.freeBalanceCents).toBe(100000);
    expect(snapBefore.totalEnvelopesCents).toBe(0);

    // Distribute 60% / 40% via PERCENTAGE mode
    const pctTransfers = createDistributionTransfers({
      freeBalanceCents: snapBefore.freeBalanceCents,
      mode: "PERCENTAGE",
      allocations: [
        { envelopeId: "env-emergency", value: 60 },
        { envelopeId: "env-essentials", value: 40 },
      ],
    });

    const txsAfterPct: TransactionRecord[] = [
      ...initialTxs,
      ...pctTransfers.map((item, idx) =>
        makeTx({ ...item, id: `dist-pct-${idx}` })
      ),
    ];

    const snapAfterPct = calculateLedgerSnapshot(txsAfterPct, envelopes, thirdParties);
    expect(snapAfterPct.freeBalanceCents).toBe(0);
    expect(snapAfterPct.envelopeBalances["env-emergency"]).toBe(60000);
    expect(snapAfterPct.envelopeBalances["env-essentials"]).toBe(40000);
    expect(snapAfterPct.totalEnvelopesCents + snapAfterPct.freeBalanceCents).toBe(100000);

    // Also test FIXED mode partial distribution
    const fixedTransfers = createDistributionTransfers({
      freeBalanceCents: 100000,
      mode: "FIXED",
      allocations: [{ envelopeId: "env-leisure", value: 25000 }],
    });
    const txsAfterFixed: TransactionRecord[] = [
      ...initialTxs,
      ...fixedTransfers.map((item, idx) =>
        makeTx({ ...item, id: `dist-fixed-${idx}` })
      ),
    ];
    const snapAfterFixed = calculateLedgerSnapshot(txsAfterFixed, envelopes, thirdParties);
    expect(snapAfterFixed.freeBalanceCents).toBe(75000);
    expect(snapAfterFixed.envelopeBalances["env-leisure"]).toBe(25000);
    expect(snapAfterFixed.totalEnvelopesCents + snapAfterFixed.freeBalanceCents).toBe(100000);
  });

  it("moves balances between envelopes on TRANSFER while keeping total wealth constant", () => {
    const txs: TransactionRecord[] = [
      makeTx({ id: "tx-1", type: "INCOME", amount_cents: 50000, to_envelope_id: "env-essentials" }),
      makeTx({ id: "tx-2", type: "INCOME", amount_cents: 30000, to_envelope_id: "env-leisure" }),
      makeTx({
        id: "tx-3",
        type: "TRANSFER",
        amount_cents: 12000,
        from_envelope_id: "env-essentials",
        to_envelope_id: "env-emergency",
      }),
      // Soft-deleted transfer must be ignored
      makeTx({
        id: "tx-deleted",
        type: "TRANSFER",
        amount_cents: 5000,
        from_envelope_id: "env-leisure",
        to_envelope_id: "env-emergency",
        deleted_at: BASE_TIME + 100,
      }),
    ];

    const snap = calculateLedgerSnapshot(txs, envelopes, thirdParties);
    expect(snap.envelopeBalances["env-essentials"]).toBe(38000);
    expect(snap.envelopeBalances["env-emergency"]).toBe(12000);
    expect(snap.envelopeBalances["env-leisure"]).toBe(30000);
    expect(snap.totalEnvelopesCents).toBe(80000);
  });

  it("abates envelope immediately on CREDIT PENDING expense and settles PENDING -> PAID without double-deducting", () => {
    const txs: TransactionRecord[] = [
      makeTx({ id: "tx-inc", type: "INCOME", amount_cents: 100000, to_envelope_id: "env-essentials" }),
      makeTx({
        id: "tx-credit-1",
        type: "EXPENSE",
        amount_cents: 15000,
        payment_method: "CREDIT",
        status: "PENDING",
        from_envelope_id: "env-essentials",
      }),
      makeTx({
        id: "tx-credit-2",
        type: "EXPENSE",
        amount_cents: 5000,
        payment_method: "CREDIT",
        status: "PENDING",
        from_envelope_id: "env-essentials",
      }),
    ];

    const beforeSettle = calculateLedgerSnapshot(txs, envelopes, thirdParties);
    expect(beforeSettle.envelopeBalances["env-essentials"]).toBe(80000);
    expect(beforeSettle.creditPayableCents).toBe(20000);
    // Physical bank still holds all R$ 1.000,00 until invoice is paid
    expect(beforeSettle.expectedBankBalanceCents).toBe(100000);

    // Batch settle both PENDING transactions
    const settledTxs = settleTransactions(txs, ["tx-credit-1", "tx-credit-2"], BASE_TIME + 500);
    const afterSettle = calculateLedgerSnapshot(settledTxs, envelopes, thirdParties);

    // Envelope remains 80000 (no double deduction), Credit Payable drops to 0
    expect(afterSettle.envelopeBalances["env-essentials"]).toBe(80000);
    expect(afterSettle.creditPayableCents).toBe(0);
    expect(afterSettle.expectedBankBalanceCents).toBe(80000);
  });

  it("never deducts user envelopes for third-party purchases and tracks CREDIT PENDING -> RECEIVED -> PAID lifecycle", () => {
    const txs: TransactionRecord[] = [
      makeTx({ id: "tx-inc", type: "INCOME", amount_cents: 100000, to_envelope_id: "env-essentials" }),
      makeTx({
        id: "tx-tp-1",
        type: "EXPENSE",
        amount_cents: 14500,
        payment_method: "CREDIT",
        status: "PENDING",
        from_envelope_id: "env-essentials", // even if passed, third_party_id prevents deduction
        third_party_id: "tp-1",
      }),
      makeTx({
        id: "tx-tp-2",
        type: "EXPENSE",
        amount_cents: 5500,
        payment_method: "PIX_DEBIT",
        status: "PENDING",
        from_envelope_id: null,
        third_party_id: "tp-1",
      }),
      makeTx({
        id: "tx-tp-3",
        type: "EXPENSE",
        amount_cents: 8000,
        payment_method: "CREDIT",
        status: "PENDING",
        from_envelope_id: null,
        third_party_id: "tp-2",
      }),
    ];

    const snap = calculateLedgerSnapshot(txs, envelopes, thirdParties);
    expect(snap.envelopeBalances["env-essentials"]).toBe(100000);
    expect(snap.freeBalanceCents).toBe(0);
    expect(snap.creditPayableCents).toBe(0);
    expect(snap.receivablesByThirdParty["tp-1"]).toBe(20000);
    expect(snap.receivablesByThirdParty["tp-2"]).toBe(8000);
    expect(snap.thirdPartyReceivableCents).toBe(28000);
    expect(snap.thirdPartyReceivedCents).toBe(0);
    expect(snap.thirdPartyPixReceivableCents).toBe(5500);
    // CREDIT PENDING does not change bank balance; only PIX_DEBIT PENDING left the bank:
    // 100000 + 0 + 0 + 0 - 5500 = 94500
    expect(snap.expectedBankBalanceCents).toBe(94500);

    // Step 1: tp-1 reimburses the CREDIT purchase (PENDING -> RECEIVED)
    const afterReceived = settleTransactions(txs, ["tx-tp-1"], BASE_TIME + 100);
    const snapAfterReceived = calculateLedgerSnapshot(afterReceived, envelopes, thirdParties);
    expect(afterReceived.find((t) => t.id === "tx-tp-1")?.status).toBe("RECEIVED");
    expect(snapAfterReceived.receivablesByThirdParty["tp-1"]).toBe(5500);
    expect(snapAfterReceived.thirdPartyReceivableCents).toBe(13500);
    expect(snapAfterReceived.thirdPartyReceivedCents).toBe(14500);
    // Reimbursed Pix entered bank before card bill is paid: 100000 + 14500 - 5500 = 109000
    expect(snapAfterReceived.expectedBankBalanceCents).toBe(109000);

    // Step 2: user pays card bill for tp-1's purchase (RECEIVED -> PAID)
    const afterPaid = settleTransactions(afterReceived, ["tx-tp-1"], BASE_TIME + 200);
    const snapAfterPaid = calculateLedgerSnapshot(afterPaid, envelopes, thirdParties);
    expect(afterPaid.find((t) => t.id === "tx-tp-1")?.status).toBe("PAID");
    expect(snapAfterPaid.thirdPartyReceivedCents).toBe(0);
    // Bill paid: back to 94500 (only tp-2 PIX_DEBIT still pending)
    expect(snapAfterPaid.expectedBankBalanceCents).toBe(94500);
  });

  it("computes the Equation of Truth, deducts bank yields from actual balance, and handles discrepancies safely", () => {
    const txs: TransactionRecord[] = [
      makeTx({ id: "tx-free", type: "INCOME", amount_cents: 20000, to_envelope_id: null }),
      makeTx({ id: "tx-env", type: "INCOME", amount_cents: 80000, to_envelope_id: "env-essentials" }),
      makeTx({
        id: "tx-cred",
        type: "EXPENSE",
        amount_cents: 10000,
        payment_method: "CREDIT",
        status: "PENDING",
        from_envelope_id: "env-essentials",
      }),
      makeTx({
        id: "tx-tp-pix",
        type: "EXPENSE",
        amount_cents: 5000,
        payment_method: "PIX_DEBIT",
        status: "PENDING",
        third_party_id: "tp-1",
      }),
      makeTx({
        id: "tx-tp-credit-received",
        type: "EXPENSE",
        amount_cents: 12000,
        payment_method: "CREDIT",
        status: "RECEIVED",
        third_party_id: "tp-2",
      }),
      makeTx({
        id: "tx-tp-credit-pending",
        type: "EXPENSE",
        amount_cents: 30000,
        payment_method: "CREDIT",
        status: "PENDING",
        third_party_id: "tp-2",
      }),
    ];

    const snap = calculateLedgerSnapshot(txs, envelopes, thirdParties);
    // Envelopes = 70000, Free = 20000, CreditPayable = 10000, ThirdPartyReceived = 12000, PixReceivable = 5000
    // Expected = 70000 + 20000 + 10000 + 12000 - 5000 = 107000
    expect(snap.expectedBankBalanceCents).toBe(107000);

    // Physical bank has 109500 including 2500 of accumulated yields -> 109500 - 2500 = 107000 -> MATCHED
    const matchedWithYield = calculateReconciliation({
      expectedCents: snap.expectedBankBalanceCents,
      actualCents: 109500,
      yieldCents: 2500,
      envelopes,
    });
    expect(matchedWithYield.status).toBe("MATCHED");
    expect(matchedWithYield.adjustedActualCents).toBe(107000);
    expect(matchedWithYield.discrepancyCents).toBe(0);
    expect(matchedWithYield.isYieldCompatible).toBe(true);
    expect(matchedWithYield.suggestsEmergencyFundTransfer).toBe(false);

    // Physical bank still has surplus after deducting yields -> SURPLUS (yields stay outside envelopes)
    const surplusResult = calculateReconciliation({
      expectedCents: snap.expectedBankBalanceCents,
      actualCents: 112000,
      yieldCents: 2500,
      envelopes,
    });
    expect(surplusResult.status).toBe("SURPLUS");
    expect(surplusResult.adjustedActualCents).toBe(109500);
    expect(surplusResult.discrepancyCents).toBe(2500);
    expect(surplusResult.suggestsEmergencyFundTransfer).toBe(false);

    // Actual > expected before yields, but actual - yield < expected -> DEFICIT (forgotten expense exposed)
    const hiddenDeficitResult = calculateReconciliation({
      expectedCents: snap.expectedBankBalanceCents,
      actualCents: 108000,
      yieldCents: 2500,
      envelopes,
    });
    expect(hiddenDeficitResult.status).toBe("DEFICIT");
    expect(hiddenDeficitResult.adjustedActualCents).toBe(105500);
    expect(hiddenDeficitResult.discrepancyCents).toBe(-1500);
    expect(hiddenDeficitResult.suggestsEmergencyFundTransfer).toBe(false);
    expect(hiddenDeficitResult.autoAdjustmentAllowed).toBe(false);

    // Exact match without yields -> MATCHED
    const matchedResult = calculateReconciliation({
      expectedCents: snap.expectedBankBalanceCents,
      actualCents: 107000,
      yieldCents: 0,
      envelopes,
    });
    expect(matchedResult.status).toBe("MATCHED");
    expect(matchedResult.discrepancyCents).toBe(0);
    expect(matchedResult.suggestsEmergencyFundTransfer).toBe(false);
  });

  it("rejects distributions exceeding freeBalanceCents, advances third-party CREDIT via RECEIVED -> PAID, and settles PIX_DEBIT directly to PAID", () => {
    expect(() =>
      createDistributionTransfers({
        freeBalanceCents: 10000,
        mode: "FIXED",
        allocations: [{ envelopeId: "env-essentials", value: 15000 }],
      })
    ).toThrow();

    const txs: TransactionRecord[] = [
      makeTx({
        id: "tx-tp-credit",
        type: "EXPENSE",
        amount_cents: 12000,
        payment_method: "CREDIT",
        status: "PENDING",
        third_party_id: "tp-1",
      }),
      makeTx({
        id: "tx-tp-pix",
        type: "EXPENSE",
        amount_cents: 4000,
        payment_method: "PIX_DEBIT",
        status: "PENDING",
        third_party_id: "tp-2",
      }),
    ];

    const step1 = settleTransactions(txs, ["tx-tp-credit", "tx-tp-pix"], BASE_TIME + 200);
    expect(step1.find((t) => t.id === "tx-tp-credit")?.status).toBe("RECEIVED");
    expect(step1.find((t) => t.id === "tx-tp-pix")?.status).toBe("PAID");

    const snap1 = calculateLedgerSnapshot(step1, envelopes, thirdParties);
    expect(snap1.receivablesByThirdParty["tp-1"]).toBe(0);
    expect(snap1.receivablesByThirdParty["tp-2"]).toBe(0);
    expect(snap1.thirdPartyReceivableCents).toBe(0);
    expect(snap1.thirdPartyReceivedCents).toBe(12000);
    expect(snap1.thirdPartyPixReceivableCents).toBe(0);

    const step2 = settleTransactions(step1, ["tx-tp-credit"], BASE_TIME + 300);
    expect(step2.find((t) => t.id === "tx-tp-credit")?.status).toBe("PAID");

    const snap2 = calculateLedgerSnapshot(step2, envelopes, thirdParties);
    expect(snap2.thirdPartyReceivedCents).toBe(0);
    expect(snap2.expectedBankBalanceCents).toBe(0);
  });

  it("keeps envelope balance and expectedBankBalanceCents unchanged on bank-to-bank TRANSFER in same envelope", () => {
    const txs: TransactionRecord[] = [
      makeTx({
        id: "tx-in",
        type: "INCOME",
        amount_cents: 100000,
        to_envelope_id: "env-emergency",
        bank_id: "bank-nubank",
      }),
      makeTx({
        id: "tx-bank-transfer",
        type: "TRANSFER",
        amount_cents: 40000,
        from_envelope_id: "env-emergency",
        to_envelope_id: "env-emergency",
        bank_id: "bank-nubank",
        to_bank_id: "bank-itau",
      }),
    ];

    const snap = calculateLedgerSnapshot(txs, envelopes, thirdParties);
    expect(snap.envelopeBalances["env-emergency"]).toBe(100000);
    expect(snap.totalEnvelopesCents).toBe(100000);
    expect(snap.expectedBankBalanceCents).toBe(100000);
  });

  it("computes per-bank expected balances and preserves the invariant sum(expectedByBank) + unattributedCents === expectedBankBalanceCents", () => {
    const txs: TransactionRecord[] = [
      // INCOME into Nubank: +1500.00
      makeTx({
        id: "tx-in-nu",
        type: "INCOME",
        amount_cents: 150000,
        to_envelope_id: "env-emergency",
        bank_id: "bank-nubank",
      }),
      // Envelope-only transfer: zero physical impact, never flagged as missing bank
      makeTx({
        id: "tx-env-transfer",
        type: "TRANSFER",
        amount_cents: 30000,
        from_envelope_id: "env-emergency",
        to_envelope_id: "env-essentials",
        bank_id: null,
        to_bank_id: null,
      }),
      // Bank-to-bank transfer Nubank -> Itaú: -400.00 Nubank, +400.00 Itaú
      makeTx({
        id: "tx-bank-transfer",
        type: "TRANSFER",
        amount_cents: 40000,
        from_envelope_id: "env-emergency",
        to_envelope_id: "env-emergency",
        bank_id: "bank-nubank",
        to_bank_id: "bank-itau",
      }),
      // Own PIX/DEBIT expense on Itaú: -100.00 Itaú
      makeTx({
        id: "tx-own-pix",
        type: "EXPENSE",
        amount_cents: 10000,
        payment_method: "PIX_DEBIT",
        status: "PAID",
        from_envelope_id: "env-essentials",
        bank_id: "bank-itau",
      }),
      // Own CREDIT PENDING on Nubank: 0 physical impact yet
      makeTx({
        id: "tx-own-credit-pending",
        type: "EXPENSE",
        amount_cents: 25000,
        payment_method: "CREDIT",
        status: "PENDING",
        from_envelope_id: "env-leisure",
        bank_id: "bank-nubank",
      }),
      // Own CREDIT PAID on Nubank: -200.00 Nubank
      makeTx({
        id: "tx-own-credit-paid",
        type: "EXPENSE",
        amount_cents: 20000,
        payment_method: "CREDIT",
        status: "PAID",
        from_envelope_id: "env-leisure",
        bank_id: "bank-nubank",
      }),
      // Third-party PIX PENDING on Itaú: -50.00 Itaú
      makeTx({
        id: "tx-tp-pix-pending",
        type: "EXPENSE",
        amount_cents: 5000,
        payment_method: "PIX_DEBIT",
        status: "PENDING",
        third_party_id: "tp-1",
        bank_id: "bank-itau",
      }),
      // Third-party PIX PAID: 0 physical impact (reimbursed)
      makeTx({
        id: "tx-tp-pix-paid",
        type: "EXPENSE",
        amount_cents: 7000,
        payment_method: "PIX_DEBIT",
        status: "PAID",
        third_party_id: "tp-1",
        bank_id: null,
      }),
      // Third-party CREDIT PENDING: 0 physical impact
      makeTx({
        id: "tx-tp-credit-pending",
        type: "EXPENSE",
        amount_cents: 18000,
        payment_method: "CREDIT",
        status: "PENDING",
        third_party_id: "tp-2",
        bank_id: null,
      }),
      // Third-party CREDIT RECEIVED on Itaú: +120.00 Itaú
      makeTx({
        id: "tx-tp-credit-received",
        type: "EXPENSE",
        amount_cents: 12000,
        payment_method: "CREDIT",
        status: "RECEIVED",
        third_party_id: "tp-2",
        bank_id: "bank-itau",
      }),
      // Third-party CREDIT PAID: 0 physical impact
      makeTx({
        id: "tx-tp-credit-paid",
        type: "EXPENSE",
        amount_cents: 9000,
        payment_method: "CREDIT",
        status: "PAID",
        third_party_id: "tp-2",
        bank_id: "bank-nubank",
      }),
    ];

    const activeBankIds = new Set(["bank-nubank", "bank-itau"]);
    expect(isTransactionMissingBank(txs[1], activeBankIds)).toBe(false);
    expect(isTransactionMissingBank(txs[4], activeBankIds)).toBe(false);
    expect(getTransactionBankImpacts(txs[1])).toEqual([]);
    expect(getTransactionBankImpacts(txs[4])).toEqual([]);

    const bankSnap = calculateBankReconciliationSnapshot(txs, banks);
    const ledgerSnap = calculateLedgerSnapshot(txs, envelopes, thirdParties);

    // Nubank: +150000 - 40000 - 20000 = 90000
    // Itaú: +40000 - 10000 - 5000 + 12000 = 37000
    expect(bankSnap.expectedByBank["bank-nubank"]).toBe(90000);
    expect(bankSnap.expectedByBank["bank-itau"]).toBe(37000);
    expect(bankSnap.expectedByBank["bank-deleted"]).toBeUndefined();
    expect(bankSnap.unattributedCents).toBe(0);
    expect(bankSnap.unattributedTransactionIds).toEqual([]);
    expect(bankSnap.isPerBankTrackingReady).toBe(true);

    const sumByBank = Object.values(bankSnap.expectedByBank).reduce(
      (sum, val) => sum + val,
      0
    );
    expect(sumByBank + bankSnap.unattributedCents).toBe(
      ledgerSnap.expectedBankBalanceCents
    );

    const perBank = calculatePerBankReconciliations({
      banks: [
        { id: "bank-nubank", name: "Nubank", actualCents: 92500, yieldCents: 2500 }, // 90000 adjusted -> MATCHED
        { id: "bank-itau", name: "Itaú", actualCents: 35000, yieldCents: 0 }, // 35000 vs 37000 -> DEFICIT (-2000)
      ],
      expectedByBank: bankSnap.expectedByBank,
      envelopes,
    });
    expect(perBank[0].result.status).toBe("MATCHED");
    expect(perBank[0].result.discrepancyCents).toBe(0);
    expect(perBank[1].result.status).toBe("DEFICIT");
    expect(perBank[1].result.discrepancyCents).toBe(-2000);
  });

  it("flags transactions with null or soft-deleted bank_id as unattributed while keeping the sum invariant", () => {
    const txs: TransactionRecord[] = [
      makeTx({
        id: "tx-in-nu",
        type: "INCOME",
        amount_cents: 100000,
        bank_id: "bank-nubank",
      }),
      makeTx({
        id: "tx-missing-bank",
        type: "EXPENSE",
        amount_cents: 15000,
        payment_method: "PIX_DEBIT",
        status: "PAID",
        bank_id: null,
      }),
      makeTx({
        id: "tx-deleted-bank",
        type: "EXPENSE",
        amount_cents: 5000,
        payment_method: "CREDIT",
        status: "PAID",
        bank_id: "bank-deleted",
      }),
      // Soft-deleted tx should be ignored completely
      makeTx({
        id: "tx-soft-deleted",
        type: "EXPENSE",
        amount_cents: 99999,
        payment_method: "PIX_DEBIT",
        status: "PAID",
        bank_id: null,
        deleted_at: BASE_TIME + 10,
      }),
    ];

    const bankSnap = calculateBankReconciliationSnapshot(txs, banks);
    const ledgerSnap = calculateLedgerSnapshot(txs, envelopes, thirdParties);

    expect(bankSnap.isPerBankTrackingReady).toBe(false);
    expect(bankSnap.unattributedTransactionIds).toEqual([
      "tx-missing-bank",
      "tx-deleted-bank",
    ]);
    expect(bankSnap.expectedByBank["bank-nubank"]).toBe(100000);
    expect(bankSnap.unattributedCents).toBe(-20000);

    const sumByBank = Object.values(bankSnap.expectedByBank).reduce(
      (sum, val) => sum + val,
      0
    );
    expect(sumByBank + bankSnap.unattributedCents).toBe(
      ledgerSnap.expectedBankBalanceCents
    );

    const perBankSurplus = calculatePerBankReconciliations({
      banks: [
        { id: "bank-nubank", name: "Nubank", actualCents: 105000, yieldCents: 1000 },
      ],
      expectedByBank: bankSnap.expectedByBank,
      envelopes,
    });
    expect(perBankSurplus[0].result.status).toBe("SURPLUS");
    expect(perBankSurplus[0].result.discrepancyCents).toBe(4000);
  });
});
