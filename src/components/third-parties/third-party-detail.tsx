"use client";

import * as React from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { toast } from "sonner";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  Check,
  CheckCircle,
  Copy,
  CreditCard,
  PencilSimple,
  PixLogo,
  Plus,
  Trash,
  WhatsappLogo,
} from "@phosphor-icons/react";
import { useAppShell } from "@/components/layout/app-shell";
import {
  ThirdPartiesSummary,
  computeThirdPartySummary,
  formatShortDate,
  groupThirdPartyTransactionsByMonth,
} from "@/components/third-parties/third-parties-summary";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useBefinData } from "@/hooks/use-befin-data";
import { usePrivacyMode } from "@/hooks/use-privacy-mode";
import {
  deleteTransaction,
  restoreTransaction,
  settleTransactionsInDb,
} from "@/lib/db";
import type { TransactionRecord, TransactionStatus } from "@/lib/ledger";
import { editorialSpring } from "@/lib/motion";
import { showUndoDeleteToast } from "@/lib/undo-toast";
import { cn } from "@/lib/utils";
import {
  buildWhatsAppShareUrl,
  formatThirdPartyBillingMessage,
} from "@/lib/whatsapp-billing";

const NewTransactionDialog = dynamic(
  () =>
    import("@/components/transactions/new-transaction-dialog").then(
      (mod) => mod.NewTransactionDialog
    ),
  { ssr: false }
);

type StatusFilter = "PENDING" | "RECEIVED" | "PAID" | "ALL";
type MethodFilter = "ALL" | "CREDIT" | "PIX_DEBIT";

const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: "PENDING", label: "Pendentes" },
  { value: "RECEIVED", label: "Recebidos" },
  { value: "PAID", label: "Pagos" },
  { value: "ALL", label: "Todos" },
];

const METHOD_OPTIONS: { value: MethodFilter; label: string }[] = [
  { value: "ALL", label: "Todos" },
  { value: "CREDIT", label: "Crédito" },
  { value: "PIX_DEBIT", label: "Pix/Débito" },
];

function getStatusBadge(status: TransactionStatus) {
  if (status === "PENDING") {
    return { label: "Pendente", variant: "mauve" as const };
  }
  if (status === "RECEIVED") {
    return { label: "Recebido", variant: "amber" as const };
  }
  return { label: "Pago", variant: "sage" as const };
}

function getActionLabel(tx: TransactionRecord): string | null {
  if (tx.status === "PAID") return null;
  if (tx.payment_method === "CREDIT") {
    return tx.status === "PENDING" ? "Marcar recebido" : "Marcar fatura paga";
  }
  return "Marcar pago";
}

export function ThirdPartyDetail({ id }: { id: string }) {
  const { isLoading, thirdParties, transactions, banks } = useBefinData();
  const { formatPrivateCents } = usePrivacyMode();
  const { openNewTransaction } = useAppShell();

  const [statusFilter, setStatusFilter] =
    React.useState<StatusFilter>("PENDING");
  const [methodFilter, setMethodFilter] = React.useState<MethodFilter>("ALL");
  const [isSettlingAll, setIsSettlingAll] = React.useState(false);
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(
    () => new Set()
  );

  const [editingTx, setEditingTx] = React.useState<TransactionRecord | null>(
    null
  );
  const [editSessionKey, setEditSessionKey] = React.useState(0);

  const person = React.useMemo(
    () => thirdParties.find((tp) => tp.id === id) ?? null,
    [thirdParties, id]
  );

  const bankNames = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const bank of banks) {
      map.set(bank.id, bank.name);
    }
    return map;
  }, [banks]);

  const personTransactions = React.useMemo(
    () =>
      transactions.filter(
        (tx) => tx.type === "EXPENSE" && tx.third_party_id === id
      ),
    [transactions, id]
  );

  const summary = React.useMemo(
    () => computeThirdPartySummary(personTransactions),
    [personTransactions]
  );

  const pendingTransactions = React.useMemo(
    () => personTransactions.filter((tx) => tx.status === "PENDING"),
    [personTransactions]
  );

  const filteredTransactions = React.useMemo(
    () =>
      personTransactions.filter((tx) => {
        if (statusFilter !== "ALL" && tx.status !== statusFilter) return false;
        if (methodFilter !== "ALL" && tx.payment_method !== methodFilter) {
          return false;
        }
        return true;
      }),
    [personTransactions, statusFilter, methodFilter]
  );

  const visiblePendingIds = React.useMemo(
    () =>
      filteredTransactions
        .filter((tx) => tx.status === "PENDING")
        .map((tx) => tx.id),
    [filteredTransactions]
  );

  const selectedTransactions = React.useMemo(
    () => filteredTransactions.filter((tx) => selectedIds.has(tx.id)),
    [filteredTransactions, selectedIds]
  );

  const selectedTotalCents = React.useMemo(
    () =>
      selectedTransactions.reduce(
        (sum, tx) => sum + Math.trunc(tx.amount_cents),
        0
      ),
    [selectedTransactions]
  );

  const selectedPendingTxs = React.useMemo(
    () => selectedTransactions.filter((tx) => tx.status === "PENDING"),
    [selectedTransactions]
  );

  const selectedActionableIds = React.useMemo(
    () =>
      selectedTransactions
        .filter((tx) => tx.status !== "PAID")
        .map((tx) => tx.id),
    [selectedTransactions]
  );

  const allVisibleSelected =
    filteredTransactions.length > 0 &&
    selectedTransactions.length === filteredTransactions.length;

  const toggleSelect = (txId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(txId)) {
        next.delete(txId);
      } else {
        next.add(txId);
      }
      return next;
    });
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredTransactions.map((tx) => tx.id)));
    }
  };

  const clearSelection = () => setSelectedIds(new Set());

  const monthGroups = React.useMemo(
    () => groupThirdPartyTransactionsByMonth(filteredTransactions),
    [filteredTransactions]
  );

  const handleSettleSingle = async (tx: TransactionRecord) => {
    const updated = await settleTransactionsInDb([tx.id]);
    if (updated === 0) return;
    if (tx.payment_method === "CREDIT" && tx.status === "PENDING") {
      toast.success("Marcado como recebido");
    } else {
      toast.success("Marcado como pago");
    }
  };

  const handleSettleBatch = async (ids: string[]) => {
    if (ids.length === 0 || isSettlingAll) return;
    setIsSettlingAll(true);
    try {
      const updated = await settleTransactionsInDb(ids);
      if (updated > 0) {
        clearSelection();
        toast.success(
          updated === 1
            ? "1 lançamento quitado"
            : `${updated} lançamentos quitados`
        );
      }
    } finally {
      setIsSettlingAll(false);
    }
  };

  const handleSettleAllVisible = async () => {
    await handleSettleBatch(visiblePendingIds);
  };

  const handleCopyBilling = async (txs: TransactionRecord[] = pendingTransactions) => {
    const msg = formatThirdPartyBillingMessage(txs);
    if (!msg) return;
    try {
      await navigator.clipboard.writeText(msg);
      toast.success("Cobrança copiada!");
    } catch {
      toast.error("Não foi possível copiar.");
    }
  };

  const handleWhatsAppBilling = (txs: TransactionRecord[] = pendingTransactions) => {
    const msg = formatThirdPartyBillingMessage(txs);
    if (!msg) return;
    window.open(buildWhatsAppShareUrl(msg), "_blank", "noopener,noreferrer");
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-10 w-48 animate-pulse rounded-2xl bg-surface" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-28 animate-pulse rounded-3xl border border-border-subtle bg-surface"
            />
          ))}
        </div>
        <div className="h-56 animate-pulse rounded-3xl border border-border-subtle bg-surface" />
      </div>
    );
  }

  if (!person) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center gap-4 py-14 text-center">
          <p className="font-display text-lg font-semibold text-primary">
            Pessoa não encontrada
          </p>
          <p className="text-sm text-text-secondary">
            Esse registro pode ter sido removido ou não existe mais.
          </p>
          <Link
            href="/terceiros"
            className="inline-flex items-center gap-2 rounded-2xl bg-primary px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary/90 cursor-pointer"
          >
            <ArrowLeft size={16} weight="bold" />
            Voltar para Terceiros
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <Link
            href="/terceiros"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-text-secondary transition-colors hover:text-primary cursor-pointer"
          >
            <ArrowLeft size={14} weight="bold" />
            Voltar para Terceiros
          </Link>
          <div className="flex items-center gap-3">
            <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-mauve-bg text-lg font-bold text-mauve-text">
              {person.name.slice(0, 1).toUpperCase()}
            </span>
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-primary sm:text-3xl">
                {person.name}
              </h1>
              <p className="text-sm text-text-secondary">
                Gastos isolados das suas caixinhas virtuais
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {pendingTransactions.length > 0 && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleCopyBilling()}
                className="cursor-pointer"
              >
                <Copy size={15} />
                Copiar
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleWhatsAppBilling()}
                className="cursor-pointer"
              >
                <WhatsappLogo size={15} />
                WhatsApp
              </Button>
            </>
          )}
          {visiblePendingIds.length > 0 && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={isSettlingAll}
              onClick={handleSettleAllVisible}
              className="cursor-pointer"
            >
              <CheckCircle size={15} weight="bold" />
              Quitar tudo ({visiblePendingIds.length})
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            onClick={() =>
              openNewTransaction({
                type: "EXPENSE",
                thirdPartyId: person.id,
              })
            }
            className="cursor-pointer"
          >
            <Plus size={15} weight="bold" />
            Novo gasto
          </Button>
        </div>
      </div>

      {/* KPIs */}
      <ThirdPartiesSummary summary={summary} />

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-3xl border border-border-subtle bg-surface p-4 shadow-editorial sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por status">
          {STATUS_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setStatusFilter(opt.value)}
              className={cn(
                "rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                statusFilter === opt.value
                  ? "bg-primary text-white"
                  : "bg-canvas text-text-secondary hover:bg-surface-lavender/70 hover:text-primary"
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por método">
            {METHOD_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setMethodFilter(opt.value)}
                className={cn(
                  "rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                  methodFilter === opt.value
                    ? "bg-surface-lavender text-primary"
                    : "bg-canvas text-text-secondary hover:bg-surface-lavender/60 hover:text-primary"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {filteredTransactions.length > 0 && (
            <button
              type="button"
              onClick={toggleSelectAllVisible}
              className="rounded-xl border border-border-subtle bg-canvas px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-surface-lavender/70 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {allVisibleSelected ? "Limpar seleção" : "Selecionar todos"}
            </button>
          )}
        </div>
      </div>

      {/* Grouped list */}
      {monthGroups.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center gap-2 py-12 text-center">
            <p className="font-display text-base font-semibold text-primary">
              Nenhum lançamento encontrado
            </p>
            <p className="text-sm text-text-secondary">
              Ajuste os filtros ou registre um novo gasto para {person.name}.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-5">
          {monthGroups.map((group) => (
            <section key={group.monthKey} className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <h2 className="font-display text-sm font-bold uppercase tracking-wider text-text-secondary">
                  {group.label}
                </h2>
                <span className="text-sm font-semibold text-primary tabular-nums">
                  {formatPrivateCents(group.subtotalCents)}
                </span>
              </div>

              <div className="flex flex-col gap-2">
                {group.transactions.map((tx) => {
                  const statusBadge = getStatusBadge(tx.status);
                  const actionLabel = getActionLabel(tx);
                  const bankName = tx.bank_id
                    ? bankNames.get(tx.bank_id)
                    : undefined;
                  const installmentTag =
                    tx.installment_number && tx.installment_total && tx.installment_total > 1
                      ? `${tx.installment_number}/${tx.installment_total}`
                      : null;
                  const isSelected = selectedIds.has(tx.id);

                  return (
                    <div
                      key={tx.id}
                      className={cn(
                        "flex flex-col gap-3 rounded-2xl border p-3.5 shadow-xs transition-colors sm:flex-row sm:items-center sm:justify-between sm:p-4",
                        isSelected
                          ? "border-primary/40 bg-surface-lavender/45"
                          : "border-border-subtle bg-surface"
                      )}
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelect(tx.id)}
                          aria-label={`Selecionar ${tx.description || "lançamento"}`}
                          className="mt-2.5 h-4 w-4 shrink-0 rounded accent-primary cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                        />
                        <span
                          className={cn(
                            "mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
                            tx.payment_method === "CREDIT"
                              ? "bg-amber-bg text-amber-text"
                              : "bg-coral-bg text-coral-text"
                          )}
                        >
                          {tx.payment_method === "CREDIT" ? (
                            <CreditCard size={18} weight="duotone" />
                          ) : (
                            <PixLogo size={18} weight="duotone" />
                          )}
                        </span>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate text-sm font-semibold text-primary">
                              {tx.description || "Compra registrada"}
                            </p>
                            {installmentTag && (
                              <Badge variant="outline" className="text-[11px]">
                                {installmentTag}
                              </Badge>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-xs text-text-secondary">
                            <span className="tabular-nums">
                              {formatShortDate(tx.date)}
                            </span>
                            <span>•</span>
                            <span>
                              {tx.payment_method === "CREDIT"
                                ? "Crédito"
                                : "Pix / Débito"}
                            </span>
                            {bankName && (
                              <>
                                <span>•</span>
                                <span>{bankName}</span>
                              </>
                            )}
                            <Badge variant={statusBadge.variant}>
                              {statusBadge.label}
                            </Badge>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
                        <span className="font-display text-base font-bold text-primary tabular-nums sm:mr-2">
                          {formatPrivateCents(tx.amount_cents)}
                        </span>

                        <div className="flex items-center gap-1">
                          {actionLabel && (
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={() => handleSettleSingle(tx)}
                              className="cursor-pointer"
                            >
                              <Check size={14} weight="bold" />
                              {actionLabel}
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            aria-label={`Editar ${tx.description}`}
                            title="Editar"
                            onClick={() => {
                              setEditingTx(tx);
                              setEditSessionKey((prev) => prev + 1);
                            }}
                            className="cursor-pointer"
                          >
                            <PencilSimple size={16} />
                          </Button>
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            aria-label={`Excluir ${tx.description}`}
                            title="Excluir"
                            onClick={() => {
                              void deleteTransaction(tx.id).then(() =>
                                showUndoDeleteToast({
                                  message: "Lançamento removido",
                                  restoreMessage: "Lançamento restaurado",
                                  onUndo: () => restoreTransaction(tx.id),
                                })
                              );
                            }}
                            className="cursor-pointer text-coral-text hover:bg-coral-bg/60"
                          >
                            <Trash size={16} />
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Floating Multi-select Action Bar */}
      <AnimatePresence>
        {selectedTransactions.length > 0 && (
          <div className="pointer-events-none fixed bottom-22 inset-x-0 z-40 px-4">
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.96 }}
              transition={editorialSpring}
              className="pointer-events-auto mx-auto w-full max-w-2xl rounded-3xl border border-accent-soft bg-primary p-3.5 text-white shadow-editorial-lg"
            >
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-col">
                    <span className="text-xs font-medium text-accent-soft">
                      {selectedTransactions.length} item(ns) selecionado(s)
                    </span>
                    <span className="font-display text-base font-bold tabular-nums">
                      Total: {formatPrivateCents(selectedTotalCents)}
                    </span>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="sm:hidden text-white hover:bg-white/10 hover:text-white cursor-pointer"
                    onClick={clearSelection}
                  >
                    Limpar
                  </Button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="hidden sm:inline-flex text-white hover:bg-white/10 hover:text-white cursor-pointer"
                    onClick={clearSelection}
                  >
                    Limpar
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={selectedPendingTxs.length === 0}
                    onClick={() => void handleCopyBilling(selectedPendingTxs)}
                    className="flex-1 sm:flex-initial cursor-pointer"
                  >
                    <Copy size={15} weight="bold" />
                    Copiar
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={selectedPendingTxs.length === 0}
                    onClick={() => handleWhatsAppBilling(selectedPendingTxs)}
                    className="flex-1 sm:flex-initial cursor-pointer"
                  >
                    <WhatsappLogo size={15} weight="bold" />
                    WhatsApp
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="sage"
                    disabled={selectedActionableIds.length === 0 || isSettlingAll}
                    onClick={() => void handleSettleBatch(selectedActionableIds)}
                    className="flex-1 sm:flex-initial cursor-pointer"
                  >
                    <CheckCircle size={15} weight="bold" />
                    {selectedActionableIds.length > 0
                      ? `Quitar (${selectedActionableIds.length})`
                      : "Nenhuma pendente"}
                  </Button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <NewTransactionDialog
        open={Boolean(editingTx)}
        onOpenChange={(open) => {
          if (!open) setEditingTx(null);
        }}
        transaction={editingTx}
        sessionKey={editSessionKey}
      />
    </div>
  );
}
