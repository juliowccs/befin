"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { CurrencyDollar, Divide, FloppyDisk, Percent, Trash } from "@phosphor-icons/react";
import { BefinMascot } from "@/components/brand/befin-mascot";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogCloseButton,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useBefinData } from "@/hooks/use-befin-data";
import {
  addDistributionTemplate,
  deleteDistributionTemplate,
  distributeFreeBalanceInDb,
  restoreDistributionTemplate,
} from "@/lib/db";
import { showUndoDeleteToast } from "@/lib/undo-toast";
import {
  convertFlatToPercentages,
  convertPercentagesToFlat,
  getFlatTemplateTotalCents,
  isFlatTemplateAvailable,
} from "@/lib/distribution-templates";
import { getEnvelopeColorStyle, getEnvelopeIcon } from "@/lib/envelope-styles";
import type { DistributionTemplateRecord, EnvelopeRecord } from "@/lib/ledger";
import {
  distributeByPercentages,
  formatCents,
  formatCentsDecimal,
  maskCurrencyInput,
  parseCentsInput,
} from "@/lib/money";
import {
  type DistributeFormValues,
  distributeFormSchema,
} from "@/lib/schemas/forms";

interface DistributeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  freeBalanceCents: number;
  envelopes: EnvelopeRecord[];
  envelopeBalances: Record<string, number>;
  sessionKey: number;
}

export function DistributeDialog({
  open,
  onOpenChange,
  freeBalanceCents,
  envelopes,
  envelopeBalances,
  sessionKey,
}: DistributeDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DistributeForm
        key={sessionKey}
        freeBalanceCents={freeBalanceCents}
        envelopes={envelopes}
        envelopeBalances={envelopeBalances}
        onClose={() => onOpenChange(false)}
      />
    </Dialog>
  );
}

function DistributeForm({
  freeBalanceCents,
  envelopes,
  envelopeBalances,
  onClose,
}: {
  freeBalanceCents: number;
  envelopes: EnvelopeRecord[];
  envelopeBalances: Record<string, number>;
  onClose: () => void;
}) {
  const { distributionTemplates } = useBefinData();
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [templateName, setTemplateName] = React.useState("");
  const [isSavingTemplate, setIsSavingTemplate] = React.useState(false);
  const [confirmingDeleteTemplateId, setConfirmingDeleteTemplateId] =
    React.useState<string | null>(null);

  const {
    control,
    handleSubmit,
    setValue,
    formState: { isSubmitting },
  } = useForm<DistributeFormValues>({
    resolver: zodResolver(distributeFormSchema),
    defaultValues: {
      mode: "FIXED",
      allocations: {},
    },
  });

  const mode = useWatch({ control, name: "mode" });
  const watchedAllocations = useWatch({ control, name: "allocations" });

  const safeFreeBalance = Math.max(0, freeBalanceCents);

  const computedPreview = React.useMemo(() => {
    const rawValues = watchedAllocations ?? {};
    if (mode === "FIXED") {
      const centsPerEnv = envelopes.map((env) =>
        Math.max(0, parseCentsInput(rawValues[env.id] ?? ""))
      );
      const totalAssigned = centsPerEnv.reduce((sum, val) => sum + val, 0);
      return {
        centsPerEnv,
        totalAssigned,
        totalPercentage:
          safeFreeBalance > 0
            ? Math.round((totalAssigned / safeFreeBalance) * 100)
            : 0,
        exceeds: totalAssigned > safeFreeBalance,
      };
    }

    const percentages = envelopes.map((env) => {
      const cleaned = (rawValues[env.id] ?? "").replace(",", ".").trim();
      const parsed = cleaned ? Number(cleaned) : 0;
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    });
    const totalPercentage = percentages.reduce((sum, p) => sum + p, 0);
    if (totalPercentage > 100.0001) {
      return {
        centsPerEnv: envelopes.map(() => 0),
        totalAssigned: 0,
        totalPercentage,
        exceeds: true,
      };
    }

    const centsPerEnv = distributeByPercentages(safeFreeBalance, percentages);
    const totalAssigned = centsPerEnv.reduce((sum, val) => sum + val, 0);
    return {
      centsPerEnv,
      totalAssigned,
      totalPercentage,
      exceeds: false,
    };
  }, [envelopes, mode, watchedAllocations, safeFreeBalance]);

  const handleEqualSplit = () => {
    setServerError(null);
    if (envelopes.length === 0) return;

    if (mode === "PERCENTAGE") {
      const base = Math.floor(100 / envelopes.length);
      const rem = 100 - base * envelopes.length;
      const next: Record<string, string> = {};
      envelopes.forEach((env, idx) => {
        next[env.id] = String(base + (idx === 0 ? rem : 0));
      });
      setValue("allocations", next);
    } else {
      const base = Math.floor(safeFreeBalance / envelopes.length);
      const rem = safeFreeBalance - base * envelopes.length;
      const next: Record<string, string> = {};
      envelopes.forEach((env, idx) => {
        const val = base + (idx === 0 ? rem : 0);
        next[env.id] = (val / 100).toFixed(2).replace(".", ",");
      });
      setValue("allocations", next);
    }
  };

  const handleModeSwitch = (next: "FIXED" | "PERCENTAGE") => {
    if (next === mode) return;
    setServerError(null);
    const currentValues = watchedAllocations ?? {};

    if (mode === "FIXED" && next === "PERCENTAGE") {
      const flatItems = envelopes
        .map((env) => ({
          envelopeId: env.id,
          cents: Math.max(0, parseCentsInput(currentValues[env.id] ?? "")),
        }))
        .filter((item) => item.cents > 0);

      if (flatItems.length > 0) {
        const pctMap = convertFlatToPercentages(flatItems, safeFreeBalance);
        const nextAllocations: Record<string, string> = {};
        for (const [envId, pct] of Object.entries(pctMap)) {
          if (pct > 0) {
            nextAllocations[envId] = String(pct).replace(".", ",");
          }
        }
        setValue("allocations", nextAllocations);
      } else {
        setValue("allocations", {});
      }
    } else if (mode === "PERCENTAGE" && next === "FIXED") {
      const pctItems = envelopes
        .map((env) => {
          const cleaned = (currentValues[env.id] ?? "").replace(",", ".").trim();
          const parsed = cleaned ? Number(cleaned) : 0;
          return {
            envelopeId: env.id,
            percentage: Number.isFinite(parsed) && parsed > 0 ? parsed : 0,
          };
        })
        .filter((item) => item.percentage > 0);

      if (pctItems.length > 0 && safeFreeBalance > 0) {
        const flatMap = convertPercentagesToFlat(safeFreeBalance, pctItems);
        const nextAllocations: Record<string, string> = {};
        for (const [envId, cents] of Object.entries(flatMap)) {
          if (cents > 0) {
            nextAllocations[envId] = formatCentsDecimal(cents);
          }
        }
        setValue("allocations", nextAllocations);
      } else {
        setValue("allocations", {});
      }
    }

    setValue("mode", next);
  };

  const handleApplyTemplate = (template: DistributionTemplateRecord) => {
    if (!isFlatTemplateAvailable(template, safeFreeBalance)) return;
    setServerError(null);
    const nextAllocations: Record<string, string> = {};
    for (const item of template.items) {
      if (item.value <= 0) continue;
      nextAllocations[item.envelope_id] =
        template.mode === "FIXED"
          ? formatCentsDecimal(item.value)
          : String(item.value).replace(".", ",");
    }
    setValue("mode", template.mode);
    setValue("allocations", nextAllocations);
  };

  const handleSaveTemplate = async () => {
    const cleanName = templateName.trim();
    if (!cleanName) {
      setServerError("Informe um nome para salvar o template.");
      return;
    }
    if (computedPreview.totalAssigned <= 0 || computedPreview.exceeds) {
      setServerError("Preencha valores válidos antes de salvar o template.");
      return;
    }

    setIsSavingTemplate(true);
    setServerError(null);
    try {
      const currentValues = watchedAllocations ?? {};
      const items = envelopes
        .map((env, idx) => {
          if (mode === "FIXED") {
            return {
              envelope_id: env.id,
              value: computedPreview.centsPerEnv[idx] ?? 0,
            };
          }
          const cleaned = (currentValues[env.id] ?? "").replace(",", ".").trim();
          const parsed = cleaned ? Number(cleaned) : 0;
          return {
            envelope_id: env.id,
            value: Number.isFinite(parsed) && parsed > 0 ? parsed : 0,
          };
        })
        .filter((item) => item.value > 0);

      await addDistributionTemplate({
        name: cleanName,
        mode,
        items,
      });
      setTemplateName("");
      toast.success(`Template "${cleanName}" salvo`);
    } finally {
      setIsSavingTemplate(false);
    }
  };

  const submitLockRef = React.useRef(false);

  const onSubmit = async (values: DistributeFormValues) => {
    if (submitLockRef.current) return;
    setServerError(null);

    if (safeFreeBalance <= 0) {
      setServerError("Não há Saldo Livre disponível para distribuir.");
      return;
    }
    if (computedPreview.exceeds) {
      setServerError(
        values.mode === "PERCENTAGE"
          ? "A soma dos percentuais não pode passar de 100%."
          : "O total distribuído excede o Saldo Livre."
      );
      return;
    }
    if (computedPreview.totalAssigned <= 0) {
      setServerError("Informe pelo menos um valor para distribuir.");
      return;
    }

    submitLockRef.current = true;
    try {
      const allocations = envelopes
        .map((env, idx) => {
          if (values.mode === "FIXED") {
            return {
              envelopeId: env.id,
              value: computedPreview.centsPerEnv[idx],
            };
          }
          const cleaned = (values.allocations[env.id] ?? "")
            .replace(",", ".")
            .trim();
          const parsed = cleaned ? Number(cleaned) : 0;
          return {
            envelopeId: env.id,
            value: Number.isFinite(parsed) && parsed > 0 ? parsed : 0,
          };
        })
        .filter((item) => item.value > 0);

      const envelopeNames = Object.fromEntries(
        envelopes.map((env) => [env.id, env.name])
      );

      await distributeFreeBalanceInDb({
        freeBalanceCents: safeFreeBalance,
        mode: values.mode,
        allocations,
        envelopeNames,
      });
      onClose();
    } catch (err) {
      setServerError(
        err instanceof Error ? err.message : "Erro ao distribuir Saldo Livre."
      );
    } finally {
      submitLockRef.current = false;
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
      <DialogHeader className="pb-1">
        <div className="flex items-center gap-3">
          <BefinMascot pose="coin-stack" mood="calm" size="xs" />
          <div>
            <DialogTitle>Distribuir Saldo Livre</DialogTitle>
            <DialogDescription>
              Sala de espera disponível:{" "}
              <strong className="text-primary tabular-nums">
                {formatCents(safeFreeBalance)}
              </strong>
            </DialogDescription>
          </div>
        </div>
        <DialogCloseButton onClick={onClose} />
      </DialogHeader>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tabs
          value={mode}
          onValueChange={(next) =>
            handleModeSwitch(next as "FIXED" | "PERCENTAGE")
          }
          className="flex-1 min-w-52"
        >
          <TabsList>
            <TabsTrigger value="FIXED">
              <CurrencyDollar size={15} weight="bold" />
              Valor fixo (R$)
            </TabsTrigger>
            <TabsTrigger value="PERCENTAGE">
              <Percent size={15} weight="bold" />
              Percentual (%)
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={handleEqualSplit}
          disabled={envelopes.length === 0 || safeFreeBalance <= 0}
        >
          <Divide size={15} weight="bold" />
          Dividir igual
        </Button>
      </div>

      {distributionTemplates.length > 0 && (
        <div className="flex flex-col gap-1.5 rounded-2xl border border-border-subtle bg-canvas p-3">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
            Templates salvos
          </span>
          <div className="flex flex-wrap gap-1.5">
            {distributionTemplates.map((tpl) => {
              const available = isFlatTemplateAvailable(tpl, safeFreeBalance);
              const flatTotal = getFlatTemplateTotalCents(tpl);
              const isConfirmingDelete = confirmingDeleteTemplateId === tpl.id;
              return (
                <div
                  key={tpl.id}
                  className={`inline-flex items-center gap-1 rounded-full border pl-2.5 pr-1 py-1 text-xs font-semibold transition-colors ${
                    isConfirmingDelete
                      ? "border-coral-text/50 bg-coral-bg/70 text-primary pr-2"
                      : available
                        ? "border-border-subtle bg-surface text-primary"
                        : "border-coral-text/40 bg-coral-bg/60 text-coral-text"
                  }`}
                >
                  {isConfirmingDelete ? (
                    <div className="inline-flex items-center gap-2">
                      <span className="text-[11px] font-medium text-primary">
                        Excluir &quot;{tpl.name}&quot;?
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmingDeleteTemplateId(null);
                          void deleteDistributionTemplate(tpl.id).then(() =>
                            showUndoDeleteToast({
                              message: `Template "${tpl.name}" removido`,
                              restoreMessage: `Template "${tpl.name}" restaurado`,
                              onUndo: () => restoreDistributionTemplate(tpl.id),
                            }),
                          );
                        }}
                        className="text-[11px] font-bold text-coral-text hover:underline cursor-pointer"
                      >
                        Confirmar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmingDeleteTemplateId(null)}
                        className="text-[11px] font-medium text-text-secondary hover:underline cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={!available}
                        onClick={() => handleApplyTemplate(tpl)}
                        className={`inline-flex items-center gap-1.5 ${
                          available ? "cursor-pointer hover:underline" : "cursor-not-allowed opacity-90"
                        }`}
                      >
                        <span>{tpl.name}</span>
                        <span className="text-[10px] opacity-80">
                          {tpl.mode === "FIXED"
                            ? available
                              ? formatCents(flatTotal)
                              : `${formatCents(flatTotal)} • Saldo insuficiente`
                            : "%"}
                        </span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Remover template ${tpl.name}`}
                        onClick={() => setConfirmingDeleteTemplateId(tpl.id)}
                        className="inline-flex h-5 w-5 items-center justify-center rounded-full hover:bg-coral-bg text-text-secondary hover:text-coral-text cursor-pointer"
                      >
                        <Trash size={12} weight="bold" />
                      </button>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {envelopes.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border-subtle p-5 text-center text-sm text-text-secondary">
          Crie pelo menos uma caixinha antes de distribuir seu Saldo Livre.
        </p>
      ) : (
        <div className="flex flex-col gap-2.5 max-h-72 overflow-y-auto pr-1">
          {envelopes.map((env, idx) => {
            const color = getEnvelopeColorStyle(env.color);
            const IconComp = getEnvelopeIcon(env.icon);
            const currentBalance = envelopeBalances[env.id] ?? 0;
            const addedCents = computedPreview.centsPerEnv[idx] ?? 0;

            return (
              <div
                key={env.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-border-subtle bg-canvas p-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${color.bgClass} ${color.textClass}`}
                  >
                    <IconComp size={19} weight="duotone" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-primary">
                      {env.name}
                    </p>
                    <p className="text-xs text-text-secondary tabular-nums">
                      Atual: {formatCents(currentBalance)}
                      {addedCents > 0 && (
                        <span className="ml-1.5 font-semibold text-sage-text">
                          (+{formatCents(addedCents)})
                        </span>
                      )}
                    </p>
                  </div>
                </div>

                <div className="relative w-32 shrink-0">
                  <Input
                    inputMode={mode === "FIXED" ? "numeric" : "decimal"}
                    placeholder={mode === "FIXED" ? "0,00" : "0"}
                    className="min-h-10 h-10 pr-8 text-right tabular-nums font-semibold"
                    aria-label={`${env.name} em ${mode === "FIXED" ? "reais" : "porcentagem"}`}
                    value={watchedAllocations?.[env.id] ?? ""}
                    onChange={(e) => {
                      const nextValue =
                        mode === "FIXED"
                          ? maskCurrencyInput(e.target.value)
                          : e.target.value;
                      setValue(`allocations.${env.id}`, nextValue, {
                        shouldDirty: true,
                      });
                    }}
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-text-secondary">
                    {mode === "FIXED" ? "R$" : "%"}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-surface-lavender p-3.5 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-medium text-text-secondary">Alocado:</span>
          <Badge
            variant={computedPreview.exceeds ? "coral" : "default"}
            className="tabular-nums"
          >
            {formatCents(computedPreview.totalAssigned)}
            {mode === "PERCENTAGE"
              ? ` (${computedPreview.totalPercentage.toFixed(0)}%)`
              : ""}
          </Badge>
        </div>
        <span className="font-medium text-primary tabular-nums">
          Restará no Saldo Livre:{" "}
          <strong>
            {formatCents(
              Math.max(0, safeFreeBalance - computedPreview.totalAssigned)
            )}
          </strong>
        </span>
      </div>

      {envelopes.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-dashed border-border-subtle px-3 py-2">
          <Input
            value={templateName}
            onChange={(e) => setTemplateName(e.target.value)}
            placeholder="Nome do template (ex: Salário 50/30/20)..."
            aria-label="Nome do template"
            className="min-h-9 h-9 flex-1 min-w-44 text-xs"
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={
              isSavingTemplate ||
              !templateName.trim() ||
              computedPreview.exceeds ||
              computedPreview.totalAssigned <= 0
            }
            onClick={() => void handleSaveTemplate()}
          >
            <FloppyDisk size={14} weight="bold" />
            Salvar template
          </Button>
        </div>
      )}

      {serverError && (
        <p
          role="alert"
          className="rounded-2xl bg-coral-bg px-3.5 py-2.5 text-xs font-semibold text-coral-text"
        >
          {serverError}
        </p>
      )}

      <DialogFooter className="mt-2">
        <Button type="button" variant="ghost" onClick={onClose}>
          Cancelar
        </Button>
        <Button
          type="submit"
          disabled={
            isSubmitting ||
            computedPreview.exceeds ||
            computedPreview.totalAssigned <= 0
          }
        >
          {isSubmitting ? "Distribuindo..." : "Confirmar distribuição"}
        </Button>
      </DialogFooter>
    </form>
  );
}
