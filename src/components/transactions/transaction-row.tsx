"use client";

import * as React from "react";
import { motion } from "motion/react";
import {
  ArrowDownLeft,
  ArrowsLeftRight,
  ArrowUpRight,
  PencilSimple,
  Trash,
} from "@phosphor-icons/react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { usePrivacyMode } from "@/hooks/use-privacy-mode";
import type {
  BankRecord,
  EnvelopeRecord,
  ThirdPartyRecord,
  TransactionRecord,
} from "@/lib/ledger";
import { resolveTransactionCreatedAt } from "@/lib/transaction-audit";
import { editorialSpring, fastTransition } from "@/lib/motion";
import { cn } from "@/lib/utils";

interface TransactionRowProps {
  transaction: TransactionRecord;
  envelopesById: Record<string, EnvelopeRecord>;
  thirdPartiesById: Record<string, ThirdPartyRecord>;
  banksById?: Record<string, BankRecord>;
  selectable?: boolean;
  selected?: boolean;
  onRowClick?: (
    tx: TransactionRecord,
    event: React.MouseEvent<HTMLDivElement>
  ) => void;
  onCheckboxToggle?: (tx: TransactionRecord, shiftKey: boolean) => void;
  onEdit?: (tx: TransactionRecord) => void;
  onDelete?: (tx: TransactionRecord) => void | Promise<void>;
}

function formatDateBr(isoDate: string): string {
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatShortDateTime(timestampMs: number): string {
  const d = new Date(timestampMs);
  if (Number.isNaN(d.getTime())) return "—";
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const hours = String(d.getHours()).padStart(2, "0");
  const minutes = String(d.getMinutes()).padStart(2, "0");
  return `${day}/${month} às ${hours}:${minutes}`;
}

export const TransactionRow = React.forwardRef<
  HTMLDivElement,
  TransactionRowProps
>(function TransactionRow(
  {
    transaction,
    envelopesById,
    thirdPartiesById,
    banksById,
    selectable = false,
    selected = false,
    onRowClick,
    onCheckboxToggle,
    onEdit,
    onDelete,
  },
  ref
) {
  const { isPrivate, formatPrivateCents } = usePrivacyMode();
  const [isDeleteOpen, setIsDeleteOpen] = React.useState(false);
  const [isDeleting, setIsDeleting] = React.useState(false);
  const deleteLockRef = React.useRef(false);

  const handleConfirmDelete = async () => {
    if (!onDelete || deleteLockRef.current) return;
    deleteLockRef.current = true;
    setIsDeleting(true);
    try {
      await onDelete(transaction);
      setIsDeleteOpen(false);
    } finally {
      deleteLockRef.current = false;
      setIsDeleting(false);
    }
  };

  const isIncome = transaction.type === "INCOME";
  const isTransfer = transaction.type === "TRANSFER";
  const isThirdParty = transaction.third_party_id != null;
  const thirdParty = transaction.third_party_id
    ? thirdPartiesById[transaction.third_party_id]
    : undefined;

  const fromEnvelope = transaction.from_envelope_id
    ? envelopesById[transaction.from_envelope_id]
    : undefined;
  const toEnvelope = transaction.to_envelope_id
    ? envelopesById[transaction.to_envelope_id]
    : undefined;
  const isBankTransfer = isTransfer && Boolean(transaction.to_bank_id);
  const fromBank = transaction.bank_id
    ? banksById?.[transaction.bank_id]
    : undefined;
  const toBank = transaction.to_bank_id
    ? banksById?.[transaction.to_bank_id]
    : undefined;

  const IconComp = isIncome
    ? ArrowDownLeft
    : isTransfer
      ? ArrowsLeftRight
      : ArrowUpRight;

  const iconBgClass = isIncome
    ? "bg-sage-bg text-sage-text"
    : isTransfer
      ? "bg-surface-lavender text-primary"
      : isThirdParty
        ? "bg-mauve-bg text-mauve-text"
        : "bg-amber-bg/70 text-amber-text";

  const amountPrefix = isIncome ? "+" : isTransfer ? "" : "-";
  const createdAtMs = resolveTransactionCreatedAt(transaction);
  const editHistory = Array.isArray(transaction.edit_history)
    ? transaction.edit_history
    : [];
  const lastEdit =
    editHistory.length > 0 ? editHistory[editHistory.length - 1] : null;

  return (
    <motion.div
      ref={ref}
      layout="position"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0, transition: editorialSpring }}
      exit={{ opacity: 0, scale: 0.98, transition: fastTransition }}
      onClick={(event) => onRowClick?.(transaction, event)}
      className={cn(
        "group flex items-start sm:items-center justify-between gap-3 rounded-2xl border p-3.5 transition-[background-color,border-color,box-shadow] duration-[var(--duration-quick)] ease-[var(--ease-smooth-out)]",
        selected
          ? "border-accent bg-surface-lavender/65 shadow-xs"
          : "border-border-subtle bg-surface hover:border-accent-soft",
        onRowClick && "cursor-pointer select-none"
      )}
    >
      <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
        {selectable && (
          <div
            className="pt-1 sm:pt-0"
            onClick={(e) => e.stopPropagation()}
          >
            <Checkbox
              checked={selected}
              aria-label={`Selecionar ${transaction.description}`}
              onClick={(e) => {
                e.stopPropagation();
                onCheckboxToggle?.(transaction, e.shiftKey);
              }}
            />
          </div>
        )}

        <span
          className={cn(
            "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl",
            iconBgClass
          )}
        >
          <IconComp size={18} weight="bold" />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="line-clamp-2 text-sm font-semibold leading-snug text-primary">
              {transaction.description}
            </p>
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-text-secondary tabular-nums">
              {formatDateBr(transaction.date)}
            </span>

            {isIncome && (
              <Badge variant="sage">
                {toEnvelope ? toEnvelope.name : "Saldo Livre"}
              </Badge>
            )}

            {isTransfer && isBankTransfer && (
              <>
                <Badge variant="lavender">
                  {fromBank ? fromBank.name : "Banco"} →{" "}
                  {toBank ? toBank.name : "Banco"}
                </Badge>
                <Badge variant="outline">
                  {fromEnvelope ? fromEnvelope.name : "Saldo Livre"}
                </Badge>
              </>
            )}

            {isTransfer && !isBankTransfer && (
              <Badge variant="lavender">
                {fromEnvelope ? fromEnvelope.name : "Saldo Livre"} →{" "}
                {toEnvelope ? toEnvelope.name : "Saldo Livre"}
              </Badge>
            )}

            {transaction.type === "EXPENSE" && !isThirdParty && (
              <Badge variant="lavender">
                {fromEnvelope ? fromEnvelope.name : "Saldo Livre"}
              </Badge>
            )}

            {isThirdParty && (
              <Badge variant="mauve">
                Terceiro: {thirdParty ? thirdParty.name : "Pessoa removida"}
              </Badge>
            )}

            {transaction.type === "EXPENSE" &&
              transaction.payment_method === "CREDIT" &&
              !isThirdParty && (
                <Badge
                  variant={
                    transaction.status === "PENDING" ? "amber" : "outline"
                  }
                >
                  {transaction.status === "PENDING"
                    ? "Crédito: A Pagar"
                    : "Crédito: Pago"}
                </Badge>
              )}

            {isThirdParty && transaction.payment_method === "CREDIT" && (
              <Badge
                variant={
                  transaction.status === "PENDING"
                    ? "amber"
                    : transaction.status === "RECEIVED"
                      ? "lavender"
                      : "sage"
                }
              >
                {transaction.status === "PENDING"
                  ? "A Receber"
                  : transaction.status === "RECEIVED"
                    ? "Recebido • Aguardando fatura"
                    : "Fatura Paga"}
              </Badge>
            )}

            {isThirdParty &&
              transaction.payment_method === "PIX_DEBIT" &&
              transaction.status === "PENDING" && (
                <Badge variant="amber">A Receber</Badge>
              )}

            {isThirdParty &&
              transaction.payment_method === "PIX_DEBIT" &&
              transaction.status === "PAID" && (
                <Badge variant="sage">Reembolsado</Badge>
              )}
          </div>

          <p className="mt-1 text-[11px] text-text-secondary/80 tabular-nums">
            Criado em {formatShortDateTime(createdAtMs)}
            {lastEdit && (
              <span>
                {" "}
                • Editado {editHistory.length}x (última{" "}
                {formatShortDateTime(lastEdit.edited_at)})
              </span>
            )}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <span
          className={cn(
            "text-sm sm:text-base font-bold tabular-nums",
            isIncome
              ? "text-sage-text"
              : isTransfer
                ? "text-primary"
                : isThirdParty
                  ? "text-mauve-text"
                  : "text-primary"
          )}
        >
          {isPrivate ? "" : amountPrefix}
          {formatPrivateCents(transaction.amount_cents)}
        </span>

        {onEdit && (
          <button
            type="button"
            aria-label={`Editar ${transaction.description}`}
            onClick={(e) => {
              e.stopPropagation();
              onEdit(transaction);
            }}
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl text-text-secondary opacity-70 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-surface-lavender hover:text-primary transition-all cursor-pointer"
          >
            <PencilSimple size={15} weight="bold" />
          </button>
        )}

        {onDelete && (
          <button
            type="button"
            aria-label={`Excluir ${transaction.description}`}
            onClick={(e) => {
              e.stopPropagation();
              setIsDeleteOpen(true);
            }}
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl text-text-secondary opacity-70 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-coral-bg hover:text-coral-text transition-all cursor-pointer"
          >
            <Trash size={15} weight="bold" />
          </button>
        )}
      </div>

      {onDelete && (
        <Dialog
          open={isDeleteOpen}
          onOpenChange={setIsDeleteOpen}
          className="sm:max-w-md"
        >
          <div onClick={(e) => e.stopPropagation()}>
            <DialogHeader>
              <div>
                <DialogTitle>Excluir movimentação?</DialogTitle>
                <DialogDescription>
                  Tem certeza que deseja excluir{" "}
                  <span className="font-semibold text-primary">
                    {transaction.description}
                  </span>{" "}
                  ({isPrivate ? "" : amountPrefix}
                  {formatPrivateCents(transaction.amount_cents)})? Você poderá
                  desfazer ou restaurar nas últimas exclusões.
                </DialogDescription>
              </div>
            </DialogHeader>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="outline"
                disabled={isDeleting}
                onClick={() => setIsDeleteOpen(false)}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                variant="coral"
                disabled={isDeleting}
                onClick={() => void handleConfirmDelete()}
              >
                {isDeleting ? "Excluindo..." : "Excluir"}
              </Button>
            </div>
          </div>
        </Dialog>
      )}
    </motion.div>
  );
});
