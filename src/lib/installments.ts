import { v7 as uuidv7 } from "uuid";
import {
  isActive,
  type NewTransactionInput,
  type TransactionRecord,
} from "./ledger";

/**
 * Advances an ISO date (`YYYY-MM-DD`) by `monthsToAdd` months, clamping the day
 * to the target month's last day when needed (e.g., Jan 31 + 1 month -> Feb 28).
 */
export function addMonthsClamped(isoDate: string, monthsToAdd: number): string {
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;

  const year = Number(parts[0]);
  const month = Number(parts[1]); // 1-12
  const day = Number(parts[2]);

  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day)
  ) {
    return isoDate;
  }

  const totalMonths = year * 12 + (month - 1) + monthsToAdd;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonthIndex = totalMonths % 12; // 0-11
  const lastDayOfTargetMonth = new Date(
    Date.UTC(targetYear, targetMonthIndex + 1, 0),
  ).getUTCDate();
  const clampedDay = Math.min(day, lastDayOfTargetMonth);

  const yyyy = String(targetYear).padStart(4, "0");
  const mm = String(targetMonthIndex + 1).padStart(2, "0");
  const dd = String(clampedDay).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Splits a single transaction input into `totalInstallments` monthly transactions
 * with exact integer cent division (remainder added to installment #1).
 */
export function buildInstallmentTransactions(
  baseInput: NewTransactionInput,
  totalInstallments: number,
): NewTransactionInput[] {
  const count = Math.max(1, Math.min(24, Math.trunc(totalInstallments)));
  if (count === 1) {
    return [baseInput];
  }

  const totalCents = Math.max(0, Math.trunc(baseInput.amount_cents));
  const baseCents = Math.floor(totalCents / count);
  const remainderCents = totalCents - baseCents * count;
  const groupId = uuidv7();
  const cleanDescription = baseInput.description.trim();

  return Array.from({ length: count }, (_, idx) => {
    const installmentNumber = idx + 1;
    return {
      ...baseInput,
      amount_cents: baseCents + (idx === 0 ? remainderCents : 0),
      description: `${cleanDescription} (${installmentNumber}/${count})`,
      date: addMonthsClamped(baseInput.date, idx),
      installment_group_id: groupId,
      installment_number: installmentNumber,
      installment_total: count,
    };
  });
}

export interface FutureInstallmentMonthGroup {
  monthKey: string;
  label: string;
  totalCents: number;
  items: TransactionRecord[];
}

function formatMonthLabelPtBr(monthKey: string): string {
  const [yearStr, monthStr] = monthKey.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  if (!Number.isInteger(year) || !Number.isInteger(month)) return monthKey;
  const date = new Date(year, month - 1, 1);
  const raw = new Intl.DateTimeFormat("pt-BR", {
    month: "long",
    year: "numeric",
  }).format(date);
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

/**
 * Groups active pending installment expenses strictly in future months (> referenceIsoDate's YYYY-MM).
 */
export function groupFutureInstallmentsByMonth(
  transactions: TransactionRecord[],
  referenceIsoDate: string,
): FutureInstallmentMonthGroup[] {
  const currentMonthKey = referenceIsoDate.slice(0, 7);
  const groups = new Map<string, TransactionRecord[]>();

  for (const tx of transactions) {
    if (!isActive(tx)) continue;
    if (tx.type !== "EXPENSE" || tx.status !== "PENDING") continue;
    if ((tx.installment_total ?? 1) <= 1) continue;

    const monthKey = tx.date.slice(0, 7);
    if (monthKey <= currentMonthKey) continue;

    const list = groups.get(monthKey) ?? [];
    list.push(tx);
    groups.set(monthKey, list);
  }

  return Array.from(groups.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([monthKey, items]) => {
      const sortedItems = [...items].sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        return a.description.localeCompare(b.description, "pt-BR");
      });
      const totalCents = sortedItems.reduce(
        (sum, item) => sum + Math.trunc(item.amount_cents),
        0,
      );
      return {
        monthKey,
        label: formatMonthLabelPtBr(monthKey),
        totalCents,
        items: sortedItems,
      };
    });
}
