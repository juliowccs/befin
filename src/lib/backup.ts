import { z } from "zod";
import { BefinDatabase, notifyLocalMutation } from "./db";
import type {
  BankRecord,
  DistributionTemplateRecord,
  EnvelopeRecord,
  ReconciliationRecord,
  ThirdPartyRecord,
  TransactionRecord,
} from "./ledger";
import {
  bankSyncRecordSchema,
  distributionTemplateSyncRecordSchema,
  envelopeSyncRecordSchema,
  reconciliationSyncRecordSchema,
  thirdPartySyncRecordSchema,
  transactionSyncRecordSchema,
} from "./schemas/sync";

export const fullBackupSchema = z.object({
  version: z.literal(1),
  exported_at: z.string().min(1),
  data: z.object({
    banks: z.array(bankSyncRecordSchema),
    envelopes: z.array(envelopeSyncRecordSchema),
    third_parties: z.array(thirdPartySyncRecordSchema),
    transactions: z.array(transactionSyncRecordSchema),
    reconciliations: z.array(reconciliationSyncRecordSchema),
    distribution_templates: z
      .array(distributionTemplateSyncRecordSchema)
      .optional()
      .default([]),
  }),
});

export type FullBackupPayload = z.infer<typeof fullBackupSchema>;
export type BackupImportMode = "REPLACE" | "MERGE";

export interface BackupTableLike<TRecord> {
  toArray(): Promise<TRecord[]>;
  get(key: string): Promise<TRecord | undefined>;
  put(item: TRecord): Promise<unknown>;
  clear(): Promise<void>;
  bulkPut?(items: TRecord[]): Promise<unknown>;
}

export interface BackupDatabaseLike {
  banks: BackupTableLike<BankRecord>;
  envelopes: BackupTableLike<EnvelopeRecord>;
  third_parties: BackupTableLike<ThirdPartyRecord>;
  transactions: BackupTableLike<TransactionRecord>;
  reconciliations: BackupTableLike<ReconciliationRecord>;
  distribution_templates: BackupTableLike<DistributionTemplateRecord>;
  runInTransaction?: <T>(fn: () => Promise<T>) => Promise<T>;
}

async function runBackupRwTransaction<T>(
  database: BackupDatabaseLike,
  fn: () => Promise<T>,
): Promise<T> {
  if (database.runInTransaction) {
    return database.runInTransaction(fn);
  }
  if (database instanceof BefinDatabase) {
    return database.transaction(
      "rw",
      [
        database.banks,
        database.envelopes,
        database.third_parties,
        database.transactions,
        database.reconciliations,
        database.distribution_templates,
      ],
      fn,
    );
  }
  return fn();
}

export async function exportFullBackup(
  database: BackupDatabaseLike,
): Promise<FullBackupPayload> {
  const [
    banks,
    envelopes,
    third_parties,
    transactions,
    reconciliations,
    distribution_templates,
  ] = await Promise.all([
    database.banks.toArray(),
    database.envelopes.toArray(),
    database.third_parties.toArray(),
    database.transactions.toArray(),
    database.reconciliations.toArray(),
    database.distribution_templates.toArray(),
  ]);

  return {
    version: 1,
    exported_at: new Date().toISOString(),
    data: {
      banks: banks.map((b) => ({
        id: b.id,
        name: b.name.trim().slice(0, 80) || "Banco",
        balance_cents: Math.trunc(b.balance_cents),
        updated_at: Math.trunc(b.updated_at),
        deleted_at: b.deleted_at ?? null,
      })),
      envelopes: envelopes.map((e) => ({
        id: e.id,
        name: e.name.trim().slice(0, 80) || "Caixinha",
        color: e.color,
        icon: e.icon.trim().slice(0, 40) || "PiggyBank",
        is_emergency_fund: Boolean(e.is_emergency_fund),
        updated_at: Math.trunc(e.updated_at),
        deleted_at: e.deleted_at ?? null,
      })),
      third_parties: third_parties.map((tp) => ({
        id: tp.id,
        name: tp.name.trim().slice(0, 80) || "Terceiro",
        updated_at: Math.trunc(tp.updated_at),
        deleted_at: tp.deleted_at ?? null,
      })),
      transactions: transactions.map((tx) => ({
        id: tx.id,
        type: tx.type,
        amount_cents: Math.trunc(tx.amount_cents),
        description: tx.description.trim().slice(0, 200),
        date: tx.date,
        payment_method: tx.payment_method,
        status: tx.status,
        from_envelope_id: tx.from_envelope_id ?? null,
        to_envelope_id: tx.to_envelope_id ?? null,
        third_party_id: tx.third_party_id ?? null,
        bank_id: tx.bank_id ?? null,
        to_bank_id: tx.to_bank_id ?? null,
        installment_group_id: tx.installment_group_id ?? null,
        installment_number: tx.installment_number ?? null,
        installment_total: tx.installment_total ?? null,
        created_at: tx.created_at ?? null,
        edit_history: tx.edit_history ?? null,
        updated_at: Math.trunc(tx.updated_at),
        deleted_at: tx.deleted_at ?? null,
      })),
      reconciliations: reconciliations.map((rec) => ({
        id: rec.id,
        date: rec.date,
        expected_cents: Math.trunc(rec.expected_cents),
        actual_cents: Math.trunc(rec.actual_cents),
        yield_cents: Math.trunc(rec.yield_cents),
        discrepancy_cents: Math.trunc(rec.discrepancy_cents),
        notes: rec.notes ? rec.notes.slice(0, 500) : null,
        updated_at: Math.trunc(rec.updated_at),
        deleted_at: rec.deleted_at ?? null,
      })),
      distribution_templates: distribution_templates.map((tpl) => ({
        id: tpl.id,
        name: tpl.name.trim().slice(0, 80) || "Template",
        mode: tpl.mode,
        items: tpl.items,
        updated_at: Math.trunc(tpl.updated_at),
        deleted_at: tpl.deleted_at ?? null,
      })),
    },
  };
}

export function parseFullBackup(
  rawText: string,
): { success: true; backup: FullBackupPayload } | { success: false; error: string } {
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch {
    return {
      success: false,
      error: "Arquivo inválido. Selecione um JSON válido do Befin.",
    };
  }

  const result = fullBackupSchema.safeParse(parsedJson);
  if (!result.success) {
    return {
      success: false,
      error: "Estrutura do backup incompatível com o formato Befin v1.",
    };
  }

  return { success: true, backup: result.data };
}

async function applyTableBackup<TRecord extends { id: string; updated_at: number }>(
  table: BackupTableLike<TRecord>,
  rows: TRecord[],
  mode: BackupImportMode,
): Promise<number> {
  if (mode === "REPLACE") {
    await table.clear();
    if (rows.length === 0) return 0;
    if (table.bulkPut) {
      await table.bulkPut(rows);
    } else {
      for (const row of rows) {
        await table.put(row);
      }
    }
    return rows.length;
  }

  let applied = 0;
  for (const row of rows) {
    const existing = await table.get(row.id);
    if (!existing || row.updated_at > existing.updated_at) {
      await table.put(row);
      applied += 1;
    }
  }
  return applied;
}

export async function importFullBackup(
  database: BackupDatabaseLike,
  backup: FullBackupPayload,
  mode: BackupImportMode,
): Promise<{ importedCount: number }> {
  const normalizedBanks: BankRecord[] = backup.data.banks.map((b) => ({
    ...b,
    deleted_at: b.deleted_at ?? null,
  }));
  const normalizedEnvelopes: EnvelopeRecord[] = backup.data.envelopes.map((e) => ({
    ...e,
    deleted_at: e.deleted_at ?? null,
  }));
  const normalizedThirdParties: ThirdPartyRecord[] =
    backup.data.third_parties.map((tp) => ({
      ...tp,
      deleted_at: tp.deleted_at ?? null,
    }));
  const normalizedTransactions: TransactionRecord[] =
    backup.data.transactions.map((tx) => ({
      ...tx,
      from_envelope_id: tx.from_envelope_id ?? null,
      to_envelope_id: tx.to_envelope_id ?? null,
      third_party_id: tx.third_party_id ?? null,
      bank_id: tx.bank_id ?? null,
      to_bank_id: tx.to_bank_id ?? null,
      installment_group_id: tx.installment_group_id ?? null,
      installment_number: tx.installment_number ?? null,
      installment_total: tx.installment_total ?? null,
      created_at: tx.created_at ?? null,
      edit_history: tx.edit_history ?? null,
      deleted_at: tx.deleted_at ?? null,
    }));
  const normalizedReconciliations: ReconciliationRecord[] =
    backup.data.reconciliations.map((rec) => ({
      ...rec,
      notes: rec.notes ?? "",
      deleted_at: rec.deleted_at ?? null,
    }));
  const normalizedTemplates: DistributionTemplateRecord[] = (
    backup.data.distribution_templates ?? []
  ).map((tpl) => ({
    ...tpl,
    deleted_at: tpl.deleted_at ?? null,
  }));

  const importedCount = await runBackupRwTransaction(database, async () => {
    const counts = await Promise.all([
      applyTableBackup(database.banks, normalizedBanks, mode),
      applyTableBackup(database.envelopes, normalizedEnvelopes, mode),
      applyTableBackup(database.third_parties, normalizedThirdParties, mode),
      applyTableBackup(database.transactions, normalizedTransactions, mode),
      applyTableBackup(
        database.reconciliations,
        normalizedReconciliations,
        mode,
      ),
      applyTableBackup(
        database.distribution_templates,
        normalizedTemplates,
        mode,
      ),
    ]);
    return counts.reduce((sum, n) => sum + n, 0);
  });

  notifyLocalMutation();
  return { importedCount };
}
