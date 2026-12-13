"use client";

import * as React from "react";
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowsLeftRight,
  ArrowUpRight,
  CalendarBlank,
  CaretRight,
  CheckCircle,
  Clock,
  CreditCard,
  PencilSimple,
  Trash,
  Users,
  Wallet,
} from "@phosphor-icons/react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, type SelectOptionItem } from "@/components/ui/select";
import {
  Drawer,
  DrawerCloseButton,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { usePrivacyMode } from "@/hooks/use-privacy-mode";
import { BankIcon } from "@/lib/bank-icons";
import type {
  BankRecord,
  EnvelopeRecord,
  ThirdPartyRecord,
  TransactionRecord,
} from "@/lib/ledger";
import { resolveTransactionCreatedAt } from "@/lib/transaction-audit";
import { cn } from "@/lib/utils";

export interface TransactionDetailDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  transactions: TransactionRecord[];
  envelopesById: Record<string, EnvelopeRecord>;
  thirdPartiesById: Record<string, ThirdPartyRecord>;
  banksById: Record<string, BankRecord>;
  onEdit?: (tx: TransactionRecord) => void;
  onDelete?: (tx: TransactionRecord) => void | Promise<void>;
  onSettle?: (
    ids: string[],
    options?: { bankId?: string | null }
  ) => void | Promise<void>;
  isSettling?: boolean;
}

function formatDateBr(isoDate: string): string {
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatDateTimeBr(timestampMs: number): string {
  const d = new Date(timestampMs);
  if (Number.isNaN(d.getTime())) return "—";
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  const hours = String(d.getHours()).padStart(2, "0");
  const minutes = String(d.getMinutes()).padStart(2, "0");
  return `${day}/${month}/${year} às ${hours}:${minutes}`;
}

function getTypeMeta(tx: TransactionRecord) {
  const isIncome = tx.type === "INCOME";
  const isTransfer = tx.type === "TRANSFER";
  const isThirdParty = tx.third_party_id != null;

  return {
    isIncome,
    isTransfer,
    isThirdParty,
    label: isIncome ? "Receita" : isTransfer ? "Transferência" : "Gasto",
    amountPrefix: isIncome ? "+" : isTransfer ? "" : "-",
    IconComp: isIncome
      ? ArrowDownLeft
      : isTransfer
        ? ArrowsLeftRight
        : ArrowUpRight,
    iconBgClass: isIncome
      ? "bg-sage-bg text-sage-text"
      : isTransfer
        ? "bg-surface-lavender text-primary"
        : isThirdParty
          ? "bg-mauve-bg text-mauve-text"
          : "bg-amber-bg/70 text-amber-text",
    amountClass: isIncome
      ? "text-sage-text"
      : isThirdParty
        ? "text-mauve-text"
        : "text-primary",
  };
}

function getStatusBadge(tx: TransactionRecord): {
  label: string;
  variant: "sage" | "amber" | "lavender" | "outline";
} {
  if (tx.third_party_id != null) {
    if (tx.payment_method === "CREDIT") {
      if (tx.status === "PENDING") {
        return { label: "A Receber", variant: "amber" };
      }
      if (tx.status === "RECEIVED") {
        return { label: "Recebido • Aguardando fatura", variant: "lavender" };
      }
      return { label: "Fatura Paga", variant: "sage" };
    }
    return tx.status === "PENDING"
      ? { label: "A Receber", variant: "amber" }
      : { label: "Reembolsado", variant: "sage" };
  }
  if (tx.type === "EXPENSE" && tx.payment_method === "CREDIT") {
    return tx.status === "PENDING"
      ? { label: "Crédito: A Pagar", variant: "amber" }
      : { label: "Crédito: Pago", variant: "outline" };
  }
  return tx.status === "PENDING"
    ? { label: "Em aberto", variant: "amber" }
    : { label: "Pago", variant: "sage" };
}

export function TransactionDetailDrawer({
  open,
  onOpenChange,
  transactions,
  envelopesById,
  thirdPartiesById,
  banksById,
  onEdit,
  onDelete,
  onSettle,
  isSettling = false,
}: TransactionDetailDrawerProps) {
  const { isPrivate, formatPrivateCents } = usePrivacyMode();
  const [focusedTxId, setFocusedTxId] = React.useState<string | null>(null);
  const [confirmingDeleteId, setConfirmingDeleteId] = React.useState<
    string | null
  >(null);
  const [isDeleting, setIsDeleting] = React.useState(false);
  const [isLocalSettling, setIsLocalSettling] = React.useState(false);
  const [settleBankOverride, setSettleBankOverride] = React.useState<{
    key: string;
    bankId: string;
  } | null>(null);
  const actionLockRef = React.useRef(false);

  const banksList = React.useMemo(() => Object.values(banksById), [banksById]);

  const activeTx: TransactionRecord | null = React.useMemo(() => {
    if (transactions.length === 0) return null;
    if (transactions.length === 1) return transactions[0] ?? null;
    if (focusedTxId) {
      return transactions.find((tx) => tx.id === focusedTxId) ?? null;
    }
    return null;
  }, [transactions, focusedTxId]);

  const actionableForBankSelect = React.useMemo(() => {
    if (activeTx) {
      return activeTx.status === "PENDING" || activeTx.status === "RECEIVED"
        ? [activeTx]
        : [];
    }
    return transactions.filter(
      (tx) => tx.status === "PENDING" || tx.status === "RECEIVED"
    );
  }, [activeTx, transactions]);

  const shouldShowSettleBankSelect = React.useMemo(
    () =>
      banksList.length > 0 &&
      Boolean(onSettle) &&
      actionableForBankSelect.length > 0 &&
      actionableForBankSelect.some(
        (tx) => tx.payment_method === "CREDIT" || !tx.bank_id
      ),
    [banksList.length, onSettle, actionableForBankSelect]
  );

  React.useEffect(() => {
    if (!open) {
      setFocusedTxId(null);
      setConfirmingDeleteId(null);
    }
  }, [open]);

  React.useEffect(() => {
    setFocusedTxId(null);
    setConfirmingDeleteId(null);
  }, [transactions]);

  const settleBankScopeKey = React.useMemo(
    () => actionableForBankSelect.map((tx) => tx.id).join(","),
    [actionableForBankSelect]
  );

  const defaultSettleBankId = React.useMemo(() => {
    if (actionableForBankSelect.length === 0) return "__KEEP__";
    const firstBankId = actionableForBankSelect[0]?.bank_id ?? null;
    const allShareBank =
      Boolean(firstBankId) &&
      Boolean(firstBankId && banksById[firstBankId]) &&
      actionableForBankSelect.every((tx) => tx.bank_id === firstBankId);
    return allShareBank && firstBankId ? firstBankId : "__KEEP__";
  }, [actionableForBankSelect, banksById]);

  const selectedSettleBankId =
    settleBankOverride?.key === settleBankScopeKey
      ? settleBankOverride.bankId
      : defaultSettleBankId;

  const busy = isSettling || isLocalSettling || isDeleting;

  const handleSettle = async (ids: string[]) => {
    if (!onSettle || ids.length === 0 || actionLockRef.current) return;
    actionLockRef.current = true;
    setIsLocalSettling(true);
    try {
      const settleOptions =
        shouldShowSettleBankSelect &&
        selectedSettleBankId &&
        selectedSettleBankId !== "__KEEP__"
          ? { bankId: selectedSettleBankId }
          : undefined;
      await onSettle(ids, settleOptions);
      onOpenChange(false);
    } finally {
      actionLockRef.current = false;
      setIsLocalSettling(false);
    }
  };

  const renderSettleBankSelector = (selectId: string) => {
    if (!shouldShowSettleBankSelect) return null;
    return (
      <div className="flex flex-col gap-1.5 rounded-2xl border border-border-subtle bg-canvas p-3">
        <Label htmlFor={selectId} className="text-xs">
          Banco da fatura / recebimento (opcional)
        </Label>
        <Select
          id={selectId}
          value={selectedSettleBankId}
          disabled={busy}
          onChange={(e) =>
            setSettleBankOverride({
              key: settleBankScopeKey,
              bankId: e.target.value,
            })
          }
          options={[
            { value: "__KEEP__", label: "Manter atual (não alterar)" },
            ...banksList.map(
              (b): SelectOptionItem => ({
                value: b.id,
                label: b.name,
                icon: <BankIcon name={b.name} />,
              })
            ),
          ]}
        />
      </div>
    );
  };

  const handleConfirmDelete = async (tx: TransactionRecord) => {
    if (!onDelete || actionLockRef.current) return;
    actionLockRef.current = true;
    setIsDeleting(true);
    try {
      await onDelete(tx);
      setConfirmingDeleteId(null);
      onOpenChange(false);
    } finally {
      actionLockRef.current = false;
      setIsDeleting(false);
    }
  };

  const renderSingleView = (tx: TransactionRecord) => {
    const meta = getTypeMeta(tx);
    const statusBadge = getStatusBadge(tx);
    const fromEnvelope = tx.from_envelope_id
      ? envelopesById[tx.from_envelope_id]
      : undefined;
    const toEnvelope = tx.to_envelope_id
      ? envelopesById[tx.to_envelope_id]
      : undefined;
    const thirdParty = tx.third_party_id
      ? thirdPartiesById[tx.third_party_id]
      : undefined;
    const bank = tx.bank_id ? banksById[tx.bank_id] : undefined;

    const createdAtMs = resolveTransactionCreatedAt(tx);
    const editHistory = Array.isArray(tx.edit_history) ? tx.edit_history : [];
    const wasUpdatedLater =
      editHistory.length === 0 && Math.abs(tx.updated_at - createdAtMs) > 60_000;

    let originDestLabel = "Origem / Destino";
    let originDestValue = "Saldo Livre";
    if (meta.isIncome) {
      originDestLabel = "Destino";
      originDestValue = toEnvelope ? toEnvelope.name : "Saldo Livre";
    } else if (meta.isTransfer) {
      originDestLabel = "Movimento";
      originDestValue = `${fromEnvelope ? fromEnvelope.name : "Saldo Livre"} → ${
        toEnvelope ? toEnvelope.name : "Saldo Livre"
      }`;
    } else if (meta.isThirdParty) {
      originDestLabel = "Caixinha";
      originDestValue = "Não abate caixinha";
    } else {
      originDestLabel = "Origem";
      originDestValue = fromEnvelope ? fromEnvelope.name : "Saldo Livre";
    }

    const isConfirmingDelete = confirmingDeleteId === tx.id;

    return (
      <>
        {transactions.length > 1 && (
          <div className="mb-2">
            <button
              type="button"
              onClick={() => {
                setFocusedTxId(null);
                setConfirmingDeleteId(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl px-2 py-1 text-xs font-semibold text-primary hover:bg-surface-lavender transition-colors cursor-pointer"
            >
              <ArrowLeft size={14} weight="bold" />
              Voltar ao grupo ({transactions.length})
            </button>
          </div>
        )}

        <DrawerHeader>
          <div className="flex items-start gap-3 min-w-0">
            <span
              className={cn(
                "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl",
                meta.iconBgClass
              )}
            >
              <meta.IconComp size={20} weight="bold" />
            </span>
            <div className="min-w-0">
              <DrawerDescription className="text-xs font-semibold uppercase tracking-wide">
                {meta.label}
              </DrawerDescription>
              <DrawerTitle
                className={cn("mt-0.5 text-2xl tabular-nums", meta.amountClass)}
              >
                {isPrivate ? "" : meta.amountPrefix}
                {formatPrivateCents(tx.amount_cents)}
              </DrawerTitle>
            </div>
          </div>
          <DrawerCloseButton onClick={() => onOpenChange(false)} />
        </DrawerHeader>

        <div className="flex flex-col gap-4">
          {/* Full Description */}
          <div className="rounded-2xl border border-border-subtle bg-canvas/60 p-3.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
              Descrição
            </span>
            <p className="mt-1 whitespace-pre-wrap break-words text-sm sm:text-base font-medium leading-relaxed text-primary">
              {tx.description}
            </p>
          </div>

          {/* Metadata Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="rounded-2xl border border-border-subtle bg-surface p-3">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
                <CalendarBlank size={13} weight="bold" />
                Data da movimentação
              </span>
              <p className="mt-1 text-sm font-semibold text-primary tabular-nums">
                {formatDateBr(tx.date)}
              </p>
            </div>

            <div className="rounded-2xl border border-border-subtle bg-surface p-3">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
                <Clock size={13} weight="bold" />
                Criado em
              </span>
              <p className="mt-1 text-sm font-semibold text-primary tabular-nums">
                {formatDateTimeBr(createdAtMs)}
              </p>
              {editHistory.length > 0 ? (
                <ul className="mt-1.5 space-y-1 border-t border-border-subtle pt-1.5 text-[11px] text-text-secondary tabular-nums">
                  {editHistory.map((entry, idx) => (
                    <li key={`${entry.edited_at}-${idx}`}>
                      Editado em {formatDateTimeBr(entry.edited_at)}
                      {entry.summary ? ` — ${entry.summary}` : ""}
                    </li>
                  ))}
                </ul>
              ) : (
                wasUpdatedLater && (
                  <p className="mt-0.5 text-[11px] text-text-secondary tabular-nums">
                    Atualizado em {formatDateTimeBr(tx.updated_at)}
                  </p>
                )
              )}
            </div>

            <div className="rounded-2xl border border-border-subtle bg-surface p-3">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
                <Wallet size={13} weight="bold" />
                {originDestLabel}
              </span>
              <p className="mt-1 text-sm font-semibold text-primary break-words">
                {originDestValue}
              </p>
            </div>

            <div className="rounded-2xl border border-border-subtle bg-surface p-3">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
                <CreditCard size={13} weight="bold" />
                Pagamento &amp; Status
              </span>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-semibold text-primary">
                  {tx.payment_method === "CREDIT" ? "Crédito" : "Pix / Débito"}
                </span>
                <Badge variant={statusBadge.variant}>
                  {statusBadge.label}
                </Badge>
              </div>
            </div>

            {meta.isThirdParty && (
              <div className="rounded-2xl border border-border-subtle bg-surface p-3">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
                  <Users size={13} weight="bold" />
                  Terceiro
                </span>
                <p className="mt-1 text-sm font-semibold text-mauve-text">
                  {thirdParty ? thirdParty.name : "Pessoa removida"}
                </p>
              </div>
            )}

            {tx.bank_id && (
              <div className="rounded-2xl border border-border-subtle bg-surface p-3">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
                  Banco
                </span>
                <div className="mt-1 flex items-center gap-2">
                  <BankIcon
                    name={bank?.name ?? ""}
                    className="h-5 w-5 shrink-0"
                  />
                  <p className="text-sm font-semibold text-primary break-words">
                    {bank ? bank.name : "Banco removido"}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Inline Delete Confirmation or Footer Actions */}
          {isConfirmingDelete ? (
            <div className="rounded-2xl border border-coral-text/25 bg-coral-bg/50 p-3.5">
              <p className="text-sm font-semibold text-coral-text">
                Tem certeza que deseja excluir esta movimentação? Esta ação não
                pode ser desfeita.
              </p>
              <div className="mt-3 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={isDeleting}
                  onClick={() => setConfirmingDeleteId(null)}
                >
                  Cancelar
                </Button>
                <Button
                  size="sm"
                  variant="coral"
                  disabled={isDeleting}
                  onClick={() => void handleConfirmDelete(tx)}
                >
                  {isDeleting ? "Excluindo..." : "Confirmar exclusão"}
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3 pt-2 border-t border-border-subtle">
              {renderSettleBankSelector("settle-bank-single")}
              <div className="flex flex-wrap items-center justify-end gap-2">
                {(tx.status === "PENDING" || tx.status === "RECEIVED") && onSettle && (
                <Button
                  size="sm"
                  variant={
                    tx.status === "RECEIVED"
                      ? "sage"
                      : meta.isThirdParty
                        ? "mauve"
                        : "sage"
                  }
                  disabled={busy}
                  onClick={() => void handleSettle([tx.id])}
                >
                  <CheckCircle size={15} weight="bold" />
                  {tx.status === "RECEIVED"
                    ? "Quitar fatura"
                    : meta.isThirdParty
                      ? "Marcar recebido"
                      : "Quitar"}
                </Button>
              )}

              {onEdit && (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => {
                    onOpenChange(false);
                    onEdit(tx);
                  }}
                >
                  <PencilSimple size={15} weight="bold" />
                  Editar
                </Button>
              )}

              {onDelete && (
                <Button
                  size="sm"
                  variant="coral"
                  disabled={busy}
                  onClick={() => setConfirmingDeleteId(tx.id)}
                >
                  <Trash size={15} weight="bold" />
                  Excluir
                </Button>
              )}
              </div>
            </div>
          )}
        </div>
      </>
    );
  };

  const renderGroupView = () => {
    const getSignedAmountCents = (tx: (typeof transactions)[number]) => {
      if (tx.type === "INCOME") return tx.amount_cents;
      if (tx.type === "EXPENSE") return -tx.amount_cents;
      return 0;
    };
    const sumSignedCents = (txs: typeof transactions) =>
      txs.reduce((sum, tx) => sum + getSignedAmountCents(tx), 0);

    const totalCents = sumSignedCents(transactions);
    const pendingTxs = transactions.filter((tx) => tx.status === "PENDING");
    const receivedTxs = transactions.filter((tx) => tx.status === "RECEIVED");
    const paidTxs = transactions.filter((tx) => tx.status === "PAID");
    const pendingCents = sumSignedCents(pendingTxs);
    const receivedCents = sumSignedCents(receivedTxs);
    const paidCents = sumSignedCents(paidTxs);
    const actionableIds = [...pendingTxs, ...receivedTxs].map((tx) => tx.id);

    return (
      <>
        <DrawerHeader>
          <div className="min-w-0">
            <DrawerDescription className="text-xs font-semibold uppercase tracking-wide">
              Resumo de {transactions.length} movimentações
            </DrawerDescription>
            <DrawerTitle className="mt-0.5 text-2xl tabular-nums">
              {formatPrivateCents(totalCents)}
            </DrawerTitle>
          </div>
          <DrawerCloseButton onClick={() => onOpenChange(false)} />
        </DrawerHeader>

        <div className="flex flex-col gap-4">
          {(pendingTxs.length > 0 || receivedTxs.length > 0) && (
            <div className="flex flex-wrap items-center gap-2">
              {pendingTxs.length > 0 && (
                <Badge variant="amber" className="tabular-nums">
                  {pendingTxs.length} em aberto ({formatPrivateCents(pendingCents)})
                </Badge>
              )}
              {receivedTxs.length > 0 && (
                <Badge variant="lavender" className="tabular-nums">
                  {receivedTxs.length} recebido(s) ({formatPrivateCents(receivedCents)})
                </Badge>
              )}
              {paidTxs.length > 0 && (
                <Badge variant="sage" className="tabular-nums">
                  {paidTxs.length} pago(s) ({formatPrivateCents(paidCents)})
                </Badge>
              )}
            </div>
          )}

          <div className="flex max-h-[45vh] flex-col gap-2 overflow-y-auto pr-1">
            {transactions.map((tx) => {
              const meta = getTypeMeta(tx);
              const statusBadge = getStatusBadge(tx);
              const fromEnvelope = tx.from_envelope_id
                ? envelopesById[tx.from_envelope_id]
                : undefined;
              const toEnvelope = tx.to_envelope_id
                ? envelopesById[tx.to_envelope_id]
                : undefined;
              const thirdParty = tx.third_party_id
                ? thirdPartiesById[tx.third_party_id]
                : undefined;

              return (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => setFocusedTxId(tx.id)}
                  className="flex w-full items-start justify-between gap-3 rounded-2xl border border-border-subtle bg-canvas/50 p-3 text-left transition-colors hover:border-accent-soft hover:bg-surface-lavender/40 cursor-pointer"
                >
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <span
                      className={cn(
                        "mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl",
                        meta.iconBgClass
                      )}
                    >
                      <meta.IconComp size={15} weight="bold" />
                    </span>

                    <div className="min-w-0 flex-1">
                      <p className="whitespace-pre-wrap break-words text-sm font-semibold leading-snug text-primary">
                        {tx.description}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span className="text-xs text-text-secondary tabular-nums">
                          {formatDateBr(tx.date)}
                        </span>
                        {meta.isThirdParty ? (
                          <Badge variant="mauve">
                            {thirdParty ? thirdParty.name : "Terceiro"}
                          </Badge>
                        ) : meta.isTransfer ? (
                          <Badge variant="lavender">
                            {fromEnvelope ? fromEnvelope.name : "Saldo Livre"} →{" "}
                            {toEnvelope ? toEnvelope.name : "Saldo Livre"}
                          </Badge>
                        ) : meta.isIncome ? (
                          <Badge variant="sage">
                            {toEnvelope ? toEnvelope.name : "Saldo Livre"}
                          </Badge>
                        ) : (
                          <Badge variant="lavender">
                            {fromEnvelope ? fromEnvelope.name : "Saldo Livre"}
                          </Badge>
                        )}
                        {tx.status !== "PAID" && (
                          <Badge variant={statusBadge.variant}>
                            {statusBadge.label}
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                    <span
                      className={cn(
                        "text-sm font-bold tabular-nums",
                        meta.amountClass
                      )}
                    >
                      {isPrivate ? "" : meta.amountPrefix}
                      {formatPrivateCents(tx.amount_cents)}
                    </span>
                    <CaretRight
                      size={14}
                      weight="bold"
                      className="text-text-secondary"
                    />
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-3 pt-2 border-t border-border-subtle">
            {renderSettleBankSelector("settle-bank-group")}
            <div className="flex flex-wrap items-center justify-end gap-2">
              {actionableIds.length > 0 && onSettle && (
                <Button
                  size="sm"
                  variant="sage"
                  disabled={busy}
                  onClick={() => void handleSettle(actionableIds)}
                >
                  <CheckCircle size={15} weight="bold" />
                  Avançar / Quitar ({actionableIds.length})
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                Fechar
              </Button>
            </div>
          </div>
        </div>
      </>
    );
  };

  return (
    <Drawer open={open && transactions.length > 0} onOpenChange={onOpenChange}>
      {activeTx
        ? renderSingleView(activeTx)
        : transactions.length > 1
          ? renderGroupView()
          : null}
    </Drawer>
  );
}
