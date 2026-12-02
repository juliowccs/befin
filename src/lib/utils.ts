import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

const UUID_V7_HEX_RE = /^[0-9a-f]{12}7[0-9a-f]{3}[89ab][0-9a-f]{15}$/i;

/**
 * Extracts the embedded 48-bit Unix millisecond timestamp from a UUIDv7 string.
 * Returns null if the input is not a valid UUIDv7.
 */
export function getUuidV7Timestamp(id: string): number | null {
  const hex = id.replace(/-/g, "");
  if (!UUID_V7_HEX_RE.test(hex)) {
    return null;
  }
  const timestampMs = Number.parseInt(hex.slice(0, 12), 16);
  return Number.isFinite(timestampMs) ? timestampMs : null;
}
