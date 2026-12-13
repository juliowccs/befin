import { distributeByPercentages } from "./money";

export type {
  DistributionTemplateItem,
  DistributionTemplateMode,
  DistributionTemplateRecord,
} from "./distribution-templates";

export type TransactionType = "INCOME" | "EXPENSE" | "TRANSFER";
export type PaymentMethod = "PIX_DEBIT" | "CREDIT";
export type TransactionStatus = "PAID" | "PENDING" | "RECEIVED";
export type EnvelopeColor =
  | "lavender"
  | "mint"
  | "peach"
  | "sky"
  | "butter"
  | "blush";

export interface BankRecord {
  id: string;
  name: string;
  balance_cents: number;
  updated_at: number;
  deleted_at?: number | null;
}

export interface EnvelopeRecord {
  id: string;
  name: string;
  color: EnvelopeColor;
  icon: string;
  is_emergency_fund: boolean;
  updated_at: number;
  deleted_at?: number | null;
}

export interface ThirdPartyRecord {
  id: string;
  name: string;
  updated_at: number;
  deleted_at?: number | null;
}

export interface TransactionEditEntry {
  edited_at: number;
  summary?: string;
}

export interface TransactionRecord {
  id: string;
  type: TransactionType;
  amount_cents: number;
  description: string;
  date: string;
  payment_method: PaymentMethod;
  status: TransactionStatus;
  from_envelope_id: string | null;
  to_envelope_id: string | null;
  third_party_id: string | null;
  bank_id: string | null;
  to_bank_id?: string | null;
  installment_group_id?: string | null;
  installment_number?: number | null;
  installment_total?: number | null;
  created_at?: number | null;
  edit_history?: TransactionEditEntry[] | null;
  updated_at: number;
  deleted_at?: number | null;
}

export interface ReconciliationRecord {
  id: string;
  date: string;
  expected_cents: number;
  actual_cents: number;
  yield_cents: number;
  discrepancy_cents: number;
  notes: string;
  updated_at: number;
  deleted_at?: number | null;
}

export interface LedgerSnapshot {
  freeBalanceCents: number;
  envelopeBalances: Record<string, number>;
  totalEnvelopesCents: number;
  creditPayableCents: number;
  receivablesByThirdParty: Record<string, number>;
  thirdPartyReceivableCents: number;
  thirdPartyReceivedCents: number;
  thirdPartyPixReceivableCents: number;
  expectedBankBalanceCents: number;
}

export interface ReconciliationResult {
  expectedCents: number;
  actualCents: number;
  adjustedActualCents: number;
  yieldCents: number;
  discrepancyCents: number;
  status: "MATCHED" | "SURPLUS" | "DEFICIT";
  isYieldCompatible: boolean;
  suggestsEmergencyFundTransfer: boolean;
  emergencyEnvelopeId: string | null;
  autoAdjustmentAllowed: false;
}

export interface BankImpact {
  bankId: string | null;
  deltaCents: number;
}

export interface BankReconciliationSnapshot {
  expectedByBank: Record<string, number>;
  unattributedCents: number;
  unattributedTransactionIds: string[];
  isPerBankTrackingReady: boolean;
}

export interface PerBankReconciliationItem {
  bankId: string;
  bankName: string;
  result: ReconciliationResult;
}

export interface DistributionAllocation {
  envelopeId: string;
  value: number;
}

export type NewTransactionInput = Omit<
  TransactionRecord,
  "id" | "updated_at" | "deleted_at" | "created_at" | "edit_history"
>;

/**
 * Returns true if a local-first record has not been soft-deleted.
 */
export function isActive<T extends { deleted_at?: number | null }>(
  record: T
): boolean {
  return record.deleted_at == null;
}

/**
 * Computes the complete ledger snapshot strictly in integer cents.
 */
export function calculateLedgerSnapshot(
  transactions: TransactionRecord[],
  envelopes: EnvelopeRecord[],
  thirdParties: ThirdPartyRecord[] = []
): LedgerSnapshot {
  const activeEnvelopes = envelopes.filter(isActive);
  const activeThirdParties = thirdParties.filter(isActive);
  const activeTransactions = transactions.filter(isActive);

  let freeBalanceCents = 0;
  let creditPayableCents = 0;
  let thirdPartyReceivableCents = 0;
  let thirdPartyReceivedCents = 0;
  let thirdPartyPixReceivableCents = 0;

  const envelopeBalances: Record<string, number> = {};
  for (const env of activeEnvelopes) {
    envelopeBalances[env.id] = 0;
  }

  const receivablesByThirdParty: Record<string, number> = {};
  for (const tp of activeThirdParties) {
    receivablesByThirdParty[tp.id] = 0;
  }

  for (const tx of activeTransactions) {
    const amount = Math.trunc(tx.amount_cents);

    if (tx.type === "INCOME") {
      if (tx.to_envelope_id == null) {
        freeBalanceCents += amount;
      } else {
        envelopeBalances[tx.to_envelope_id] =
          (envelopeBalances[tx.to_envelope_id] ?? 0) + amount;
      }
      continue;
    }

    if (tx.type === "TRANSFER") {
      if (tx.from_envelope_id == null) {
        freeBalanceCents -= amount;
      } else {
        envelopeBalances[tx.from_envelope_id] =
          (envelopeBalances[tx.from_envelope_id] ?? 0) - amount;
      }

      if (tx.to_envelope_id == null) {
        freeBalanceCents += amount;
      } else {
        envelopeBalances[tx.to_envelope_id] =
          (envelopeBalances[tx.to_envelope_id] ?? 0) + amount;
      }
      continue;
    }

    if (tx.type === "EXPENSE") {
      if (tx.third_party_id != null) {
        // Third-party expenses NEVER reduce user envelopes or Free Balance
        if (tx.status === "PENDING") {
          receivablesByThirdParty[tx.third_party_id] =
            (receivablesByThirdParty[tx.third_party_id] ?? 0) + amount;
          thirdPartyReceivableCents += amount;
          if (tx.payment_method === "PIX_DEBIT") {
            thirdPartyPixReceivableCents += amount;
          }
        } else if (tx.status === "RECEIVED" && tx.payment_method === "CREDIT") {
          thirdPartyReceivedCents += amount;
        }
        continue;
      }

      if (tx.from_envelope_id == null) {
        freeBalanceCents -= amount;
      } else {
        envelopeBalances[tx.from_envelope_id] =
          (envelopeBalances[tx.from_envelope_id] ?? 0) - amount;
      }

      if (tx.payment_method === "CREDIT" && tx.status === "PENDING") {
        creditPayableCents += amount;
      }
    }
  }

  const totalEnvelopesCents = activeEnvelopes.reduce(
    (sum, env) => sum + (envelopeBalances[env.id] ?? 0),
    0
  );

  // Equation of Truth:
  // Expected = Sum(Envelopes) + FreeBalance + CreditPayable(User) + ThirdPartyReceived(Credit) - ThirdPartyPixReceivable
  const expectedBankBalanceCents =
    totalEnvelopesCents +
    freeBalanceCents +
    creditPayableCents +
    thirdPartyReceivedCents -
    thirdPartyPixReceivableCents;

  return {
    freeBalanceCents,
    envelopeBalances,
    totalEnvelopesCents,
    creditPayableCents,
    receivablesByThirdParty,
    thirdPartyReceivableCents,
    thirdPartyReceivedCents,
    thirdPartyPixReceivableCents,
    expectedBankBalanceCents,
  };
}

/**
 * Evaluates the bank reconciliation discrepancy after deducting accumulated bank
 * yields from the physical bank balance. Never creates auto-adjustments on deficit.
 */
export function calculateReconciliation(params: {
  expectedCents: number;
  actualCents: number;
  yieldCents?: number;
  envelopes?: EnvelopeRecord[];
}): ReconciliationResult {
  const expectedCents = Math.trunc(params.expectedCents);
  const actualCents = Math.trunc(params.actualCents);
  const yieldCents = Math.max(0, Math.trunc(params.yieldCents ?? 0));
  const adjustedActualCents = actualCents - yieldCents;
  const discrepancyCents = adjustedActualCents - expectedCents;

  const status: ReconciliationResult["status"] =
    discrepancyCents === 0
      ? "MATCHED"
      : discrepancyCents > 0
        ? "SURPLUS"
        : "DEFICIT";

  const emergencyEnvelope = params.envelopes?.find(
    (env) => isActive(env) && Boolean(env.is_emergency_fund)
  );

  const isYieldCompatible = yieldCents > 0 && discrepancyCents === 0;
  const suggestsEmergencyFundTransfer = false;

  return {
    expectedCents,
    actualCents,
    adjustedActualCents,
    yieldCents,
    discrepancyCents,
    status,
    isYieldCompatible,
    suggestsEmergencyFundTransfer,
    emergencyEnvelopeId: emergencyEnvelope?.id ?? null,
    autoAdjustmentAllowed: false,
  };
}

/**
 * Returns the physical bank balance impacts of a single transaction in integer cents.
 * Envelope-only transfers and pending credit expenses (before payment/receipt) have zero physical bank impact.
 */
export function getTransactionBankImpacts(tx: TransactionRecord): BankImpact[] {
  if (!isActive(tx)) return [];
  const amount = Math.trunc(tx.amount_cents);

  if (tx.type === "INCOME") {
    return [{ bankId: tx.bank_id ?? null, deltaCents: amount }];
  }

  if (tx.type === "TRANSFER") {
    if (tx.to_bank_id != null) {
      return [
        { bankId: tx.bank_id ?? null, deltaCents: -amount },
        { bankId: tx.to_bank_id, deltaCents: amount },
      ];
    }
    return [];
  }

  if (tx.type === "EXPENSE") {
    if (tx.third_party_id == null) {
      if (tx.payment_method === "CREDIT" && tx.status === "PENDING") {
        return [];
      }
      return [{ bankId: tx.bank_id ?? null, deltaCents: -amount }];
    }

    if (tx.payment_method === "PIX_DEBIT" && tx.status === "PENDING") {
      return [{ bankId: tx.bank_id ?? null, deltaCents: -amount }];
    }
    if (tx.payment_method === "CREDIT" && tx.status === "RECEIVED") {
      return [{ bankId: tx.bank_id ?? null, deltaCents: amount }];
    }
    return [];
  }

  return [];
}

/**
 * Returns true if the transaction affects physical bank balances and lacks an active bank on any impact.
 */
export function isTransactionMissingBank(
  tx: TransactionRecord,
  activeBankIds: Set<string>
): boolean {
  const impacts = getTransactionBankImpacts(tx);
  return impacts.some(
    (impact) => !impact.bankId || !activeBankIds.has(impact.bankId)
  );
}

/**
 * Groups expected physical bank balances by bank_id and tracks any unattributed balance/transactions.
 */
export function calculateBankReconciliationSnapshot(
  transactions: TransactionRecord[],
  banks: BankRecord[]
): BankReconciliationSnapshot {
  const activeBanks = banks.filter(isActive);
  const activeBankIds = new Set(activeBanks.map((b) => b.id));

  const expectedByBank: Record<string, number> = {};
  for (const bank of activeBanks) {
    expectedByBank[bank.id] = 0;
  }

  let unattributedCents = 0;
  const unattributedTransactionIds: string[] = [];

  for (const tx of transactions) {
    if (!isActive(tx)) continue;
    const impacts = getTransactionBankImpacts(tx);
    if (impacts.length === 0) continue;

    let hasMissingBank = false;
    for (const impact of impacts) {
      if (impact.bankId && activeBankIds.has(impact.bankId)) {
        expectedByBank[impact.bankId] =
          (expectedByBank[impact.bankId] ?? 0) + impact.deltaCents;
      } else {
        unattributedCents += impact.deltaCents;
        hasMissingBank = true;
      }
    }

    if (hasMissingBank) {
      unattributedTransactionIds.push(tx.id);
    }
  }

  return {
    expectedByBank,
    unattributedCents,
    unattributedTransactionIds,
    isPerBankTrackingReady:
      activeBanks.length > 0 && unattributedTransactionIds.length === 0,
  };
}

/**
 * Evaluates reconciliation results individually for each bank.
 */
export function calculatePerBankReconciliations(params: {
  banks: Array<{
    id: string;
    name: string;
    actualCents: number;
    yieldCents: number;
  }>;
  expectedByBank: Record<string, number>;
  envelopes?: EnvelopeRecord[];
}): PerBankReconciliationItem[] {
  return params.banks.map((bank) => ({
    bankId: bank.id,
    bankName: bank.name,
    result: calculateReconciliation({
      expectedCents: params.expectedByBank[bank.id] ?? 0,
      actualCents: bank.actualCents,
      yieldCents: bank.yieldCents,
      envelopes: params.envelopes,
    }),
  }));
}

/**
 * Generates TRANSFER transactions from Free Balance (`from_envelope_id = null`)
 * to target envelopes in either FIXED (cents) or PERCENTAGE mode.
 */
export function createDistributionTransfers(params: {
  freeBalanceCents: number;
  mode: "FIXED" | "PERCENTAGE";
  allocations: DistributionAllocation[];
  date?: string;
  envelopeNames?: Record<string, string>;
}): NewTransactionInput[] {
  const { freeBalanceCents, mode, allocations, envelopeNames } = params;
  const date = params.date ?? new Date().toISOString().slice(0, 10);

  if (!Number.isInteger(freeBalanceCents) || freeBalanceCents < 0) {
    throw new Error("Saldo Livre deve ser não-negativo para distribuição.");
  }

  const validAllocations = allocations.filter(
    (item) => item.envelopeId && item.value > 0
  );
  if (validAllocations.length === 0) {
    return [];
  }

  let amounts: number[];
  if (mode === "FIXED") {
    amounts = validAllocations.map((item) => {
      if (!Number.isInteger(item.value) || item.value < 0) {
        throw new Error("Valores de distribuição fixa devem ser centavos inteiros.");
      }
      return item.value;
    });
    const totalAllocated = amounts.reduce((sum, val) => sum + val, 0);
    if (totalAllocated > freeBalanceCents) {
      throw new Error("Distribuição excede o Saldo Livre disponível.");
    }
  } else {
    const percentages = validAllocations.map((item) => item.value);
    amounts = distributeByPercentages(freeBalanceCents, percentages);
  }

  return validAllocations
    .map((item, idx) => ({
      type: "TRANSFER" as const,
      amount_cents: amounts[idx],
      description: envelopeNames?.[item.envelopeId]
        ? `Distribuição para ${envelopeNames[item.envelopeId]}`
        : "Distribuição do Saldo Livre",
      date,
      payment_method: "PIX_DEBIT" as const,
      status: "PAID" as const,
      from_envelope_id: null,
      to_envelope_id: item.envelopeId,
      third_party_id: null,
      bank_id: null,
    }))
    .filter((tx) => tx.amount_cents > 0);
}

/**
 * Returns the next lifecycle status for an active non-PAID transaction, or null if none.
 */
export function getNextTransactionStatus(
  tx: TransactionRecord
): TransactionStatus | null {
  if (!isActive(tx) || tx.status === "PAID") {
    return null;
  }
  if (tx.type === "EXPENSE" && tx.third_party_id != null) {
    if (tx.payment_method === "CREDIT") {
      return tx.status === "PENDING" ? "RECEIVED" : "PAID";
    }
    return "PAID";
  }
  return tx.status === "PENDING" ? "PAID" : null;
}

/**
 * Pure helper that returns an updated transaction list advancing PENDING/RECEIVED items
 * without duplicating or re-applying envelope deductions.
 */
export function settleTransactions(
  transactions: TransactionRecord[],
  transactionIds?: string[],
  now: number = Date.now(),
  options?: { forcePaid?: boolean }
): TransactionRecord[] {
  const targetIds = transactionIds ? new Set(transactionIds) : null;

  return transactions.map((tx) => {
    if (!isActive(tx) || tx.status === "PAID") {
      return tx;
    }
    if (targetIds && !targetIds.has(tx.id)) {
      return tx;
    }
    const nextStatus = options?.forcePaid
      ? "PAID"
      : getNextTransactionStatus(tx);
    if (!nextStatus) {
      return tx;
    }
    return {
      ...tx,
      status: nextStatus,
      updated_at: now,
    };
  });
}

export interface EnvelopeTransactionsFilter {
  month?: string; // "YYYY-MM" or "ALL"
  startDate?: string; // "YYYY-MM-DD"
  endDate?: string; // "YYYY-MM-DD"
  type?: TransactionType | TransactionType[] | "ALL";
}

/**
 * Filters and sorts active transactions involving a specific envelope.
 */
export function filterEnvelopeTransactions(
  transactions: TransactionRecord[],
  envelopeId: string,
  filter: EnvelopeTransactionsFilter = {}
): TransactionRecord[] {
  const { month = "ALL", startDate, endDate, type = "ALL" } = filter;

  return transactions
    .filter((tx) => {
      if (!isActive(tx)) return false;
      if (tx.from_envelope_id !== envelopeId && tx.to_envelope_id !== envelopeId) {
        return false;
      }
      if (month !== "ALL" && !tx.date.startsWith(month)) {
        return false;
      }
      if (startDate && tx.date < startDate) {
        return false;
      }
      if (endDate && tx.date > endDate) {
        return false;
      }
      if (Array.isArray(type)) {
        if (type.length > 0 && !type.includes(tx.type)) {
          return false;
        }
      } else if (type !== "ALL" && tx.type !== type) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (b.date !== a.date) return b.date.localeCompare(a.date);
      return b.updated_at - a.updated_at;
    });
}
