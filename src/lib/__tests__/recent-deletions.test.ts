import { describe, expect, it } from "vitest";
import type {
  BankRecord,
  DistributionTemplateRecord,
  EnvelopeRecord,
  ThirdPartyRecord,
  TransactionRecord,
} from "@/lib/ledger";
import {
  MAX_RECENT_DELETIONS,
  buildRecentDeletions,
  getEntityTypeLabel,
  nextMonotonicTimestamp,
  resolveEnvelopeRestoreUpdate,
} from "@/lib/recent-deletions";
import { syncPayloadSchema } from "@/lib/schemas/sync";
import {
  type SyncDatabaseLike,
  type SyncTableLike,
  collectLocalChanges,
} from "@/lib/sync";

function createMemoryTable<TRecord extends { id: string }>(
  initial: TRecord[] = [],
): SyncTableLike<TRecord> {
  const store = new Map<string, TRecord>(initial.map((r) => [r.id, r]));
  return {
    async toArray() {
      return Array.from(store.values());
    },
    async get(key: string) {
      return store.get(key);
    },
    async put(item: TRecord) {
      store.set(item.id, item);
      return item.id;
    },
  };
}

function createMemoryDatabase(seed: {
  banks?: BankRecord[];
  envelopes?: EnvelopeRecord[];
  third_parties?: ThirdPartyRecord[];
  transactions?: TransactionRecord[];
  distribution_templates?: DistributionTemplateRecord[];
}): SyncDatabaseLike {
  return {
    banks: createMemoryTable<BankRecord>(seed.banks),
    envelopes: createMemoryTable<EnvelopeRecord>(seed.envelopes),
    third_parties: createMemoryTable<ThirdPartyRecord>(seed.third_parties),
    transactions: createMemoryTable<TransactionRecord>(seed.transactions),
    reconciliations: createMemoryTable([]),
    distribution_templates: createMemoryTable<DistributionTemplateRecord>(
      seed.distribution_templates,
    ),
    async runInTransaction(fn) {
      return fn();
    },
  };
}

describe("recent-deletions", () => {
  it("merges all 5 entity types, excludes active records, sorts newest-first, and caps at 10", () => {
    const envelopes: EnvelopeRecord[] = [
      {
        id: "env-active",
        name: "Ativa",
        color: "lavender",
        icon: "Wallet",
        is_emergency_fund: false,
        updated_at: 100,
        deleted_at: null,
      },
      {
        id: "env-del-1",
        name: "Viagem",
        color: "sky",
        icon: "Airplane",
        is_emergency_fund: false,
        updated_at: 5000,
        deleted_at: 5000,
      },
      {
        id: "env-del-2",
        name: "Reserva",
        color: "mint",
        icon: "ShieldCheck",
        is_emergency_fund: true,
        updated_at: 9000,
        deleted_at: 9000,
      },
    ];

    const transactions: TransactionRecord[] = Array.from({ length: 8 }, (_, idx) => ({
      id: `tx-${idx + 1}`,
      type: idx % 2 === 0 ? ("EXPENSE" as const) : ("INCOME" as const),
      amount_cents: (idx + 1) * 1000,
      description: `Lancamento ${idx + 1}`,
      date: "2026-12-09",
      payment_method: "PIX_DEBIT" as const,
      status: "PAID" as const,
      from_envelope_id: null,
      to_envelope_id: null,
      third_party_id: null,
      bank_id: null,
      updated_at: 1000 + idx * 1000,
      deleted_at: 1000 + idx * 1000,
    }));

    const banks: BankRecord[] = [
      {
        id: "bank-del",
        name: "Nubank",
        balance_cents: 250000,
        updated_at: 9500,
        deleted_at: 9500,
      },
    ];

    const thirdParties: ThirdPartyRecord[] = [
      {
        id: "tp-del",
        name: "Mãe",
        updated_at: 8500,
        deleted_at: 8500,
      },
    ];

    const distributionTemplates: DistributionTemplateRecord[] = [
      {
        id: "tpl-del",
        name: "Salário",
        mode: "PERCENTAGE",
        items: [],
        updated_at: 8800,
        deleted_at: 8800,
      },
    ];

    const result = buildRecentDeletions({
      envelopes,
      transactions,
      banks,
      thirdParties,
      distributionTemplates,
    });

    expect(result).toHaveLength(MAX_RECENT_DELETIONS);
    expect(result.map((r) => r.id)).not.toContain("env-active");

    // Verify descending order by deletedAt across all 5 entity types
    expect(result[0]).toMatchObject({
      id: "bank-del",
      entityType: "bank",
      title: "Nubank",
      amountCents: 250000,
      deletedAt: 9500,
    });
    expect(result[1]).toMatchObject({
      id: "env-del-2",
      entityType: "envelope",
      title: "Reserva",
      subtitle: "Reserva de Emergência",
      deletedAt: 9000,
    });
    expect(result[2]).toMatchObject({
      id: "tpl-del",
      entityType: "distribution_template",
      title: "Salário",
      subtitle: "Percentual (%)",
      deletedAt: 8800,
    });
    expect(result[3]).toMatchObject({
      id: "tp-del",
      entityType: "third_party",
      title: "Mãe",
      deletedAt: 8500,
    });

    // Oldest transactions (1000, 2000, 3000) should be truncated past the 10-item cap
    const ids = result.map((r) => r.id);
    expect(ids).not.toContain("tx-1");
    expect(ids).not.toContain("tx-2");
    expect(ids).not.toContain("tx-3");

    expect(getEntityTypeLabel("envelope")).toBe("Caixinha");
    expect(getEntityTypeLabel("transaction")).toBe("Movimentação");
    expect(getEntityTypeLabel("bank")).toBe("Banco");
    expect(getEntityTypeLabel("third_party")).toBe("Pessoa");
    expect(getEntityTypeLabel("distribution_template")).toBe("Template");
  });

  it("increments updated_at monotonically even when delete and undo share the same millisecond", () => {
    expect(nextMonotonicTimestamp(10_000, 10_000)).toBe(10_001);
    expect(nextMonotonicTimestamp(10_000, 9_500)).toBe(10_001);
    expect(nextMonotonicTimestamp(10_000, 10_500)).toBe(10_500);
    expect(nextMonotonicTimestamp(null, 5_000)).toBe(5_000);
  });

  it("demotes is_emergency_fund on restore when another active envelope is already emergency fund", () => {
    const deletedEmergency: EnvelopeRecord = {
      id: "env-old-emergency",
      name: "Reserva Antiga",
      color: "mint",
      icon: "ShieldCheck",
      is_emergency_fund: true,
      updated_at: 5000,
      deleted_at: 5000,
    };
    const activeEmergency: EnvelopeRecord = {
      id: "env-new-emergency",
      name: "Reserva Atual",
      color: "lavender",
      icon: "ShieldCheck",
      is_emergency_fund: true,
      updated_at: 6000,
      deleted_at: null,
    };

    const demotedUpdate = resolveEnvelopeRestoreUpdate(
      deletedEmergency,
      [deletedEmergency, activeEmergency],
      6500,
    );
    expect(demotedUpdate).toEqual({
      deleted_at: null,
      updated_at: 6500,
      is_emergency_fund: false,
    });

    // When the other emergency envelope is itself deleted, keep is_emergency_fund untouched
    const inactiveOther: EnvelopeRecord = {
      ...activeEmergency,
      deleted_at: 6200,
    };
    const preservedUpdate = resolveEnvelopeRestoreUpdate(
      deletedEmergency,
      [deletedEmergency, inactiveOther],
      6500,
    );
    expect(preservedUpdate).toEqual({
      deleted_at: null,
      updated_at: 6500,
    });
  });

  it("emits deleted_at: null with bumped updated_at through collectLocalChanges after restore", async () => {
    const deletedAt = 10_000;
    const deletedEnv: EnvelopeRecord = {
      id: "01950000-0000-7000-8000-000000000001",
      name: "Lazer",
      color: "peach",
      icon: "Sparkle",
      is_emergency_fund: false,
      updated_at: deletedAt,
      deleted_at: deletedAt,
    };

    const restorePatch = resolveEnvelopeRestoreUpdate(
      deletedEnv,
      [deletedEnv],
      deletedAt, // Same millisecond as delete!
    );
    const restoredEnv: EnvelopeRecord = {
      ...deletedEnv,
      ...restorePatch,
    };

    const db = createMemoryDatabase({ envelopes: [restoredEnv] });
    const collected = await collectLocalChanges(db, deletedAt);

    expect(collected.totalCount).toBe(1);
    expect(collected.changes.envelopes).toEqual([
      {
        id: deletedEnv.id,
        name: "Lazer",
        color: "peach",
        icon: "Sparkle",
        is_emergency_fund: false,
        updated_at: deletedAt + 1,
        deleted_at: null,
      },
    ]);

    const validation = syncPayloadSchema.safeParse({
      last_synced_at: deletedAt,
      changes: collected.changes,
    });
    expect(validation.success).toBe(true);
  });
});
