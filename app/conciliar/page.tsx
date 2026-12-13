"use client";

import { BankIcon } from "@/lib/bank-icons";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight,
  Bank,
  FloppyDisk,
  Plus,
  Scales,
  WarningCircle,
} from "@phosphor-icons/react";
import { BefinMascot } from "@/components/brand/befin-mascot";
import { useAppShell } from "@/components/layout/app-shell";
import { TransactionDetailDrawer } from "@/components/transactions/transaction-detail-drawer";
import { TransactionRow } from "@/components/transactions/transaction-row";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useBefinData } from "@/hooks/use-befin-data";
import { usePrivacyMode } from "@/hooks/use-privacy-mode";
import {
  deleteTransaction,
  restoreTransaction,
  saveReconciliationInDb,
  settleTransactionsInDb,
  updateBank,
} from "@/lib/db";
import { showUndoDeleteToast } from "@/lib/undo-toast";
import {
  calculateBankReconciliationSnapshot,
  calculatePerBankReconciliations,
  calculateReconciliation,
} from "@/lib/ledger";
import {
  formatCentsDecimal,
  maskCurrencyInput,
  parseCentsInput,
} from "@/lib/money";
import { computeYieldHistory } from "@/lib/yield-history";
import { YieldHistoryCard } from "@/components/yield-history-card";
import { editorialSpring, fastTransition } from "@/lib/motion";
import {
  type ReconciliationFormValues,
  reconciliationFormSchema,
} from "@/lib/schemas/forms";

const YIELD_INPUTS_STORAGE_KEY = "befin_conciliar_yield_inputs_v1";

function loadSavedYieldInputs(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(YIELD_INPUTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const result: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === "string") result[k] = v;
    }
    return result;
  } catch {
    return {};
  }
}

export default function ConciliarPage() {
  const { openNewTransaction, openSettings } = useAppShell();
  const { isPrivate, formatPrivateCents } = usePrivacyMode();
  const {
    isLoading,
    banks,
    envelopes,
    thirdParties,
    transactions,
    reconciliations,
    snapshot,
  } = useBefinData();

  const [feedbackBanner, setFeedbackBanner] = React.useState<string | null>(
    null
  );
  const [detailTxId, setDetailTxId] = React.useState<string | null>(null);
  const [auditBankFilter, setAuditBankFilter] = React.useState<string>("ALL");

  const yieldHistory = React.useMemo(
    () => computeYieldHistory(reconciliations, transactions, envelopes),
    [reconciliations, transactions, envelopes],
  );

  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ReconciliationFormValues>({
    resolver: zodResolver(reconciliationFormSchema),
    defaultValues: {
      bankBalances: {},
      yieldInputs: loadSavedYieldInputs(),
      notes: "",
    },
  });

  const watchedBalanceInputs = useWatch({ control, name: "bankBalances" });
  const watchedYieldInputs = useWatch({ control, name: "yieldInputs" });

  React.useEffect(() => {
    if (typeof window === "undefined" || !watchedYieldInputs) return;
    try {
      window.localStorage.setItem(
        YIELD_INPUTS_STORAGE_KEY,
        JSON.stringify(watchedYieldInputs)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [watchedYieldInputs]);

  const envelopesById = React.useMemo(
    () => Object.fromEntries(envelopes.map((env) => [env.id, env])),
    [envelopes]
  );

  const thirdPartiesById = React.useMemo(
    () => Object.fromEntries(thirdParties.map((tp) => [tp.id, tp])),
    [thirdParties]
  );

  const banksById = React.useMemo(
    () => Object.fromEntries(banks.map((b) => [b.id, b])),
    [banks]
  );

  const detailTransactions = React.useMemo(() => {
    if (!detailTxId) return [];
    const found = transactions.find((tx) => tx.id === detailTxId);
    return found ? [found] : [];
  }, [detailTxId, transactions]);

  const effectiveBankValues = React.useMemo(() => {
    const balanceInputs = watchedBalanceInputs ?? {};
    const yieldInputs = watchedYieldInputs ?? {};
    return banks.map((bank) => {
      const balanceRaw =
        balanceInputs[bank.id] ?? formatCentsDecimal(bank.balance_cents);
      const yieldRaw = yieldInputs[bank.id] ?? "";
      return {
        bank,
        balanceRaw,
        yieldRaw,
        balanceCents: parseCentsInput(balanceRaw),
        yieldCents: Math.max(0, parseCentsInput(yieldRaw)),
      };
    });
  }, [banks, watchedBalanceInputs, watchedYieldInputs]);

  const actualCents = React.useMemo(
    () =>
      effectiveBankValues.reduce((sum, item) => sum + item.balanceCents, 0),
    [effectiveBankValues]
  );

  const totalYieldCents = React.useMemo(
    () => effectiveBankValues.reduce((sum, item) => sum + item.yieldCents, 0),
    [effectiveBankValues]
  );

  const reconciliation = React.useMemo(
    () =>
      calculateReconciliation({
        expectedCents: snapshot.expectedBankBalanceCents,
        actualCents,
        yieldCents: totalYieldCents,
        envelopes,
      }),
    [snapshot.expectedBankBalanceCents, actualCents, totalYieldCents, envelopes]
  );

  const bankSnapshot = React.useMemo(
    () => calculateBankReconciliationSnapshot(transactions, banks),
    [transactions, banks]
  );

  const perBankReconciliations = React.useMemo(
    () =>
      calculatePerBankReconciliations({
        banks: effectiveBankValues.map((item) => ({
          id: item.bank.id,
          name: item.bank.name,
          actualCents: item.balanceCents,
          yieldCents: item.yieldCents,
        })),
        expectedByBank: bankSnapshot.expectedByBank,
        envelopes,
      }),
    [effectiveBankValues, bankSnapshot.expectedByBank, envelopes]
  );

  const perBankById = React.useMemo(
    () => Object.fromEntries(perBankReconciliations.map((item) => [item.bankId, item])),
    [perBankReconciliations]
  );

  const divergentBanks = React.useMemo(
    () =>
      perBankReconciliations.filter((item) => item.result.discrepancyCents !== 0),
    [perBankReconciliations]
  );

  const auditTransactions = React.useMemo(() => {
    const filtered =
      auditBankFilter === "ALL"
        ? transactions
        : transactions.filter(
            (tx) =>
              tx.bank_id === auditBankFilter || tx.to_bank_id === auditBankFilter
          );
    return filtered.slice(0, 10);
  }, [transactions, auditBankFilter]);

  const persistBankBalances = async () => {
    for (const item of effectiveBankValues) {
      if (item.balanceCents !== item.bank.balance_cents) {
        await updateBank(item.bank.id, { balance_cents: item.balanceCents });
      }
    }
  };

  const handleSaveReconciliation = handleSubmit(async (values) => {
    setFeedbackBanner(null);
    await persistBankBalances();
    await saveReconciliationInDb({
      expected_cents: reconciliation.expectedCents,
      actual_cents: reconciliation.actualCents,
      yield_cents: reconciliation.yieldCents,
      discrepancy_cents: reconciliation.discrepancyCents,
      notes:
        values.notes ||
        (reconciliation.status === "MATCHED"
          ? "Conciliação batida exata"
          : reconciliation.status === "SURPLUS"
            ? "Sobra registrada na conciliação"
            : "Falta identificada para auditoria manual"),
    });
    setValue("notes", "");
    setFeedbackBanner("Registro de conciliação salvo no histórico.");
    toast.success("Registro de conciliação salvo no histórico.");
  });

  if (isLoading) {
    return (
      <div className="flex flex-col gap-5">
        <div className="h-44 animate-pulse rounded-3xl bg-surface" />
        <div className="h-56 animate-pulse rounded-3xl bg-surface" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-primary">
            Calculadora de Conciliação
          </h1>
          <p className="text-sm text-text-secondary">
            Confira se o dinheiro físico nos bancos bate com suas caixinhas e
            faturas.
          </p>
        </div>

        <Button
          size="sm"
          variant="outline"
          onClick={() => openSettings("banks")}
        >
          <Plus size={15} weight="bold" />
          Gerenciar bancos
        </Button>
      </div>

      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-12 lg:items-start lg:gap-7">
        <div className="contents lg:col-span-7 lg:flex lg:flex-col lg:gap-6">
      {/* Bank Physical Balance + Yield Inputs */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle as="h2">Saldos Físicos nos Bancos</CardTitle>
              <CardDescription>
                Informe o saldo principal e o rendimento acumulado em cada
                banco.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="lavender" className="tabular-nums text-sm px-3 py-1">
                Real: {formatPrivateCents(actualCents)}
              </Badge>
              {totalYieldCents > 0 && (
                <Badge variant="sage" className="tabular-nums text-sm px-3 py-1">
                  Ajustado: {formatPrivateCents(reconciliation.adjustedActualCents)}
                </Badge>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {effectiveBankValues.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border-subtle p-6 text-center">
              <BefinMascot pose="sleeping" mood="resting" size="md" />
              <p className="text-sm text-text-secondary">
                Cadastre seus bancos (ex: Nubank, Mercado Pago, Inter) para
                somar os saldos físicos.
              </p>
              <Button size="sm" onClick={() => openSettings("banks")}>
                <Bank size={15} weight="duotone" />
                Cadastrar primeiro banco
              </Button>
            </div>
          ) : (
            effectiveBankValues.map(({ bank, balanceRaw, yieldRaw }) => {
              const perBank = perBankById[bank.id];
              const perBankStatus = perBank?.result.status;
              const perBankDiff = perBank?.result.discrepancyCents ?? 0;
              return (
              <div
                key={bank.id}
                className="flex flex-col gap-3 rounded-2xl border border-border-subtle bg-canvas p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <BankIcon name={bank.name} />
                    <div className="min-w-0">
                      <h3 className="font-display text-base font-bold text-primary truncate">
                        {bank.name}
                      </h3>
                      {bankSnapshot.isPerBankTrackingReady && perBank && (
                        <p className="text-xs text-text-secondary tabular-nums">
                          Esperado:{" "}
                          <span className="font-semibold text-primary">
                            {formatPrivateCents(perBank.result.expectedCents)}
                          </span>
                        </p>
                      )}
                    </div>
                  </div>

                  {bankSnapshot.isPerBankTrackingReady && perBank && (
                    <Badge
                      variant={perBankStatus === "DEFICIT" ? "coral" : "sage"}
                      className="tabular-nums"
                    >
                      {perBankStatus === "MATCHED"
                        ? "Bateu exato"
                        : perBankStatus === "SURPLUS"
                          ? `Sobrou ${isPrivate ? "" : "+"}${formatPrivateCents(perBankDiff)}`
                          : `Faltou ${formatPrivateCents(perBankDiff)}`}
                    </Badge>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor={`bank-bal-${bank.id}`}>
                      Saldo Principal (R$)
                    </Label>
                    <Input
                      id={`bank-bal-${bank.id}`}
                      inputMode="decimal"
                      value={balanceRaw}
                      onChange={(e) =>
                        setValue(
                          `bankBalances.${bank.id}`,
                          maskCurrencyInput(e.target.value),
                          {
                            shouldValidate: true,
                          }
                        )
                      }
                      aria-invalid={Boolean(errors.bankBalances?.[bank.id])}
                      className="tabular-nums font-semibold"
                    />
                    {errors.bankBalances?.[bank.id] && (
                      <p className="text-xs font-medium text-coral-text">
                        {errors.bankBalances[bank.id]?.message}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor={`bank-yield-${bank.id}`}>
                      Rendimento Acumulado (R$)
                    </Label>
                    <Input
                      id={`bank-yield-${bank.id}`}
                      inputMode="decimal"
                      placeholder="0,00"
                      value={yieldRaw}
                      onChange={(e) =>
                        setValue(
                          `yieldInputs.${bank.id}`,
                          maskCurrencyInput(e.target.value),
                          {
                            shouldValidate: true,
                          }
                        )
                      }
                      aria-invalid={Boolean(errors.yieldInputs?.[bank.id])}
                      className="tabular-nums font-semibold"
                    />
                    {errors.yieldInputs?.[bank.id] && (
                      <p className="text-xs font-medium text-coral-text">
                        {errors.yieldInputs[bank.id]?.message}
                      </p>
                    )}
                  </div>
                </div>
              </div>
              );
            })
          )}

          {banks.length > 0 && !bankSnapshot.isPerBankTrackingReady && (
            <div className="flex flex-col gap-2 rounded-2xl border border-amber-text/20 bg-amber-bg/45 p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5 text-xs text-primary">
                <WarningCircle
                  size={18}
                  weight="duotone"
                  className="mt-0.5 shrink-0 text-amber-text"
                />
                <span>
                  Rastreio por banco indisponível: há{" "}
                  <strong className="tabular-nums">
                    {bankSnapshot.unattributedTransactionIds.length}
                  </strong>{" "}
                  lançamento(s) sem banco definido.
                </span>
              </div>
              <Link
                href="/extrato?bank=NONE"
                className="inline-flex shrink-0 items-center gap-1 self-start rounded-xl bg-surface px-3 py-1.5 text-xs font-semibold text-primary border border-border-subtle hover:border-accent transition-colors cursor-pointer sm:self-auto"
              >
                Ajeitar lançamentos sem banco
                <ArrowRight size={13} weight="bold" />
              </Link>
            </div>
          )}
        </CardContent>
      </Card>

        </div>

        <div className="contents lg:col-span-5 lg:sticky lg:top-8 lg:flex lg:flex-col lg:gap-6">
      {/* Truth Equation Breakdown */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <Scales size={20} weight="duotone" className="text-primary" />
            <CardTitle as="h2">Equação da Verdade</CardTitle>
          </div>
          <CardDescription>
            Comparação entre o saldo esperado pelo Befin e o saldo real nos
            bancos.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2.5 text-sm">
          <div className="flex items-center justify-between py-1">
            <span className="text-text-secondary">(+) Soma das Caixinhas</span>
            <span className="font-semibold text-primary tabular-nums">
              {formatPrivateCents(snapshot.totalEnvelopesCents)}
            </span>
          </div>
          <div className="flex items-center justify-between py-1">
            <span className="text-text-secondary">(+) Saldo Livre</span>
            <span className="font-semibold text-primary tabular-nums">
              {formatPrivateCents(snapshot.freeBalanceCents)}
            </span>
          </div>
          <div className="flex items-center justify-between py-1">
            <span className="text-text-secondary">
              (+) Crédito A Pagar (Seu)
            </span>
            <span className="font-semibold text-amber-text tabular-nums">
              {formatPrivateCents(snapshot.creditPayableCents)}
            </span>
          </div>
          <div className="flex items-center justify-between py-1">
            <span className="text-text-secondary">
              (+) Terceiros Recebidos (Aguardando Fatura)
            </span>
            <span className="font-semibold text-mauve-text tabular-nums">
              {formatPrivateCents(snapshot.thirdPartyReceivedCents)}
            </span>
          </div>
          {snapshot.thirdPartyPixReceivableCents > 0 && (
            <div className="flex items-center justify-between py-1">
              <span className="text-text-secondary">
                (-) Adiantado no Pix/Débito (Terceiros)
              </span>
              <span className="font-semibold text-mauve-text tabular-nums">
                {isPrivate ? "" : "-"}
                {formatPrivateCents(snapshot.thirdPartyPixReceivableCents)}
              </span>
            </div>
          )}

          <div className="my-1 border-t border-border-subtle pt-3 flex items-center justify-between">
            <span className="font-display text-base font-bold text-primary">
              (=) Saldo Esperado nos Bancos
            </span>
            <span className="font-display text-xl font-bold text-primary tabular-nums">
              {formatPrivateCents(reconciliation.expectedCents)}
            </span>
          </div>

          <div className="mt-1 border-t border-border-subtle pt-3 flex flex-col gap-1.5">
            <div className="flex items-center justify-between py-0.5">
              <span className="text-text-secondary">Saldo Real nos Bancos</span>
              <span className="font-semibold text-primary tabular-nums">
                {formatPrivateCents(reconciliation.actualCents)}
              </span>
            </div>
            <div className="flex items-center justify-between py-0.5">
              <span className="text-text-secondary">
                (-) Rendimentos Acumulados
              </span>
              <span className="font-semibold text-sage-text tabular-nums">
                {isPrivate ? "" : "-"}
                {formatPrivateCents(reconciliation.yieldCents)}
              </span>
            </div>
            <div className="flex items-center justify-between pt-1">
              <span className="font-semibold text-primary">
                (=) Saldo Real Ajustado
              </span>
              <span className="font-display text-lg font-bold text-primary tabular-nums">
                {formatPrivateCents(reconciliation.adjustedActualCents)}
              </span>
            </div>
          </div>

          {snapshot.thirdPartyReceivableCents -
            snapshot.thirdPartyPixReceivableCents >
            0 && (
            <p className="mt-1 rounded-2xl bg-canvas px-3 py-2 text-xs text-text-secondary">
              A Receber de Terceiros no Crédito (
              <strong className="tabular-nums text-primary">
                {formatPrivateCents(
                  snapshot.thirdPartyReceivableCents -
                    snapshot.thirdPartyPixReceivableCents
                )}
              </strong>
              ) não altera o saldo bancário até você receber.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Dynamic Result Card */}
      <AnimatePresence mode="wait">
        {reconciliation.status === "MATCHED" && (
          <motion.div
            key="MATCHED"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={editorialSpring}
          >
            <Card className="border-sage-text/20 bg-sage-bg/70">
          <CardContent className="flex flex-col gap-4 p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <BefinMascot pose="envelope" mood="celebrating" size="md" className="shrink-0 -my-2" />
              <div>
                <h2 className="font-display text-xl font-bold text-sage-text">
                  Contas batendo centavo por centavo!
                </h2>
                <p className="mt-1 text-sm text-sage-text/90">
                  O saldo real ajustado ({formatPrivateCents(reconciliation.adjustedActualCents)})
                  corresponde exatamente ao esperado ({formatPrivateCents(reconciliation.expectedCents)}).
                  {totalYieldCents > 0 && (
                    <>
                      {" "}
                      (Saldo real {formatPrivateCents(reconciliation.actualCents)} − rendimentos{" "}
                      {formatPrivateCents(totalYieldCents)}).
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="flex-1 flex flex-col gap-1">
                <Input
                  placeholder="Observação opcional..."
                  aria-invalid={Boolean(errors.notes)}
                  className="bg-surface"
                  {...register("notes")}
                />
                {errors.notes && (
                  <p className="text-xs font-medium text-coral-text">
                    {errors.notes.message}
                  </p>
                )}
              </div>
              <Button
                variant="sage"
                disabled={isSubmitting}
                onClick={handleSaveReconciliation}
                className="shrink-0"
              >
                <FloppyDisk size={16} weight="bold" />
                Registrar conciliação
              </Button>
            </div>
          </CardContent>
        </Card>
          </motion.div>
        )}

        {reconciliation.status === "SURPLUS" && (
          <motion.div
            key="SURPLUS"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={editorialSpring}
          >
            <Card className="border-sage-text/20 bg-sage-bg/70">
          <CardContent className="flex flex-col gap-4 p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <BefinMascot pose="sprout" mood="celebrating" size="md" className="shrink-0 -my-2" />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-xl font-bold text-sage-text">
                      Sobrou {formatPrivateCents(reconciliation.discrepancyCents)}
                    </h2>
                  </div>
                  <p className="mt-1 text-sm text-sage-text/90">
                    Você tem {formatPrivateCents(reconciliation.adjustedActualCents)} de saldo
                    ajustado contra {formatPrivateCents(reconciliation.expectedCents)}{" "}
                    esperados.
                    {totalYieldCents > 0 && (
                      <>
                        {" "}
                        Rendimentos abatidos:{" "}
                        <strong className="tabular-nums">
                          {formatPrivateCents(totalYieldCents)}
                        </strong>
                        .
                      </>
                    )}
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-surface/90 p-3.5 text-xs text-primary border border-sage-text/15">
              Confira se entrou alguma receita não lançada ou um reembolso de terceiro que ainda está como pendente.
            </div>

            {bankSnapshot.isPerBankTrackingReady && divergentBanks.length > 0 && (
              <div className="rounded-2xl bg-surface/90 p-3.5 text-xs text-primary border border-sage-text/20">
                <span className="font-semibold">Divergência por banco: </span>
                <span className="tabular-nums">
                  {divergentBanks
                    .map(
                      (item) =>
                        `${item.bankName} (${
                          item.result.discrepancyCents > 0 && !isPrivate ? "+" : ""
                        }${formatPrivateCents(item.result.discrepancyCents)})`
                    )
                    .join(" • ")}
                </span>
              </div>
            )}

            <div className="flex flex-col gap-2.5">
              <div className="flex-1 flex flex-col gap-1">
                <Input
                  placeholder="Observação opcional..."
                  aria-invalid={Boolean(errors.notes)}
                  className="bg-surface"
                  {...register("notes")}
                />
                {errors.notes && (
                  <p className="text-xs font-medium text-coral-text">
                    {errors.notes.message}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="sage"
                  onClick={() => openNewTransaction({ type: "INCOME" })}
                >
                  <Plus size={16} weight="bold" />
                  Lançar receita esquecida
                </Button>
                <Button
                  variant="outline"
                  disabled={isSubmitting}
                  onClick={handleSaveReconciliation}
                  className="shrink-0"
                >
                  <FloppyDisk size={16} weight="bold" />
                  Registrar conciliação
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
          </motion.div>
        )}

        {reconciliation.status === "DEFICIT" && (
          <motion.div
            key="DEFICIT"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={editorialSpring}
            className="flex flex-col gap-4"
          >
          <Card className="border-coral-text/20 bg-coral-bg/75">
            <CardContent className="flex flex-col gap-4 p-5 sm:p-6">
              <div className="flex items-start gap-3">
                <BefinMascot pose="detective" mood="curious" size="md" className="shrink-0 -my-2" />
                <div>
                  <h2 className="font-display text-xl font-bold text-coral-text">
                    Faltou{" "}
                    {formatPrivateCents(Math.abs(reconciliation.discrepancyCents))} nos
                    bancos
                  </h2>
                  <p className="mt-1 text-sm text-coral-text/90 leading-relaxed">
                    Saldo real ajustado ({formatPrivateCents(reconciliation.adjustedActualCents)}) está
                    abaixo do esperado ({formatPrivateCents(reconciliation.expectedCents)}
                    ). <strong>Nenhum ajuste automático é criado</strong> —
                    revise os lançamentos abaixo para encontrar o gasto não
                    registrado.
                  </p>
                  {bankSnapshot.isPerBankTrackingReady && divergentBanks.length > 0 && (
                    <p className="mt-2 rounded-xl bg-surface/80 px-3 py-2 text-xs font-semibold text-primary tabular-nums">
                      Divergência em:{" "}
                      {divergentBanks
                        .map(
                          (item) =>
                            `${item.bankName} (${
                              item.result.discrepancyCents > 0 && !isPrivate ? "+" : ""
                            }${formatPrivateCents(item.result.discrepancyCents)})`
                        )
                        .join(" • ")}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  variant="coral"
                  onClick={() => openNewTransaction({ type: "EXPENSE" })}
                >
                  <Plus size={16} weight="bold" />
                  Lançar gasto esquecido
                </Button>
                <Button
                  variant="outline"
                  disabled={isSubmitting}
                  onClick={handleSaveReconciliation}
                >
                  <FloppyDisk size={16} weight="bold" />
                  Registrar discrepância no histórico
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Manual Audit List */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle as="h2" className="text-lg">
                Auditoria manual — Últimos lançamentos
              </CardTitle>
              <CardDescription>
                Verifique se algum Pix, débito ou valor no cartão ficou
                divergente.
              </CardDescription>
              {bankSnapshot.isPerBankTrackingReady && banks.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-2">
                  <button
                    type="button"
                    aria-pressed={auditBankFilter === "ALL"}
                    onClick={() => setAuditBankFilter("ALL")}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                      auditBankFilter === "ALL"
                        ? "bg-primary text-white"
                        : "bg-surface-lavender text-primary hover:bg-surface-lavender-strong"
                    }`}
                  >
                    Todos
                  </button>
                  {banks.map((bank) => {
                    const isDivergent = divergentBanks.some(
                      (d) => d.bankId === bank.id
                    );
                    const isSelected = auditBankFilter === bank.id;
                    return (
                      <button
                        key={bank.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setAuditBankFilter(bank.id)}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-primary text-white"
                            : isDivergent
                              ? "bg-coral-bg text-coral-text ring-1 ring-coral-text/30 hover:bg-coral-bg/80"
                              : "bg-surface-lavender text-primary hover:bg-surface-lavender-strong"
                        }`}
                      >
                        {bank.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              <AnimatePresence initial={false} mode="popLayout">
                {auditTransactions.map((tx) => (
                  <TransactionRow
                    key={tx.id}
                    transaction={tx}
                    envelopesById={envelopesById}
                    thirdPartiesById={thirdPartiesById}
                    banksById={banksById}
                    onRowClick={(item) => setDetailTxId(item.id)}
                    onDelete={(item) =>
                      void deleteTransaction(item.id).then(() =>
                        showUndoDeleteToast({
                          message: "Movimentação excluída",
                          restoreMessage: "Movimentação restaurada",
                          onUndo: () => restoreTransaction(item.id),
                        })
                      )
                    }
                  />
                ))}
              </AnimatePresence>
            </CardContent>
          </Card>
        </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {feedbackBanner && (
          <motion.div
            key={feedbackBanner}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={fastTransition}
            className="rounded-2xl border border-sage-text/20 bg-sage-bg px-4 py-3 text-sm font-semibold text-sage-text"
          >
            {feedbackBanner}
          </motion.div>
        )}
      </AnimatePresence>

        </div>
      </div>

      {/* Yield History (legacy entries only) */}
      {yieldHistory.entries.length > 0 && (
        <YieldHistoryCard
          yieldHistory={yieldHistory}
          isPrivate={isPrivate}
          formatPrivateCents={formatPrivateCents}
        />
      )}

      {/* Reconciliation History */}
      {reconciliations.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle as="h2" className="text-lg">
              Histórico de Conciliações
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {reconciliations.map((rec) => (
              <div
                key={rec.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border-subtle bg-canvas p-3.5 text-xs"
              >
                <div className="flex flex-col gap-0.5">
                  <span className="font-semibold text-primary">
                    {rec.notes || "Conciliação registrada"}
                  </span>
                  <span className="text-text-secondary tabular-nums">
                    Data: {rec.date.split("-").reverse().join("/")} • Esperado:{" "}
                    {formatPrivateCents(rec.expected_cents)} • Real:{" "}
                    {formatPrivateCents(rec.actual_cents)}
                    {rec.yield_cents > 0 && (
                      <> • Rendimentos: {formatPrivateCents(rec.yield_cents)}</>
                    )}
                  </span>
                </div>
                <Badge
                  variant={
                    rec.discrepancy_cents === 0
                      ? "sage"
                      : rec.discrepancy_cents > 0
                        ? "sage"
                        : "coral"
                  }
                  className="tabular-nums"
                >
                  {rec.discrepancy_cents === 0
                    ? "Bateu exato"
                    : rec.discrepancy_cents > 0
                      ? `${isPrivate ? "" : "+"}${formatPrivateCents(rec.discrepancy_cents)}`
                      : formatPrivateCents(rec.discrepancy_cents)}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <TransactionDetailDrawer
        open={Boolean(detailTxId)}
        onOpenChange={(open) => {
          if (!open) setDetailTxId(null);
        }}
        transactions={detailTransactions}
        envelopesById={envelopesById}
        thirdPartiesById={thirdPartiesById}
        banksById={banksById}
        onDelete={(item) =>
          deleteTransaction(item.id).then(() => {
            showUndoDeleteToast({
              message: "Movimentação excluída",
              restoreMessage: "Movimentação restaurada",
              onUndo: () => restoreTransaction(item.id),
            });
          })
        }
        onSettle={(ids, options) =>
          settleTransactionsInDb(ids, options).then(() => {
            toast.success("Lançamento quitado");
          })
        }
      />
    </div>
  );
}
