"use client";

import * as React from "react";
import Link from "next/link";
import { Bell, X } from "@phosphor-icons/react";
import { useBefinData } from "@/hooks/use-befin-data";
import { usePrivacyMode } from "@/hooks/use-privacy-mode";
import { todayIsoDate } from "@/lib/db";
import {
  evaluateLocalAlerts,
  getLocalAlertsConfig,
  getServerLocalAlertsConfig,
  saveLocalAlertsConfig,
  subscribeLocalAlertsConfig,
} from "@/lib/local-alerts";

const emptySubscribe = () => () => {};

export function LocalAlertsBanner() {
  const { isLoading, snapshot } = useBefinData();
  const { maskValue } = usePrivacyMode();

  const config = React.useSyncExternalStore(
    subscribeLocalAlertsConfig,
    getLocalAlertsConfig,
    getServerLocalAlertsConfig,
  );

  const todayIso = React.useSyncExternalStore(
    emptySubscribe,
    todayIsoDate,
    () => null,
  );

  const alerts = React.useMemo(() => {
    if (isLoading || !todayIso) return [];
    return evaluateLocalAlerts(config, snapshot, todayIso, maskValue);
  }, [isLoading, todayIso, config, snapshot, maskValue]);

  React.useEffect(() => {
    if (
      isLoading ||
      !todayIso ||
      !config.enabled ||
      alerts.length === 0 ||
      config.lastNotifiedDate === todayIso ||
      typeof Notification === "undefined" ||
      Notification.permission !== "granted"
    ) {
      return;
    }

    const firstAlert = alerts[0];
    if (!firstAlert) return;

    saveLocalAlertsConfig({ lastNotifiedDate: todayIso });

    const showLocalNotification = async () => {
      try {
        if ("serviceWorker" in navigator) {
          const registration = await navigator.serviceWorker.ready;
          await registration.showNotification(firstAlert.title, {
            body: firstAlert.description,
            icon: "/icon.svg",
            tag: `befin-alert-${todayIso}`,
          });
          return;
        }
        new Notification(firstAlert.title, {
          body: firstAlert.description,
          icon: "/icon.svg",
        });
      } catch {
        // Ignore browser notification restrictions gracefully
      }
    };

    void showLocalNotification();
  }, [isLoading, todayIso, config.enabled, config.lastNotifiedDate, alerts]);

  if (!todayIso || config.dismissedDate === todayIso || alerts.length === 0) {
    return null;
  }

  return (
    <div
      role="region"
      aria-label="Alertas financeiros locais"
      className="mb-5 flex flex-col gap-2"
    >
      {alerts.map((alert) => {
        const isAmber = alert.tone === "amber";
        return (
          <div
            key={alert.id}
            className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 text-xs ${
              isAmber
                ? "border-amber-text/20 bg-amber-bg/70 text-amber-text"
                : "border-mauve-text/20 bg-mauve-bg/70 text-mauve-text"
            }`}
          >
            <Link
              href={alert.href}
              className="flex items-center gap-2.5 min-w-0 flex-1 hover:underline"
            >
              <Bell size={16} weight="duotone" className="shrink-0" />
              <div className="min-w-0">
                <span className="font-bold">{alert.title}: </span>
                <span className="opacity-90">{alert.description}</span>
              </div>
            </Link>
            <button
              type="button"
              aria-label="Dispensar alertas de hoje"
              onClick={() => saveLocalAlertsConfig({ dismissedDate: todayIso })}
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl hover:bg-black/5 cursor-pointer"
            >
              <X size={14} weight="bold" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
