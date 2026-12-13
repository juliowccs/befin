"use client";

import * as React from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { toast } from "sonner";
import { useParams } from "next/navigation";
import { ArrowLeft, Funnel, ShieldCheck } from "@phosphor-icons/react";
import { BefinMascot } from "@/components/brand/befin-mascot";
import { TransactionRow } from "@/components/transactions/transaction-row";
import { DateRangeFilter } from "@/components/transactions/date-range-filter";

const NewTransactionDialog = dynamic(
  () =>
    import("@/components/transactions/new-transaction-dialog").then(
      (m) => m.NewTransactionDialog
    ),
  { ssr: false }
);
const TransactionDetailDrawer = dynamic(
  () =>
    import("@/components/transactions/transaction-detail-drawer").then(
      (m) => m.TransactionDetailDrawer
    ),
  { ssr: false }
);
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { MultiSelect, type MultiSelectOption } from "@/components/ui/multi-select";
import { useBefinData } from "@/hooks/use-befin-data";
import { usePrivacyMode } from "@/hooks/use-privacy-mode";
import { getEnvelopeColorStyle, getEnvelopeIcon } from "@/lib/envelope-styles";
import {
  deleteTransaction,
  restoreTransaction,
  settleTransactionsInDb,
} from "@/lib/db";
import { showUndoDeleteToast } from "@/lib/undo-toast";
import {
  filterEnvelopeTransactions,
  type TransactionRecord,
  type TransactionType,
} from "@/lib/ledger";

const TYPE_OPTIONS: MultiSelectOption[] = [
  { value: "EXPENSE", label: "Gastos" },
  { value: "INCOME", label: "Receitas" },
  { value: "TRANSFER", label: "Transferências" },
];

export default function CaixinhaExtratoPage() {
  const params = useParams<{ id: string }>();
  const envelopeId = params?.id ?? "";
  const { formatPrivateCents } = usePrivacyMode();

  const { isLoading, banks, envelopes, thirdParties, transactions, snapshot } =
    useBefinData();

  const [startDate, setStartDate] = React.useState<string>("");
  const [endDate, setEndDate] = React.useState<string>("");
  const [typeFilter, setTypeFilter] = React.useState<TransactionType[]>([]);
  const [detailIds, setDetailIds] = React.useState<string[]>([]);
  const [isDetailOpen, setIsDetailOpen] = React.useState(false);
  const [editingTransaction, setEditingTransaction] =
    React.useState<TransactionRecord | null>(null);
  const [editSessionKey, setEditSessionKey] = React.useState(0);
  const [isSettling, setIsSettling] = React.useState(false);
  const settleLockRef = React.useRef(false);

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

  const transactionsById = React.useMemo(
    () => Object.fromEntries(transactions.map((tx) => [tx.id, tx])),
    [transactions]
  );

  const detailTransactions = React.useMemo(
    () =>
      detailIds
        .map((id) => transactionsById[id])
        .filter((tx): tx is TransactionRecord => Boolean(tx)),
    [detailIds, transactionsById]
  );

  const allEnvelopeTransactions = React.useMemo(
    () => filterEnvelopeTransactions(transactions, envelopeId),
    [transactions, envelopeId]
  );

  const filteredTransactions = React.useMemo(
    () =>
      filterEnvelopeTransactions(transactions, envelopeId, {
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        type: typeFilter,
      }),
    [transactions, envelopeId, startDate, endDate, typeFilter]
  );

  const handleOpenDetail = (tx: TransactionRecord) => {
    setDetailIds([tx.id]);
    setIsDetailOpen(true);
  };

  const handleSettleIds = async (
    ids: string[],
    options?: { bankId?: string | null }
  ) => {
    if (ids.length === 0 || settleLockRef.current) return;
    settleLockRef.current = true;
    setIsSettling(true);
    try {
      await settleTransactionsInDb(ids, options);
      toast.success(
        ids.length === 1
          ? "Lançamento quitado"
          : `${ids.length} lançamentos quitados`
      );
    } catch {
      toast.error("Não foi possível quitar os lançamentos.");
    } finally {
      settleLockRef.current = false;
      setIsSettling(false);
    }
  };

  const handleDeleteTransaction = async (item: TransactionRecord) => {
    try {
      await deleteTransaction(item.id);
      showUndoDeleteToast({
        message: "Movimentação excluída",
        restoreMessage: "Movimentação restaurada",
        onUndo: () => restoreTransaction(item.id),
      });
    } catch {
      toast.error("Não foi possível excluir a movimentação.");
    }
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
        <CardHeader className="items-center text-center">
          <BefinMascot pose="detective" mood="curious" size="md" />
          <CardTitle>Caixinha não encontrada</CardTitle>
          <CardDescription>
            Esta caixinha pode ter sido removida ou não existe.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex justify-center">
          <Link href="/caixinhas">
            <Button variant="outline">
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
          <Button variant="ghost" size="sm">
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
            <DateRangeFilter
              startDate={startDate}
              endDate={endDate}
              onChange={(nextStart, nextEnd) => {
                setStartDate(nextStart);
                setEndDate(nextEnd);
              }}
              className="w-full sm:w-auto sm:min-w-[300px]"
            />
            <div className="w-full sm:w-44">
              <MultiSelect
                values={typeFilter}
                onChange={(vals) => setTypeFilter(vals as TransactionType[])}
                options={TYPE_OPTIONS}
                placeholder="Todos os tipos"
                aria-label="Filtrar por tipo"
              />
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {filteredTransactions.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
              <BefinMascot pose="detective" mood="curious" size="md" />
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

      {Boolean(editingTransaction) && (
        <NewTransactionDialog
          open={Boolean(editingTransaction)}
          onOpenChange={(open) => {
            if (!open) setEditingTransaction(null);
          }}
          transaction={editingTransaction}
          sessionKey={editSessionKey}
        />
      )}

      {isDetailOpen && (
        <TransactionDetailDrawer
          open={isDetailOpen}
          onOpenChange={(open) => {
            setIsDetailOpen(open);
            if (!open) setDetailIds([]);
          }}
          transactions={detailTransactions}
          envelopesById={envelopesById}
          banksById={banksById}
          thirdPartiesById={thirdPartiesById}
          onEdit={(item) => {
            setEditingTransaction(item);
            setEditSessionKey((k) => k + 1);
          }}
          onDelete={handleDeleteTransaction}
          onSettle={handleSettleIds}
          isSettling={isSettling}
        />
      )}
    </div>
  );
}
