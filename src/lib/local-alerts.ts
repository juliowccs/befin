import type { LedgerSnapshot } from "./ledger";
import { formatCents } from "./money";

const ALERTS_STORAGE_KEY = "befin_alerts_config_v1";
const ALERTS_EVENT_NAME = "befin:local-alerts-change";

export interface LocalAlertsConfig {
  enabled: boolean;
  invoiceCloseDay: number | null;
  invoiceDueDay: number | null;
  notifyThirdParties: boolean;
  lastNotifiedDate: string | null;
  dismissedDate: string | null;
}

export const DEFAULT_LOCAL_ALERTS_CONFIG: LocalAlertsConfig = {
  enabled: true,
  invoiceCloseDay: null,
  invoiceDueDay: null,
  notifyThirdParties: true,
  lastNotifiedDate: null,
  dismissedDate: null,
};

export interface LocalAlertItem {
  id: string;
  title: string;
  description: string;
  href: string;
  tone: "amber" | "mauve";
}

function clampDay(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const intVal = Math.trunc(value);
  if (intVal < 1 || intVal > 31) return null;
  return intVal;
}

let cachedAlertsRaw: string | null | undefined = undefined;
let cachedAlertsConfig: LocalAlertsConfig = { ...DEFAULT_LOCAL_ALERTS_CONFIG };

export function getServerLocalAlertsConfig(): LocalAlertsConfig {
  return DEFAULT_LOCAL_ALERTS_CONFIG;
}

export function getLocalAlertsConfig(): LocalAlertsConfig {
  if (typeof window === "undefined") {
    return DEFAULT_LOCAL_ALERTS_CONFIG;
  }
  try {
    const raw = window.localStorage.getItem(ALERTS_STORAGE_KEY);
    if (raw === cachedAlertsRaw) {
      return cachedAlertsConfig;
    }
    cachedAlertsRaw = raw;
    if (!raw) {
      cachedAlertsConfig = { ...DEFAULT_LOCAL_ALERTS_CONFIG };
      return cachedAlertsConfig;
    }
    const parsed = JSON.parse(raw) as Partial<LocalAlertsConfig>;
    cachedAlertsConfig = {
      enabled:
        typeof parsed.enabled === "boolean"
          ? parsed.enabled
          : DEFAULT_LOCAL_ALERTS_CONFIG.enabled,
      invoiceCloseDay: clampDay(parsed.invoiceCloseDay),
      invoiceDueDay: clampDay(parsed.invoiceDueDay),
      notifyThirdParties:
        typeof parsed.notifyThirdParties === "boolean"
          ? parsed.notifyThirdParties
          : DEFAULT_LOCAL_ALERTS_CONFIG.notifyThirdParties,
      lastNotifiedDate:
        typeof parsed.lastNotifiedDate === "string"
          ? parsed.lastNotifiedDate
          : null,
      dismissedDate:
        typeof parsed.dismissedDate === "string" ? parsed.dismissedDate : null,
    };
    return cachedAlertsConfig;
  } catch {
    return DEFAULT_LOCAL_ALERTS_CONFIG;
  }
}

export function saveLocalAlertsConfig(
  partial: Partial<LocalAlertsConfig>,
): LocalAlertsConfig {
  const next: LocalAlertsConfig = {
    ...getLocalAlertsConfig(),
    ...partial,
  };
  next.invoiceCloseDay = clampDay(next.invoiceCloseDay);
  next.invoiceDueDay = clampDay(next.invoiceDueDay);

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(ALERTS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
    window.dispatchEvent(new Event(ALERTS_EVENT_NAME));
  }
  return next;
}

export function subscribeLocalAlertsConfig(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => callback();
  window.addEventListener(ALERTS_EVENT_NAME, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(ALERTS_EVENT_NAME, handler);
    window.removeEventListener("storage", handler);
  };
}

/**
 * Calculates how many calendar days remain until the next occurrence of `targetDay`
 * starting from `todayIso` (`YYYY-MM-DD`). Returns 0 when today matches `targetDay`.
 */
export function daysUntilDayOfMonth(
  todayIso: string,
  targetDay: number,
): number {
  const parts = todayIso.split("-");
  if (parts.length !== 3) return 999;
  const year = Number(parts[0]);
  const month = Number(parts[1]); // 1-12
  const day = Number(parts[2]);

  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day)
  ) {
    return 999;
  }

  const safeTarget = Math.max(1, Math.min(31, Math.trunc(targetDay)));

  const resolveOccurrence = (y: number, mIndex: number): Date => {
    const lastDay = new Date(Date.UTC(y, mIndex + 1, 0)).getUTCDate();
    return new Date(Date.UTC(y, mIndex, Math.min(safeTarget, lastDay)));
  };

  const todayUtc = new Date(Date.UTC(year, month - 1, day));
  let targetUtc = resolveOccurrence(year, month - 1);
  if (targetUtc.getTime() < todayUtc.getTime()) {
    const nextMonthIndex = month % 12;
    const nextYear = month === 12 ? year + 1 : year;
    targetUtc = resolveOccurrence(nextYear, nextMonthIndex);
  }

  const diffMs = targetUtc.getTime() - todayUtc.getTime();
  return Math.round(diffMs / (24 * 60 * 60 * 1000));
}

function formatDaysLabel(days: number, noun: string): string {
  if (days === 0) return `${noun} hoje`;
  if (days === 1) return `${noun} amanhã`;
  return `${noun} em ${days} dias`;
}

export function evaluateLocalAlerts(
  config: LocalAlertsConfig,
  snapshot: Pick<
    LedgerSnapshot,
    "creditPayableCents" | "thirdPartyReceivableCents"
  >,
  todayIso: string,
  maskAmount: (formatted: string) => string = (val) => val,
): LocalAlertItem[] {
  if (!config.enabled) return [];

  const alerts: LocalAlertItem[] = [];
  let closeDays: number | null = null;

  if (config.invoiceCloseDay != null) {
    closeDays = daysUntilDayOfMonth(todayIso, config.invoiceCloseDay);
    if (closeDays <= 3) {
      alerts.push({
        id: "invoice-close",
        title: formatDaysLabel(closeDays, "Fechamento da fatura"),
        description:
          snapshot.creditPayableCents > 0
            ? `Você tem ${maskAmount(formatCents(snapshot.creditPayableCents))} no crédito em aberto.`
            : "Confira seus lançamentos no cartão antes do fechamento.",
        href: "/extrato?status=PENDING",
        tone: "amber",
      });
    }
  }

  if (config.invoiceDueDay != null && snapshot.creditPayableCents > 0) {
    const dueDays = daysUntilDayOfMonth(todayIso, config.invoiceDueDay);
    if (dueDays <= 3) {
      alerts.push({
        id: "invoice-due",
        title: formatDaysLabel(dueDays, "Vencimento da fatura"),
        description: `Fatura atual em aberto: ${maskAmount(formatCents(snapshot.creditPayableCents))}.`,
        href: "/extrato?status=PENDING",
        tone: "amber",
      });
    }
  }

  if (config.notifyThirdParties && snapshot.thirdPartyReceivableCents > 0) {
    const shouldRemind = closeDays === null || closeDays <= 3;
    if (shouldRemind) {
      alerts.push({
        id: "third-parties-receivable",
        title: "Cobranças de terceiros pendentes",
        description: `Total a receber: ${maskAmount(formatCents(snapshot.thirdPartyReceivableCents))}.`,
        href: "/extrato?status=PENDING",
        tone: "mauve",
      });
    }
  }

  return alerts;
}
