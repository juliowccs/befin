import { isActive, type TransactionRecord } from "./ledger";
import { formatCents } from "./money";

export type BillingTransaction = TransactionRecord & {
  installment_number?: number | null;
  installment_total?: number | null;
};

/**
 * Formats pending third-party expenses into a clean, copyable WhatsApp billing summary
 * without including the person's name.
 */
export function formatThirdPartyBillingMessage(
  transactions: BillingTransaction[],
): string {
  const pending = transactions
    .filter(
      (tx) =>
        isActive(tx) &&
        tx.type === "EXPENSE" &&
        tx.status === "PENDING",
    )
    .sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return a.id.localeCompare(b.id);
    });

  if (pending.length === 0) {
    return "";
  }

  let totalCents = 0;
  const lines = pending.map((tx) => {
    const cents = Math.trunc(tx.amount_cents);
    totalCents += cents;

    const cleanDesc = tx.description.trim() || "Compra registrada";
    const hasInstallmentMeta =
      typeof tx.installment_number === "number" &&
      typeof tx.installment_total === "number" &&
      tx.installment_total > 1;
    const installmentTag = hasInstallmentMeta
      ? `(${tx.installment_number}/${tx.installment_total})`
      : "";
    const needsTag =
      Boolean(installmentTag) && !cleanDesc.includes(installmentTag);

    const label = needsTag ? `${cleanDesc} ${installmentTag}` : cleanDesc;
    return `- ${label} — ${formatCents(cents)}`;
  });

  return [
    "Resumo de compras:",
    ...lines,
    "",
    `*Total: ${formatCents(totalCents)}*`,
  ].join("\n");
}

export function buildWhatsAppShareUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}
