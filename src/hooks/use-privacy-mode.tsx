"use client";

import * as React from "react";
import { formatCents } from "@/lib/money";

const PRIVACY_STORAGE_KEY = "befin_privacy_mode_v1";
const PRIVACY_EVENT_NAME = "befin:privacy-mode-change";
const MASKED_VALUE = "R$ ••••";

export interface PrivacyModeContextValue {
  isPrivate: boolean;
  togglePrivacy: () => void;
  maskValue: (formatted: string) => string;
  formatPrivateCents: (cents: number) => string;
}

const DEFAULT_CONTEXT: PrivacyModeContextValue = {
  isPrivate: false,
  togglePrivacy: () => {},
  maskValue: (formatted: string) => formatted,
  formatPrivateCents: (cents: number) => formatCents(cents),
};

const PrivacyModeContext =
  React.createContext<PrivacyModeContextValue>(DEFAULT_CONTEXT);

function subscribePrivacyStore(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => callback();
  window.addEventListener(PRIVACY_EVENT_NAME, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(PRIVACY_EVENT_NAME, handler);
    window.removeEventListener("storage", handler);
  };
}

function getPrivacySnapshot(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(PRIVACY_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function getServerPrivacySnapshot(): boolean {
  return false;
}

export function PrivacyModeProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const isPrivate = React.useSyncExternalStore(
    subscribePrivacyStore,
    getPrivacySnapshot,
    getServerPrivacySnapshot,
  );

  const togglePrivacy = React.useCallback(() => {
    const next = !getPrivacySnapshot();
    try {
      window.localStorage.setItem(PRIVACY_STORAGE_KEY, next ? "1" : "0");
    } catch {
      // Ignore storage quota errors
    }
    window.dispatchEvent(new Event(PRIVACY_EVENT_NAME));
  }, []);

  const maskValue = React.useCallback(
    (formatted: string) => (isPrivate ? MASKED_VALUE : formatted),
    [isPrivate],
  );

  const formatPrivateCents = React.useCallback(
    (cents: number) => (isPrivate ? MASKED_VALUE : formatCents(cents)),
    [isPrivate],
  );

  const value = React.useMemo<PrivacyModeContextValue>(
    () => ({
      isPrivate,
      togglePrivacy,
      maskValue,
      formatPrivateCents,
    }),
    [isPrivate, togglePrivacy, maskValue, formatPrivateCents],
  );

  return (
    <PrivacyModeContext.Provider value={value}>
      {children}
    </PrivacyModeContext.Provider>
  );
}

export function usePrivacyMode(): PrivacyModeContextValue {
  return React.useContext(PrivacyModeContext);
}
