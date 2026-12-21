"use client";

import * as React from "react";
import {
  CheckCircle,
  CreditCard,
  HandCoins,
  PixLogo,
} from "@phosphor-icons/react";
import { usePrivacyMode } from "@/hooks/use-privacy-mode";
import { isActive, type TransactionRecord } from "@/lib/ledger";
import { cn } from "@/lib/utils";

export interface ThirdPartySummary {
  pendingTotalCents: number;
  pendingCreditCents: number;
  pendingPixDebitCents: number;
  receivedCents: number;
  paidCents: number;
  pendingCount: number;
}

/**
 * Computes third-party expense totals strictly in integer cents.
 * Only active EXPENSE transactions with third_party_id != null are included.
 */
export function computeThirdPartySummary(
  transactions: TransactionRecord[],
  thirdPartyId?: string
): ThirdPartySummary {
  let pendingTotalCents = 0;
  let pendingCreditCents = 0;
  let pendingPixDebitCents = 0;
  let receivedCents = 0;
  let paidCents = 0;
  let pendingCount = 0;

  for (const tx of transactions) {
    if (!isActive(tx)) continue;
    if (tx.type !== "EXPENSE") continue;
    if (tx.third_party_id == null) continue;
    if (thirdPartyId !== undefined && tx.third_party_id !== thirdPartyId) {
      continue;
    }

    const amount = Math.trunc(tx.amount_cents);

    if (tx.status === "PENDING") {
      pendingTotalCents += amount;
      pendingCount += 1;
      if (tx.payment_method === "CREDIT") {
        pendingCreditCents += amount;
      } else {
        pendingPixDebitCents += amount;
      }
    } else if (tx.status === "RECEIVED") {
      receivedCents += amount;
    } else if (tx.status === "PAID") {
      paidCents += amount;
    }
  }

  return {
    pendingTotalCents,
    pendingCreditCents,
    pendingPixDebitCents,
    receivedCents,
    paidCents,
    pendingCount,
  };
}

export interface MonthGroup {
  monthKey: string; // "YYYY-MM"
  label: string;
  subtotalCents: number;
  transactions: TransactionRecord[];
}

export function formatMonthLabel(monthKey: string): string {
  const [yearStr, monthStr] = monthKey.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  if (!year || !month || month < 1 || month > 12) {
    return monthKey;
  }
  const date = new Date(year, month - 1, 1);
  const formatted = new Intl.DateTimeFormat("pt-BR", {
    month: "long",
    year: "numeric",
  }).format(date);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function groupThirdPartyTransactionsByMonth(
  transactions: TransactionRecord[]
): MonthGroup[] {
  const map = new Map<string, TransactionRecord[]>();

  for (const tx of transactions) {
    const monthKey = tx.date.slice(0, 7);
    const list = map.get(monthKey);
    if (list) {
      list.push(tx);
    } else {
      map.set(monthKey, [tx]);
    }
  }

  return Array.from(map.entries())
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([monthKey, txs]) => {
      const sorted = [...txs].sort((a, b) => {
        if (b.date !== a.date) return b.date.localeCompare(a.date);
        return b.updated_at - a.updated_at;
      });
      const subtotalCents = sorted.reduce(
        (sum, tx) => sum + Math.trunc(tx.amount_cents),
        0
      );
      return {
        monthKey,
        label: formatMonthLabel(monthKey),
        subtotalCents,
        transactions: sorted,
      };
    });
}

export function formatShortDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-");
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

interface ThirdPartiesSummaryProps {
  summary: ThirdPartySummary;
  className?: string;
}

export function ThirdPartiesSummary({
  summary,
  className,
}: ThirdPartiesSummaryProps) {
  const { formatPrivateCents } = usePrivacyMode();

  const items = [
    {
      label: "A Receber (Pendente)",
      value: formatPrivateCents(summary.pendingTotalCents),
      helper:
        summary.pendingCount === 1
          ? "1 lançamento em aberto"
          : `${summary.pendingCount} lançamentos em aberto`,
      icon: HandCoins,
      iconBg: "bg-mauve-bg text-mauve-text",
      accent: summary.pendingTotalCents > 0 ? "text-primary" : "text-text-secondary",
    },
    {
      label: "Crédito Pendente",
      value: formatPrivateCents(summary.pendingCreditCents),
      helper: "Impacto R$ 0 no banco",
      icon: CreditCard,
      iconBg: "bg-amber-bg text-amber-text",
      accent: "text-primary",
    },
    {
      label: "Pix / Débito Adiantado",
      value: formatPrivateCents(summary.pendingPixDebitCents),
      helper: "Saiu do saldo físico",
      icon: PixLogo,
      iconBg: "bg-coral-bg text-coral-text",
      accent: "text-primary",
    },
    {
      label: "Recebidos no ciclo",
      value: formatPrivateCents(summary.receivedCents),
      helper: "Aguardando fatura",
      icon: CheckCircle,
      iconBg: "bg-sage-bg text-sage-text",
      accent: "text-primary",
    },
  ];

  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4",
        className
      )}
    >
      {items.map((item) => {
        const IconComp = item.icon;
        return (
          <div
            key={item.label}
            className="flex flex-col justify-between gap-3 rounded-3xl border border-border-subtle bg-surface p-4 shadow-editorial sm:p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-text-secondary">
                {item.label}
              </span>
              <span
                className={cn(
                  "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl",
                  item.iconBg
                )}
              >
                <IconComp size={16} weight="duotone" aria-hidden="true" />
              </span>
            </div>
            <div>
              <p
                className={cn(
                  "font-display text-xl font-bold tracking-tight tabular-nums sm:text-2xl",
                  item.accent
                )}
              >
                {item.value}
              </p>
              <p className="mt-0.5 text-xs text-text-secondary">
                {item.helper}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
