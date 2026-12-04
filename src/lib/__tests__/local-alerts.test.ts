import { describe, expect, it } from "vitest";
import {
  daysUntilDayOfMonth,
  DEFAULT_LOCAL_ALERTS_CONFIG,
  evaluateLocalAlerts,
} from "../local-alerts";

describe("local-alerts", () => {
  it("computes days until target day of month including month rollover", () => {
    expect(daysUntilDayOfMonth("2026-12-04", 4)).toBe(0);
    expect(daysUntilDayOfMonth("2026-12-04", 7)).toBe(3);
    expect(daysUntilDayOfMonth("2026-12-30", 2)).toBe(3);
    expect(daysUntilDayOfMonth("2026-02-26", 31)).toBe(2); // Feb 28 clamping
  });

  it("evaluates close, due, and third-party alerts within 3 days", () => {
    const alerts = evaluateLocalAlerts(
      {
        ...DEFAULT_LOCAL_ALERTS_CONFIG,
        enabled: true,
        invoiceCloseDay: 6,
        invoiceDueDay: 7,
        notifyThirdParties: true,
      },
      {
        creditPayableCents: 45000,
        thirdPartyReceivableCents: 12000,
      },
      "2026-12-04",
    );

    expect(alerts.map((a) => a.id)).toEqual([
      "invoice-close",
      "invoice-due",
      "third-parties-receivable",
    ]);
    expect(alerts[0].title).toBe("Fechamento da fatura em 2 dias");
    expect(alerts[1].title).toBe("Vencimento da fatura em 3 dias");
  });

  it("returns no alerts when disabled or outside the 3-day window", () => {
    expect(
      evaluateLocalAlerts(
        { ...DEFAULT_LOCAL_ALERTS_CONFIG, enabled: false, invoiceCloseDay: 5 },
        { creditPayableCents: 10000, thirdPartyReceivableCents: 5000 },
        "2026-12-04",
      ),
    ).toEqual([]);

    expect(
      evaluateLocalAlerts(
        {
          ...DEFAULT_LOCAL_ALERTS_CONFIG,
          enabled: true,
          invoiceCloseDay: 20,
          invoiceDueDay: 25,
          notifyThirdParties: true,
        },
        { creditPayableCents: 10000, thirdPartyReceivableCents: 5000 },
        "2026-12-04",
      ),
    ).toEqual([]);
  });
});
