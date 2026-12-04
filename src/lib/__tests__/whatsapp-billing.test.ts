import { describe, expect, it } from "vitest";
import type { TransactionRecord } from "../ledger";
import {
  type BillingTransaction,
  buildWhatsAppShareUrl,
  formatThirdPartyBillingMessage,
} from "../whatsapp-billing";

function makeTx(
  overrides: Partial<BillingTransaction> = {},
): BillingTransaction {
  return {
    id: "01900000-0000-7000-8000-000000000001",
    type: "EXPENSE",
    amount_cents: 5000,
    description: "Farmácia",
    date: "2026-12-01",
    payment_method: "CREDIT",
    status: "PENDING",
    from_envelope_id: null,
    to_envelope_id: null,
    third_party_id: "tp-1",
    bank_id: null,
    updated_at: 1000,
    deleted_at: null,
    ...overrides,
  };
}

describe("whatsapp-billing", () => {
  it("returns empty string when there are no active pending expenses", () => {
    const paid = makeTx({ status: "PAID" });
    const deleted = makeTx({ deleted_at: 1234 });
    expect(formatThirdPartyBillingMessage([paid, deleted])).toBe("");
  });

  it("formats multiple pending items chronologically with exact integer cent total and no person name", () => {
    const txs: TransactionRecord[] = [
      makeTx({
        id: "01900000-0000-7000-8000-000000000002",
        description: "Supermercado",
        amount_cents: 12345,
        date: "2026-12-03",
      }),
      makeTx({
        id: "01900000-0000-7000-8000-000000000001",
        description: "Padaria",
        amount_cents: 2555,
        date: "2026-12-01",
      }),
    ];

    const message = formatThirdPartyBillingMessage(txs);
    expect(message).toContain("Resumo de compras:");
    expect(message).toContain("- Padaria — R$");
    expect(message).toContain("25,55");
    expect(message).toContain("- Supermercado — R$");
    expect(message).toContain("123,45");
    expect(message).toContain("*Total: R$");
    expect(message).toContain("149,00*");
    expect(message.indexOf("Padaria")).toBeLessThan(
      message.indexOf("Supermercado"),
    );
    expect(message).not.toContain("Mãe");
  });

  it("appends installment tag when metadata exists and is not already in description", () => {
    const msg = formatThirdPartyBillingMessage([
      makeTx({
        description: "Tênis",
        amount_cents: 10000,
        installment_number: 2,
        installment_total: 4,
      }),
      makeTx({
        id: "01900000-0000-7000-8000-000000000002",
        description: "Jaqueta (1/3)",
        amount_cents: 20000,
        installment_number: 1,
        installment_total: 3,
      }),
    ]);

    expect(msg).toContain("- Tênis (2/4) —");
    expect(msg).toContain("- Jaqueta (1/3) —");
    expect(msg).not.toContain("(1/3) (1/3)");
  });

  it("builds a valid wa.me share URL", () => {
    const url = buildWhatsAppShareUrl("Resumo:\n- Item — R$ 10,00");
    expect(url.startsWith("https://wa.me/?text=")).toBe(true);
    expect(decodeURIComponent(url.replace("https://wa.me/?text=", ""))).toBe(
      "Resumo:\n- Item — R$ 10,00",
    );
  });
});
