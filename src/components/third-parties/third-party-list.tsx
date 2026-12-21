"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import {
  ArrowRight,
  Check,
  Copy,
  PencilSimple,
  Plus,
  Trash,
  Users,
  WhatsappLogo,
} from "@phosphor-icons/react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  ThirdPartiesSummary,
  computeThirdPartySummary,
} from "@/components/third-parties/third-parties-summary";
import { useBefinData } from "@/hooks/use-befin-data";
import { usePrivacyMode } from "@/hooks/use-privacy-mode";
import {
  addThirdParty,
  deleteThirdParty,
  restoreThirdParty,
  updateThirdParty,
} from "@/lib/db";
import {
  type QuickThirdPartyValues,
  quickThirdPartySchema,
} from "@/lib/schemas/forms";
import { showUndoDeleteToast } from "@/lib/undo-toast";
import {
  buildWhatsAppShareUrl,
  formatThirdPartyBillingMessage,
} from "@/lib/whatsapp-billing";

export function ThirdPartyList() {
  const { isLoading, thirdParties, transactions } = useBefinData();
  const { formatPrivateCents } = usePrivacyMode();

  const [editingPersonId, setEditingPersonId] = React.useState<string | null>(
    null
  );
  const [confirmingDeletePersonId, setConfirmingDeletePersonId] =
    React.useState<string | null>(null);

  const addPersonForm = useForm<QuickThirdPartyValues>({
    resolver: zodResolver(quickThirdPartySchema),
    defaultValues: { name: "" },
  });
  const editPersonForm = useForm<QuickThirdPartyValues>({
    resolver: zodResolver(quickThirdPartySchema),
    defaultValues: { name: "" },
  });

  const overallSummary = React.useMemo(
    () => computeThirdPartySummary(transactions),
    [transactions]
  );

  const handleAddPerson = async (values: QuickThirdPartyValues) => {
    await addThirdParty(values.name);
    addPersonForm.reset();
    toast.success("Pessoa adicionada");
  };

  const handleSavePersonEdit = async (
    id: string,
    values: QuickThirdPartyValues
  ) => {
    await updateThirdParty(id, values.name);
    setEditingPersonId(null);
    toast.success("Pessoa atualizada");
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-28 animate-pulse rounded-3xl border border-border-subtle bg-surface"
            />
          ))}
        </div>
        <div className="h-40 animate-pulse rounded-3xl border border-border-subtle bg-surface" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <ThirdPartiesSummary summary={overallSummary} />

      <form
        onSubmit={addPersonForm.handleSubmit(handleAddPerson)}
        noValidate
        className="flex flex-col gap-2.5 rounded-3xl border border-border-subtle bg-surface p-4 shadow-editorial sm:p-5"
      >
        <Label htmlFor="new-third-party-page">Cadastrar pessoa</Label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            id="new-third-party-page"
            placeholder="Ex: Ana, Carlos, Mãe..."
            aria-invalid={Boolean(addPersonForm.formState.errors.name)}
            {...addPersonForm.register("name")}
          />
          <Button
            type="submit"
            disabled={addPersonForm.formState.isSubmitting}
            className="shrink-0 cursor-pointer"
          >
            <Plus size={16} weight="bold" />
            Adicionar pessoa
          </Button>
        </div>
        {addPersonForm.formState.errors.name && (
          <p className="text-xs font-medium text-coral-text">
            {addPersonForm.formState.errors.name.message}
          </p>
        )}
      </form>

      {thirdParties.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center gap-3 py-12 text-center">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-mauve-bg text-mauve-text">
              <Users size={24} weight="duotone" aria-hidden="true" />
            </span>
            <div className="space-y-1">
              <p className="font-display text-base font-semibold text-primary">
                Nenhuma pessoa cadastrada ainda
              </p>
              <p className="max-w-sm text-sm text-text-secondary">
                Cadastre quem costuma dividir compras ou usar seu cartão para
                acompanhar reembolsos separados das suas caixinhas.
              </p>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {thirdParties.map((person) => {
            const isEditing = editingPersonId === person.id;
            const summary = computeThirdPartySummary(transactions, person.id);
            const personPendingTxs =
              summary.pendingCount > 0
                ? transactions.filter(
                    (tx) =>
                      tx.third_party_id === person.id &&
                      tx.type === "EXPENSE" &&
                      tx.status === "PENDING"
                  )
                : [];

            return (
              <div
                key={person.id}
                className="flex flex-col justify-between gap-4 rounded-3xl border border-border-subtle bg-surface p-4 shadow-editorial transition-colors hover:border-border-subtle/80 sm:p-5"
              >
                {isEditing ? (
                  <form
                    onSubmit={editPersonForm.handleSubmit((values) =>
                      handleSavePersonEdit(person.id, values)
                    )}
                    noValidate
                    className="flex flex-col gap-2"
                  >
                    <Label htmlFor={`edit-person-${person.id}`}>
                      Renomear pessoa
                    </Label>
                    <div className="flex items-center gap-2">
                      <Input
                        id={`edit-person-${person.id}`}
                        aria-invalid={Boolean(
                          editPersonForm.formState.errors.name
                        )}
                        className="h-10 min-h-10"
                        {...editPersonForm.register("name")}
                      />
                      <Button
                        type="submit"
                        size="sm"
                        disabled={editPersonForm.formState.isSubmitting}
                        className="cursor-pointer"
                      >
                        <Check size={14} weight="bold" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setEditingPersonId(null)}
                        className="cursor-pointer"
                      >
                        Cancelar
                      </Button>
                    </div>
                    {editPersonForm.formState.errors.name && (
                      <p className="text-xs font-medium text-coral-text">
                        {editPersonForm.formState.errors.name.message}
                      </p>
                    )}
                  </form>
                ) : (
                  <>
                    <div className="flex items-start justify-between gap-3">
                      <Link
                        href={`/terceiros/${person.id}`}
                        className="group flex min-w-0 flex-1 items-center gap-3 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent cursor-pointer"
                      >
                        <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-mauve-bg text-base font-bold text-mauve-text">
                          {person.name.slice(0, 1).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-display text-base font-semibold text-primary group-hover:underline">
                            {person.name}
                          </p>
                          <p className="text-xs text-text-secondary tabular-nums">
                            {summary.pendingCount === 0
                              ? "Nenhum lançamento pendente"
                              : summary.pendingCount === 1
                                ? "1 lançamento pendente"
                                : `${summary.pendingCount} lançamentos pendentes`}
                          </p>
                        </div>
                      </Link>

                      <div className="text-right">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
                          A Receber
                        </p>
                        <p className="font-display text-lg font-bold text-primary tabular-nums">
                          {formatPrivateCents(summary.pendingTotalCents)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        variant={
                          summary.pendingCreditCents > 0 ? "amber" : "outline"
                        }
                        className="tabular-nums"
                      >
                        Crédito: {formatPrivateCents(summary.pendingCreditCents)}
                      </Badge>
                      <Badge
                        variant={
                          summary.pendingPixDebitCents > 0 ? "coral" : "outline"
                        }
                        className="tabular-nums"
                      >
                        Pix/Déb.:{" "}
                        {formatPrivateCents(summary.pendingPixDebitCents)}
                      </Badge>
                      {summary.receivedCents > 0 && (
                        <Badge variant="sage" className="tabular-nums">
                          Recebido: {formatPrivateCents(summary.receivedCents)}
                        </Badge>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle/70 pt-3">
                      <div className="flex items-center gap-1">
                        {confirmingDeletePersonId === person.id ? (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => setConfirmingDeletePersonId(null)}
                              className="cursor-pointer"
                            >
                              Cancelar
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="coral"
                              onClick={() => {
                                setConfirmingDeletePersonId(null);
                                void deleteThirdParty(person.id).then(() =>
                                  showUndoDeleteToast({
                                    message: `"${person.name}" removido`,
                                    restoreMessage: `"${person.name}" restaurado`,
                                    onUndo: () => restoreThirdParty(person.id),
                                  })
                                );
                              }}
                              className="cursor-pointer"
                            >
                              Confirmar
                            </Button>
                          </>
                        ) : (
                          <>
                            {personPendingTxs.length > 0 && (
                              <>
                                <Button
                                  type="button"
                                  size="icon-sm"
                                  variant="ghost"
                                  aria-label={`Copiar cobrança de ${person.name}`}
                                  title="Copiar cobrança"
                                  onClick={async () => {
                                    const msg =
                                      formatThirdPartyBillingMessage(
                                        personPendingTxs
                                      );
                                    if (!msg) return;
                                    try {
                                      await navigator.clipboard.writeText(msg);
                                      toast.success("Cobrança copiada!");
                                    } catch {
                                      toast.error("Não foi possível copiar.");
                                    }
                                  }}
                                  className="cursor-pointer"
                                >
                                  <Copy size={16} />
                                </Button>
                                <Button
                                  type="button"
                                  size="icon-sm"
                                  variant="ghost"
                                  aria-label={`Enviar cobrança de ${person.name} no WhatsApp`}
                                  title="Abrir no WhatsApp"
                                  onClick={() => {
                                    const msg =
                                      formatThirdPartyBillingMessage(
                                        personPendingTxs
                                      );
                                    if (!msg) return;
                                    window.open(
                                      buildWhatsAppShareUrl(msg),
                                      "_blank",
                                      "noopener,noreferrer"
                                    );
                                  }}
                                  className="cursor-pointer"
                                >
                                  <WhatsappLogo size={16} />
                                </Button>
                              </>
                            )}
                            <Button
                              type="button"
                              size="icon-sm"
                              variant="ghost"
                              aria-label={`Renomear ${person.name}`}
                              title="Renomear"
                              onClick={() => {
                                setConfirmingDeletePersonId(null);
                                setEditingPersonId(person.id);
                                editPersonForm.reset({ name: person.name });
                              }}
                              className="cursor-pointer"
                            >
                              <PencilSimple size={16} />
                            </Button>
                            <Button
                              type="button"
                              size="icon-sm"
                              variant="ghost"
                              aria-label={`Remover ${person.name}`}
                              title="Remover"
                              onClick={() =>
                                setConfirmingDeletePersonId(person.id)
                              }
                              className="cursor-pointer text-coral-text hover:bg-coral-bg/60"
                            >
                              <Trash size={16} />
                            </Button>
                          </>
                        )}
                      </div>

                      <Link
                        href={`/terceiros/${person.id}`}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-surface-lavender/70 px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-surface-lavender focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent cursor-pointer"
                      >
                        Ver gastos
                        <ArrowRight size={14} weight="bold" aria-hidden="true" />
                      </Link>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
