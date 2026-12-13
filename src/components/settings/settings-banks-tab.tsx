"use client";

import * as React from "react";
import { toast } from "sonner";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { Check, PencilSimple, Plus, Trash } from "@phosphor-icons/react";
import { BankIcon } from "@/lib/bank-icons";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TabsContent } from "@/components/ui/tabs";
import { useBefinData } from "@/hooks/use-befin-data";
import { usePrivacyMode } from "@/hooks/use-privacy-mode";
import {
  addBank,
  addTransaction,
  deleteBank,
  restoreBank,
  todayIsoDate,
  updateBank,
} from "@/lib/db";
import { formatCentsDecimal, parseCentsInput } from "@/lib/money";
import { showUndoDeleteToast } from "@/lib/undo-toast";
import { type BankFormValues, bankFormSchema } from "@/src/lib/schemas/forms";

export function SettingsBanksTab() {
  const { banks } = useBefinData();
  const { formatPrivateCents } = usePrivacyMode();
  const [editingBankId, setEditingBankId] = React.useState<string | null>(null);
  const [confirmingDeleteBankId, setConfirmingDeleteBankId] = React.useState<
    string | null
  >(null);
  const [createInitialIncome, setCreateInitialIncome] = React.useState(true);

  const addBankForm = useForm<BankFormValues>({
    resolver: zodResolver(bankFormSchema),
    defaultValues: { name: "", balance: "" },
  });
  const watchedAddBalance = useWatch({
    control: addBankForm.control,
    name: "balance",
  });
  const parsedAddBalanceCents = parseCentsInput(watchedAddBalance ?? "");

  const editBankForm = useForm<BankFormValues>({
    resolver: zodResolver(bankFormSchema),
    defaultValues: { name: "", balance: "" },
  });

  const handleAddBank = async (values: BankFormValues) => {
    const balanceCents = parseCentsInput(values.balance);
    const createdBank = await addBank({
      name: values.name,
      balance_cents: balanceCents,
    });
    if (balanceCents > 0 && createInitialIncome) {
      await addTransaction({
        type: "INCOME",
        amount_cents: balanceCents,
        description: `Saldo inicial — ${createdBank.name}`,
        date: todayIsoDate(),
        payment_method: "PIX_DEBIT",
        status: "PAID",
        from_envelope_id: null,
        to_envelope_id: null,
        third_party_id: null,
        bank_id: createdBank.id,
        to_bank_id: null,
      });
    }
    addBankForm.reset();
    setCreateInitialIncome(true);
    toast.success("Banco cadastrado");
  };

  const handleSaveBankEdit = async (id: string, values: BankFormValues) => {
    await updateBank(id, {
      name: values.name,
      balance_cents: parseCentsInput(values.balance),
    });
    setEditingBankId(null);
    toast.success("Banco atualizado");
  };

  return (
    <TabsContent value="banks" className="mt-2 flex flex-col gap-4">
      <form
        onSubmit={addBankForm.handleSubmit(handleAddBank)}
        noValidate
        className="flex flex-col gap-2.5 rounded-2xl border border-border-subtle bg-canvas p-3.5"
      >
        <Label>Adicionar banco</Label>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
          <div className="flex flex-col gap-1 sm:col-span-3">
            <Input
              placeholder="Ex: Inter, Itaú, Nubank..."
              aria-invalid={Boolean(addBankForm.formState.errors.name)}
              {...addBankForm.register("name")}
            />
            {addBankForm.formState.errors.name && (
              <p className="text-xs font-medium text-coral-text">
                {addBankForm.formState.errors.name.message}
              </p>
            )}
          </div>
          <div className="flex flex-col gap-1 sm:col-span-2">
            <Input
              placeholder="Saldo R$"
              inputMode="decimal"
              aria-invalid={Boolean(addBankForm.formState.errors.balance)}
              className="tabular-nums"
              {...addBankForm.register("balance")}
            />
            {addBankForm.formState.errors.balance && (
              <p className="text-xs font-medium text-coral-text">
                {addBankForm.formState.errors.balance.message}
              </p>
            )}
          </div>
        </div>
        {parsedAddBalanceCents > 0 && (
          <label className="flex items-center gap-2 pt-0.5 text-xs font-medium text-primary cursor-pointer select-none">
            <Checkbox
              checked={createInitialIncome}
              onCheckedChange={setCreateInitialIncome}
            />
            <span>Lançar como saldo inicial no Saldo Livre (Receita)</span>
          </label>
        )}
        <Button
          type="submit"
          size="sm"
          className="self-end"
          disabled={addBankForm.formState.isSubmitting}
        >
          <Plus size={14} weight="bold" />
          Cadastrar banco
        </Button>
      </form>

      <div className="flex flex-col gap-2">
        {banks.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border-subtle p-4 text-center text-sm text-text-secondary">
            Nenhum banco cadastrado ainda.
          </p>
        ) : (
          banks.map((bank) => {
            const isEditing = editingBankId === bank.id;
            return (
              <div
                key={bank.id}
                className="flex flex-col gap-2 rounded-2xl border border-border-subtle bg-surface p-3.5"
              >
                {isEditing ? (
                  <form
                    onSubmit={editBankForm.handleSubmit((values) =>
                      handleSaveBankEdit(bank.id, values),
                    )}
                    noValidate
                    className="flex flex-col gap-2"
                  >
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div className="flex flex-col gap-1">
                        <Input
                          aria-label="Nome do banco"
                          aria-invalid={Boolean(
                            editBankForm.formState.errors.name,
                          )}
                          {...editBankForm.register("name")}
                        />
                        {editBankForm.formState.errors.name && (
                          <p className="text-xs font-medium text-coral-text">
                            {editBankForm.formState.errors.name.message}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-col gap-1">
                        <Input
                          inputMode="decimal"
                          className="tabular-nums"
                          aria-label="Saldo atual do banco"
                          aria-invalid={Boolean(
                            editBankForm.formState.errors.balance,
                          )}
                          {...editBankForm.register("balance")}
                        />
                        {editBankForm.formState.errors.balance && (
                          <p className="text-xs font-medium text-coral-text">
                            {editBankForm.formState.errors.balance.message}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setEditingBankId(null)}
                      >
                        Cancelar
                      </Button>
                      <Button
                        type="submit"
                        size="sm"
                        disabled={editBankForm.formState.isSubmitting}
                      >
                        <Check size={14} weight="bold" />
                        Salvar
                      </Button>
                    </div>
                  </form>
                ) : (
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <BankIcon name={bank.name} />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-primary">
                          {bank.name}
                        </p>
                        <p className="text-xs tabular-nums text-text-secondary">
                          Saldo salvo: {formatPrivateCents(bank.balance_cents)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      {confirmingDeleteBankId === bank.id ? (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => setConfirmingDeleteBankId(null)}
                            className="cursor-pointer"
                          >
                            Cancelar
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="coral"
                            onClick={() => {
                              setConfirmingDeleteBankId(null);
                              void deleteBank(bank.id).then(() =>
                                showUndoDeleteToast({
                                  message: `Banco "${bank.name}" removido`,
                                  restoreMessage: `Banco "${bank.name}" restaurado`,
                                  onUndo: () => restoreBank(bank.id),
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
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label={`Editar ${bank.name}`}
                            onClick={() => {
                              setConfirmingDeleteBankId(null);
                              setEditingBankId(bank.id);
                              editBankForm.reset({
                                name: bank.name,
                                balance: formatCentsDecimal(bank.balance_cents),
                              });
                            }}
                          >
                            <PencilSimple size={16} />
                          </Button>
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label={`Remover ${bank.name}`}
                            onClick={() => setConfirmingDeleteBankId(bank.id)}
                            className="cursor-pointer text-coral-text hover:bg-coral-bg/60"
                          >
                            <Trash size={16} />
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </TabsContent>
  );
}
