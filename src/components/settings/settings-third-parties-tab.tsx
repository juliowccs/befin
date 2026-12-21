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
  WhatsappLogo,
} from "@phosphor-icons/react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TabsContent } from "@/components/ui/tabs";
import { useBefinData } from "@/hooks/use-befin-data";
import { usePrivacyMode } from "@/hooks/use-privacy-mode";
import {
  addThirdParty,
  deleteThirdParty,
  restoreThirdParty,
  updateThirdParty,
} from "@/lib/db";
import { showUndoDeleteToast } from "@/lib/undo-toast";
import {
  buildWhatsAppShareUrl,
  formatThirdPartyBillingMessage,
} from "@/lib/whatsapp-billing";
import {
  type QuickThirdPartyValues,
  quickThirdPartySchema,
} from "@/src/lib/schemas/forms";

export function SettingsThirdPartiesTab() {
  const { thirdParties, transactions, snapshot } = useBefinData();
  const { formatPrivateCents } = usePrivacyMode();
  const [editingPersonId, setEditingPersonId] = React.useState<string | null>(
    null,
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

  const handleAddPerson = async (values: QuickThirdPartyValues) => {
    await addThirdParty(values.name);
    addPersonForm.reset();
    toast.success("Pessoa adicionada");
  };

  const handleSavePersonEdit = async (
    id: string,
    values: QuickThirdPartyValues,
  ) => {
    await updateThirdParty(id, values.name);
    setEditingPersonId(null);
    toast.success("Pessoa atualizada");
  };

  return (
    <TabsContent value="third_parties" className="mt-2 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2 rounded-2xl border border-border-subtle bg-surface-lavender/40 px-3.5 py-2.5">
        <p className="text-xs font-medium text-text-secondary">
          Acompanhe extratos, filtros e quitação em lote por pessoa.
        </p>
        <Link
          href="/terceiros"
          className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-surface px-2.5 py-1.5 text-xs font-semibold text-primary shadow-xs transition-colors hover:bg-surface-lavender cursor-pointer"
        >
          Ver painel detalhado
          <ArrowRight size={13} weight="bold" aria-hidden="true" />
        </Link>
      </div>

      <form
        onSubmit={addPersonForm.handleSubmit(handleAddPerson)}
        noValidate
        className="flex flex-col gap-2.5 rounded-2xl border border-border-subtle bg-canvas p-3.5"
      >
        <Label htmlFor="new-third-party">Cadastrar pessoa</Label>
        <div className="flex gap-2">
          <Input
            id="new-third-party"
            placeholder="Nome da pessoa..."
            aria-invalid={Boolean(addPersonForm.formState.errors.name)}
            {...addPersonForm.register("name")}
          />
          <Button
            type="submit"
            disabled={addPersonForm.formState.isSubmitting}
          >
            <Plus size={16} weight="bold" />
            Adicionar
          </Button>
        </div>
        {addPersonForm.formState.errors.name && (
          <p className="text-xs font-medium text-coral-text">
            {addPersonForm.formState.errors.name.message}
          </p>
        )}
      </form>

      <div className="flex flex-col gap-2">
        {thirdParties.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border-subtle p-4 text-center text-sm text-text-secondary">
            Nenhuma pessoa cadastrada ainda.
          </p>
        ) : (
          thirdParties.map((person) => {
            const isEditing = editingPersonId === person.id;
            const receivable = snapshot.receivablesByThirdParty[person.id] ?? 0;
            const personPendingTxs =
              receivable > 0
                ? transactions.filter(
                    (tx) =>
                      tx.third_party_id === person.id &&
                      tx.type === "EXPENSE" &&
                      tx.status === "PENDING",
                  )
                : [];

            return (
              <div
                key={person.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-border-subtle bg-surface p-3.5"
              >
                {isEditing ? (
                  <form
                    onSubmit={editPersonForm.handleSubmit((values) =>
                      handleSavePersonEdit(person.id, values),
                    )}
                    noValidate
                    className="flex flex-1 flex-col gap-1"
                  >
                    <div className="flex items-center gap-2">
                      <Input
                        aria-label="Nome da pessoa"
                        aria-invalid={Boolean(
                          editPersonForm.formState.errors.name,
                        )}
                        className="h-9 min-h-9"
                        {...editPersonForm.register("name")}
                      />
                      <Button
                        type="submit"
                        size="sm"
                        disabled={editPersonForm.formState.isSubmitting}
                      >
                        <Check size={14} weight="bold" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setEditingPersonId(null)}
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
                    <Link
                      href={`/terceiros/${person.id}`}
                      className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent cursor-pointer group"
                    >
                      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-mauve-bg text-sm font-semibold text-mauve-text">
                        {person.name.slice(0, 1).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-primary group-hover:underline">
                          {person.name}
                        </p>
                        <div className="mt-0.5 flex items-center gap-1.5">
                          <Badge
                            variant={receivable > 0 ? "mauve" : "outline"}
                            className="tabular-nums"
                          >
                            A Receber: {formatPrivateCents(receivable)}
                          </Badge>
                        </div>
                      </div>
                    </Link>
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
                                }),
                              );
                            }}
                            className="cursor-pointer"
                          >
                            Confirmar
                          </Button>
                        </>
                      ) : (
                        <>
                          {receivable > 0 && personPendingTxs.length > 0 && (
                            <>
                              <Button
                                size="icon-sm"
                                variant="ghost"
                                aria-label={`Copiar cobrança de ${person.name}`}
                                title="Copiar cobrança"
                                onClick={async () => {
                                  const msg =
                                    formatThirdPartyBillingMessage(
                                      personPendingTxs,
                                    );
                                  if (!msg) return;
                                  try {
                                    await navigator.clipboard.writeText(msg);
                                    toast.success("Cobrança copiada!");
                                  } catch {
                                    toast.error("Não foi possível copiar.");
                                  }
                                }}
                              >
                                <Copy size={16} />
                              </Button>
                              <Button
                                size="icon-sm"
                                variant="ghost"
                                aria-label={`Enviar cobrança de ${person.name} no WhatsApp`}
                                title="Abrir no WhatsApp"
                                onClick={() => {
                                  const msg =
                                    formatThirdPartyBillingMessage(
                                      personPendingTxs,
                                    );
                                  if (!msg) return;
                                  window.open(
                                    buildWhatsAppShareUrl(msg),
                                    "_blank",
                                    "noopener,noreferrer",
                                  );
                                }}
                              >
                                <WhatsappLogo size={16} />
                              </Button>
                            </>
                          )}
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label={`Renomear ${person.name}`}
                            onClick={() => {
                              setConfirmingDeletePersonId(null);
                              setEditingPersonId(person.id);
                              editPersonForm.reset({ name: person.name });
                            }}
                          >
                            <PencilSimple size={16} />
                          </Button>
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label={`Remover ${person.name}`}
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
                  </>
                )}
              </div>
            );
          })
        )}
      </div>
    </TabsContent>
  );
}
