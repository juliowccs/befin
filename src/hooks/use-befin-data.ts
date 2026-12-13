"use client";

import { useMemo } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db";
import {
  type RecentDeletionItem,
  buildRecentDeletions,
} from "@/lib/recent-deletions";
import {
  type BankRecord,
  type DistributionTemplateRecord,
  type EnvelopeRecord,
  type LedgerSnapshot,
  type ReconciliationRecord,
  type ThirdPartyRecord,
  type TransactionRecord,
  calculateLedgerSnapshot,
  isActive,
} from "@/lib/ledger";

export interface BefinDataState {
  isLoading: boolean;
  banks: BankRecord[];
  envelopes: EnvelopeRecord[];
  thirdParties: ThirdPartyRecord[];
  transactions: TransactionRecord[];
  reconciliations: ReconciliationRecord[];
  distributionTemplates: DistributionTemplateRecord[];
  recentDeletions: RecentDeletionItem[];
  snapshot: LedgerSnapshot;
}

const EMPTY_SNAPSHOT: LedgerSnapshot = {
  freeBalanceCents: 0,
  envelopeBalances: {},
  totalEnvelopesCents: 0,
  creditPayableCents: 0,
  receivablesByThirdParty: {},
  thirdPartyReceivableCents: 0,
  thirdPartyReceivedCents: 0,
  thirdPartyPixReceivableCents: 0,
  expectedBankBalanceCents: 0,
};

export function useBefinData(): BefinDataState {
  const rawBanks = useLiveQuery(() => db.banks.toArray(), [], undefined);
  const rawEnvelopes = useLiveQuery(() => db.envelopes.toArray(), [], undefined);
  const rawThirdParties = useLiveQuery(
    () => db.third_parties.toArray(),
    [],
    undefined
  );
  const rawTransactions = useLiveQuery(
    () => db.transactions.toArray(),
    [],
    undefined
  );
  const rawReconciliations = useLiveQuery(
    () => db.reconciliations.toArray(),
    [],
    undefined
  );
  const rawTemplates = useLiveQuery(
    () => db.distribution_templates.toArray(),
    [],
    undefined
  );

  const isLoading =
    rawBanks === undefined ||
    rawEnvelopes === undefined ||
    rawThirdParties === undefined ||
    rawTransactions === undefined ||
    rawReconciliations === undefined ||
    rawTemplates === undefined;

  return useMemo(() => {
    if (isLoading) {
      return {
        isLoading: true,
        banks: [],
        envelopes: [],
        thirdParties: [],
        transactions: [],
        reconciliations: [],
        distributionTemplates: [],
        recentDeletions: [],
        snapshot: EMPTY_SNAPSHOT,
      };
    }

    const banks = rawBanks
      .filter(isActive)
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
    const envelopes = rawEnvelopes.filter(isActive).sort((a, b) => {
      if (a.is_emergency_fund !== b.is_emergency_fund) {
        return a.is_emergency_fund ? -1 : 1;
      }
      return a.name.localeCompare(b.name, "pt-BR");
    });
    const thirdParties = rawThirdParties
      .filter(isActive)
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
    const transactions = rawTransactions.filter(isActive).sort((a, b) => {
      if (b.date !== a.date) return b.date.localeCompare(a.date);
      return b.updated_at - a.updated_at;
    });
    const reconciliations = rawReconciliations
      .filter(isActive)
      .sort((a, b) => {
        if (b.date !== a.date) return b.date.localeCompare(a.date);
        return b.updated_at - a.updated_at;
      });
    const distributionTemplates = rawTemplates
      .filter(isActive)
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

    const recentDeletions = buildRecentDeletions({
      envelopes: rawEnvelopes,
      transactions: rawTransactions,
      banks: rawBanks,
      thirdParties: rawThirdParties,
      distributionTemplates: rawTemplates,
    });

    const snapshot = calculateLedgerSnapshot(
      transactions,
      envelopes,
      thirdParties
    );

    return {
      isLoading: false,
      banks,
      envelopes,
      thirdParties,
      transactions,
      reconciliations,
      distributionTemplates,
      recentDeletions,
      snapshot,
    };
  }, [
    isLoading,
    rawBanks,
    rawEnvelopes,
    rawThirdParties,
    rawTransactions,
    rawReconciliations,
    rawTemplates,
  ]);
}
