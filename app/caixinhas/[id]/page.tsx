"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Funnel, ShieldCheck } from "@phosphor-icons/react";
import { TransactionDetailDrawer } from "@/components/transactions/transaction-detail-drawer";
import { TransactionRow } from "@/components/transactions/transaction-row";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Select, type SelectOptionItem } from "@/components/ui/select";
import { useBefinData } from "@/hooks/use-befin-data";
import { usePrivacyMode } from "@/hooks/use-privacy-mode";
import { getEnvelopeColorStyle, getEnvelopeIcon } from "@/lib/envelope-styles";
import {
  filterEnvelopeTransactions,
  type TransactionRecord,
  type TransactionType,
} from "@/lib/ledger";

const TYPE_OPTIONS: SelectOptionItem[] = [
  { value: "ALL", label: "Todos os tipos" },
  { value: "INCOME", label: "Entradas" },
  { value: "EXPENSE", label: "Saídas" },
  { value: "TRANSFER", label: "Transferências" },
];

function formatMonthLabel(monthKey: string): string {
  const [year, month] = monthKey.split("-");
  if (!year || !month) return monthKey;
  const date = new Date(Number(year), Number(month) - 1, 1);
  return new Intl.DateTimeFormat("pt-BR", {
    month: "long",
    year: "numeric",
  }).format(date);
}

export default function CaixinhaExtratoPage() {
  const params = useParams<{ id: string }>();
  const envelopeId = params?.id ?? "";
  const { formatPrivateCents } = usePrivacyMode();

  const { isLoading, banks, envelopes, thirdParties, transactions, snapshot } =
    useBefinData();

  const [monthFilter, setMonthFilter] = React.useState<string>("ALL");
  const [typeFilter, setTypeFilter] = React.useState<"ALL" | TransactionType>(
    "ALL"
  );
  const [detailTransactions, setDetailTransactions] = React.useState<
    TransactionRecord[]
  >([]);
  const [isDetailOpen, setIsDetailOpen] = React.useState(false);

  const envelope = React.useMemo(
    () => envelopes.find((e) => e.id === envelopeId) ?? null,
    [envelopes, envelopeId]
  );

  const envelopesById = React.useMemo(
    () => Object.fromEntries(envelopes.map((e) => [e.id, e])),
    [envelopes]
  );

  const banksById = React.useMemo(
    () => Object.fromEntries(banks.map((b) => [b.id, b])),
    [banks]
  );

  const thirdPartiesById = React.useMemo(
    () => Object.fromEntries(thirdParties.map((tp) => [tp.id, tp])),
    [thirdParties]
  );

  const allEnvelopeTransactions = React.useMemo(
    () => filterEnvelopeTransactions(transactions, envelopeId),
    [transactions, envelopeId]
  );

  const monthOptions = React.useMemo<SelectOptionItem[]>(() => {
    const months = Array.from(
      new Set(allEnvelopeTransactions.map((tx) => tx.date.slice(0, 7)))
    ).sort((a, b) => b.localeCompare(a));

    return [
      { value: "ALL", label: "Todos os meses" },
      ...months.map((m) => ({
        value: m,
        label: formatMonthLabel(m),
      })),
    ];
  }, [allEnvelopeTransactions]);

  const filteredTransactions = React.useMemo(
    () =>
      filterEnvelopeTransactions(transactions, envelopeId, {
        month: monthFilter,
        type: typeFilter,
      }),
    [transactions, envelopeId, monthFilter, typeFilter]
  );

  const handleOpenDetail = (tx: TransactionRecord) => {
    setDetailTransactions([tx]);
    setIsDetailOpen(true);
  };

  if (isLoading) {
    return (
      <div className="flex flex-col gap-4">
        <div className="h-28 animate-pulse rounded-3xl bg-surface" />
        <div className="h-64 animate-pulse rounded-3xl bg-surface" />
      </div>
    );
  }

  if (!envelope) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Caixinha não encontrada</CardTitle>
          <CardDescription>
            Esta caixinha pode ter sido removida ou não existe.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Link href="/caixinhas">
            <Button variant="outline" className="cursor-pointer">
              <ArrowLeft className="h-4 w-4" />
              Voltar para Caixinhas
            </Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  const colorStyle = getEnvelopeColorStyle(envelope.color);
  const Icon = getEnvelopeIcon(envelope.icon);
  const balanceCents = snapshot.envelopeBalances[envelope.id] ?? 0;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-3">
        <Link href="/caixinhas">
          <Button variant="ghost" size="sm" className="cursor-pointer">
            <ArrowLeft className="h-4 w-4" />
            Voltar
          </Button>
        </Link>
      </div>

      <Card>
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3.5">
            <div
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${colorStyle.bgClass} ${colorStyle.textClass}`}
            >
              <Icon className="h-6 w-6" weight="duotone" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-xl sm:text-2xl font-bold text-primary">
                  {envelope.name}
                </h1>
                {envelope.is_emergency_fund && (
                  <Badge variant="sage" className="gap-1">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Reserva
                  </Badge>
                )}
              </div>
              <p className="text-sm text-text-secondary">
                {allEnvelopeTransactions.length}{" "}
                {allEnvelopeTransactions.length === 1
                  ? "movimentação registrada"
                  : "movimentações registradas"}
              </p>
            </div>
          </div>

          <div className="sm:text-right">
            <p className="text-xs font-medium uppercase tracking-wide text-text-muted">
              Saldo atual
            </p>
            <p className="font-display text-2xl sm:text-3xl font-bold tabular-nums text-primary">
              {formatPrivateCents(balanceCents)}
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-lg">Extrato da Caixinha</CardTitle>
            <CardDescription>
              Toque em uma movimentação para ver detalhes, editar ou excluir.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Funnel className="h-4 w-4 text-text-muted hidden sm:block" />
            <div className="w-44">
              <Select
                value={monthFilter}
                onChange={(e) => setMonthFilter(e.target.value)}
                options={monthOptions}
                aria-label="Filtrar por mês"
              />
            </div>
            <div className="w-44">
              <Select
                value={typeFilter}
                onChange={(e) =>
                  setTypeFilter(e.target.value as "ALL" | TransactionType)
                }
                options={TYPE_OPTIONS}
                aria-label="Filtrar por tipo"
              />
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {filteredTransactions.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
              <p className="text-sm font-medium text-primary">
                Nenhuma movimentação encontrada
              </p>
              <p className="text-xs text-text-secondary">
                Ajuste os filtros ou registre uma nova movimentação.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border/60">
              {filteredTransactions.map((tx) => (
                <div
                  key={tx.id}
                  onClick={() => handleOpenDetail(tx)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleOpenDetail(tx);
                    }
                  }}
                  className="cursor-pointer transition-colors hover:bg-surface/60"
                >
                  <TransactionRow
                    transaction={tx}
                    envelopesById={envelopesById}
                    banksById={banksById}
                    thirdPartiesById={thirdPartiesById}
                  />
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <TransactionDetailDrawer
        open={isDetailOpen}
        onOpenChange={setIsDetailOpen}
        transactions={detailTransactions}
        envelopesById={envelopesById}
        banksById={banksById}
        thirdPartiesById={thirdPartiesById}
      />
    </div>
  );
}
