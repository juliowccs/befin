import { describe, expect, it } from "vitest";
import {
  type BackupDatabaseLike,
  type BackupTableLike,
  exportFullBackup,
  importFullBackup,
  parseFullBackup,
} from "../backup";
import type {
  BankRecord,
  DistributionTemplateRecord,
  EnvelopeRecord,
  ReconciliationRecord,
  ThirdPartyRecord,
  TransactionRecord,
} from "../ledger";

function createMemoryBackupTable<TRecord extends { id: string }>(
  initial: TRecord[] = [],
): BackupTableLike<TRecord> {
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
    async clear() {
      store.clear();
    },
    async bulkPut(items: TRecord[]) {
      for (const item of items) {
        store.set(item.id, item);
      }
    },
  };
}

function createMemoryBackupDb(seed?: {
  banks?: BankRecord[];
  envelopes?: EnvelopeRecord[];
  third_parties?: ThirdPartyRecord[];
  transactions?: TransactionRecord[];
  reconciliations?: ReconciliationRecord[];
  distribution_templates?: DistributionTemplateRecord[];
}): BackupDatabaseLike {
  return {
    banks: createMemoryBackupTable(seed?.banks),
    envelopes: createMemoryBackupTable(seed?.envelopes),
    third_parties: createMemoryBackupTable(seed?.third_parties),
    transactions: createMemoryBackupTable(seed?.transactions),
    reconciliations: createMemoryBackupTable(seed?.reconciliations),
    distribution_templates: createMemoryBackupTable(
      seed?.distribution_templates,
    ),
    async runInTransaction(fn) {
      return fn();
    },
  };
}

describe("backup export & import", () => {
  it("exports, validates, and restores a full backup in REPLACE mode", async () => {
    const sourceDb = createMemoryBackupDb({
      banks: [
        {
          id: "bank-1",
          name: "Nubank",
          balance_cents: 150000,
          updated_at: 1000,
          deleted_at: null,
        },
      ],
      envelopes: [
        {
          id: "env-1",
          name: "Reserva",
          color: "mint",
          icon: "ShieldCheck",
          is_emergency_fund: true,
          updated_at: 1000,
          deleted_at: null,
        },
      ],
      distribution_templates: [
        {
          id: "tpl-1",
          name: "Padrão",
          mode: "PERCENTAGE",
          items: [{ envelope_id: "env-1", value: 100 }],
          updated_at: 1000,
          deleted_at: null,
        },
      ],
    });

    const exported = await exportFullBackup(sourceDb);
    const parsed = parseFullBackup(JSON.stringify(exported));
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;

    const targetDb = createMemoryBackupDb({
      banks: [
        {
          id: "bank-old",
          name: "Antigo",
          balance_cents: 100,
          updated_at: 9999,
          deleted_at: null,
        },
      ],
    });

    const res = await importFullBackup(targetDb, parsed.backup, "REPLACE");
    expect(res.importedCount).toBe(3);
    expect(await targetDb.banks.get("bank-old")).toBeUndefined();
    expect((await targetDb.banks.get("bank-1"))?.name).toBe("Nubank");
    expect((await targetDb.distribution_templates.get("tpl-1"))?.name).toBe(
      "Padrão",
    );
  });

  it("merges backup records using Last-Write-Wins by updated_at", async () => {
    const backupText = JSON.stringify({
      version: 1,
      exported_at: "2026-12-04T12:00:00.000Z",
      data: {
        banks: [
          {
            id: "bank-1",
            name: "Nubank Novo",
            balance_cents: 200000,
            updated_at: 5000,
            deleted_at: null,
          },
          {
            id: "bank-2",
            name: "Inter Velho",
            balance_cents: 1000,
            updated_at: 1000,
            deleted_at: null,
          },
        ],
        envelopes: [],
        third_parties: [],
        transactions: [],
        reconciliations: [],
        distribution_templates: [],
      },
    });

    const parsed = parseFullBackup(backupText);
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;

    const targetDb = createMemoryBackupDb({
      banks: [
        {
          id: "bank-1",
          name: "Nubank Velho",
          balance_cents: 50000,
          updated_at: 2000,
          deleted_at: null,
        },
        {
          id: "bank-2",
          name: "Inter Atualizado Local",
          balance_cents: 90000,
          updated_at: 4000,
          deleted_at: null,
        },
      ],
    });

    const res = await importFullBackup(targetDb, parsed.backup, "MERGE");
    expect(res.importedCount).toBe(1);
    expect((await targetDb.banks.get("bank-1"))?.name).toBe("Nubank Novo");
    expect((await targetDb.banks.get("bank-2"))?.name).toBe(
      "Inter Atualizado Local",
    );
  });

  it("rejects malformed JSON or incompatible schema cleanly", () => {
    expect(parseFullBackup("{not-json").success).toBe(false);
    expect(parseFullBackup(JSON.stringify({ version: 2 })).success).toBe(false);
  });
});
