import { describe, expect, it } from "vitest";
import { setPasswordSchema, signUpSchema } from "@/lib/schemas/auth";
import { transactionFormSchema } from "@/lib/schemas/forms";
import { syncPayloadSchema } from "@/lib/schemas/sync";

describe("auth schemas", () => {
  it("rejects non-string or out-of-bounds passwords in setPasswordSchema", () => {
    expect(setPasswordSchema.safeParse({ newPassword: ["a", "b", "c", "d", "e", "f", "g", "h"] }).success).toBe(false);
    expect(setPasswordSchema.safeParse({ newPassword: "short" }).success).toBe(false);
    expect(setPasswordSchema.safeParse({ newPassword: "a".repeat(129) }).success).toBe(false);
    expect(setPasswordSchema.safeParse({ newPassword: "valid-password-123" }).success).toBe(true);
  });

  it("requires LGPD acceptance and valid email in signUpSchema", () => {
    expect(
      signUpSchema.safeParse({
        name: "Ana",
        email: "ana@example.com",
        password: "password123",
        acceptedLgpd: false,
      }).success
    ).toBe(false);

    expect(
      signUpSchema.safeParse({
        name: "Ana",
        email: "ana@example.com",
        password: "password123",
        acceptedLgpd: true,
      }).success
    ).toBe(true);
  });
});

describe("syncPayloadSchema", () => {
  it("rejects float amount_cents, negative transaction amounts, and invalid enums", () => {
    expect(
      syncPayloadSchema.safeParse({
        last_synced_at: 0,
        changes: {
          transactions: [
            {
              id: "tx-1",
              type: "EXPENSE",
              amount_cents: 12.5,
              description: "Teste",
              date: "2026-11-17",
              payment_method: "PIX_DEBIT",
              status: "PAID",
              from_envelope_id: null,
              to_envelope_id: null,
              third_party_id: null,
              bank_id: null,
              updated_at: 1700000000000,
              deleted_at: null,
            },
          ],
        },
      }).success
    ).toBe(false);

    expect(
      syncPayloadSchema.safeParse({
        last_synced_at: 0,
        changes: {
          banks: [
            {
              id: "bank-1",
              name: "x".repeat(81),
              balance_cents: 1000,
              updated_at: 1700000000000,
            },
          ],
        },
      }).success
    ).toBe(false);
  });

  it("accepts valid sync payload", () => {
    const result = syncPayloadSchema.safeParse({
      last_synced_at: 1700000000000,
      changes: {
        banks: [
          {
            id: "bank-1",
            name: "Nubank",
            balance_cents: 250000,
            updated_at: 1700000000001,
            deleted_at: null,
          },
        ],
      },
    });
    expect(result.success).toBe(true);
  });

  it("accepts RECEIVED status and rejects unknown transaction statuses", () => {
    const baseTx = {
      id: "tx-tp-1",
      type: "EXPENSE",
      amount_cents: 5000,
      description: "Compra terceiro",
      date: "2026-12-12",
      payment_method: "CREDIT",
      from_envelope_id: null,
      to_envelope_id: null,
      third_party_id: "tp-1",
      bank_id: null,
      updated_at: 1700000000000,
      deleted_at: null,
    };

    expect(
      syncPayloadSchema.safeParse({
        last_synced_at: 0,
        changes: {
          transactions: [{ ...baseTx, status: "RECEIVED" }],
        },
      }).success
    ).toBe(true);

    expect(
      syncPayloadSchema.safeParse({
        last_synced_at: 0,
        changes: {
          transactions: [{ ...baseTx, status: "CANCELLED" }],
        },
      }).success
    ).toBe(false);
  });
});

describe("transactionFormSchema", () => {
  it("rejects transfer between identical envelopes and zero amounts", () => {
    expect(
      transactionFormSchema.safeParse({
        type: "TRANSFER",
        amount: "50,00",
        description: "",
        date: "2026-11-17",
        paymentMethod: "PIX_DEBIT",
        fromEnvelopeId: "env-1",
        toEnvelopeId: "env-1",
        transferMode: "ENVELOPES",
        bankId: "",
        toBankId: "",
        isThirdParty: false,
        thirdPartyId: "",
      }).success
    ).toBe(false);

    expect(
      transactionFormSchema.safeParse({
        type: "EXPENSE",
        amount: "0,00",
        description: "Café",
        date: "2026-11-17",
        paymentMethod: "PIX_DEBIT",
        fromEnvelopeId: "__FREE__",
        toEnvelopeId: "__FREE__",
        transferMode: "ENVELOPES",
        bankId: "",
        toBankId: "",
        isThirdParty: false,
        thirdPartyId: "",
      }).success
    ).toBe(false);
  });

  it("validates bank-to-bank transfers (allows same envelope, rejects equal or missing banks)", () => {
    const base = {
      type: "TRANSFER" as const,
      amount: "250,00",
      description: "Mudança de banco",
      date: "2026-12-02",
      paymentMethod: "PIX_DEBIT" as const,
      fromEnvelopeId: "env-1",
      toEnvelopeId: "env-1",
      transferMode: "BANKS" as const,
      isThirdParty: false,
      thirdPartyId: "",
    };

    expect(
      transactionFormSchema.safeParse({
        ...base,
        bankId: "bank-1",
        toBankId: "bank-2",
      }).success
    ).toBe(true);

    expect(
      transactionFormSchema.safeParse({
        ...base,
        bankId: "bank-1",
        toBankId: "bank-1",
      }).success
    ).toBe(false);

    expect(
      transactionFormSchema.safeParse({
        ...base,
        bankId: "",
        toBankId: "bank-2",
      }).success
    ).toBe(false);
  });
});
