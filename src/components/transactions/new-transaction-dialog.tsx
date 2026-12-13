"use client";

import * as React from "react";
import { toast } from "sonner";
import {
  ArrowsLeftRight,
  ArrowDownLeft,
  ArrowUpRight,
  CreditCard,
  PixLogo,
  Plus,
  UserPlus,
  Users,
  Wallet,
} from "@phosphor-icons/react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerCloseButton,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, type SelectOptionItem } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useBefinData } from "@/hooks/use-befin-data";
import {
  addThirdParty,
  addTransaction,
  addTransactionsBulk,
  todayIsoDate,
  updateTransaction,
} from "@/lib/db";
import { buildInstallmentTransactions } from "@/lib/installments";
import { BankIcon } from "@/lib/bank-icons";
import { getEnvelopeColorStyle, getEnvelopeIcon } from "@/lib/envelope-styles";
import type {
  NewTransactionInput,
  TransactionRecord,
  TransactionType,
} from "@/lib/ledger";
import { formatCents, maskCurrencyInput, parseCentsInput } from "@/lib/money";
import {
  quickThirdPartySchema,
  type TransactionFormValues,
  transactionFormSchema,
} from "@/lib/schemas/forms";
import { cn } from "@/lib/utils";

export interface NewTransactionPreset {
  type?: TransactionType;
  fromEnvelopeId?: string | null;
  toEnvelopeId?: string | null;
  thirdPartyId?: string | null;
}

interface NewTransactionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  preset?: NewTransactionPreset;
  transaction?: TransactionRecord | null;
  sessionKey: number;
}

export function NewTransactionDialog({
  open,
  onOpenChange,
  preset,
  transaction,
  sessionKey,
}: NewTransactionDialogProps) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <NewTransactionForm
        key={sessionKey}
        preset={preset}
        transaction={transaction}
        onClose={() => onOpenChange(false)}
      />
    </Drawer>
  );
}

function NewTransactionForm({
  preset,
  transaction,
  onClose,
}: {
  preset?: NewTransactionPreset;
  transaction?: TransactionRecord | null;
  onClose: () => void;
}) {
  const { envelopes, thirdParties, banks, transactions, snapshot } = useBefinData();
  const isEditing = Boolean(transaction);
  const amountInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (isEditing) return;
    const timer = window.setTimeout(() => {
      amountInputRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [isEditing]);

  const recentEnvelopes = React.useMemo(() => {
    if (envelopes.length === 0) return [];
    const byId = new Map(envelopes.map((env) => [env.id, env]));
    const picked: typeof envelopes = [];
    const seen = new Set<string>();

    for (const tx of transactions) {
      const candidateIds = [tx.from_envelope_id, tx.to_envelope_id];
      for (const envId of candidateIds) {
        if (!envId || seen.has(envId)) continue;
        const env = byId.get(envId);
        if (env) {
          seen.add(envId);
          picked.push(env);
          if (picked.length >= 3) return picked;
        }
      }
    }
    return picked;
  }, [envelopes, transactions]);
  const isBankTransferEdit = Boolean(
    transaction &&
      transaction.type === "TRANSFER" &&
      transaction.to_bank_id &&
      transaction.from_envelope_id === transaction.to_envelope_id
  );

  const initialType: TransactionType = preset?.type ?? "EXPENSE";
  const defaultExpenseEnvelope =
    preset?.fromEnvelopeId !== undefined
      ? (preset.fromEnvelopeId ?? "__FREE__")
      : (envelopes.find((env) => !env.is_emergency_fund)?.id ??
          envelopes[0]?.id ??
          "__FREE__");

  const [isAddingPerson, setIsAddingPerson] = React.useState(false);
  const [newPersonName, setNewPersonName] = React.useState("");
  const [personError, setPersonError] = React.useState<string | null>(null);
  const [serverError, setServerError] = React.useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<TransactionFormValues>({
    resolver: zodResolver(transactionFormSchema),
    defaultValues: {
      type: transaction?.type ?? initialType,
      amount: transaction
        ? maskCurrencyInput(String(transaction.amount_cents))
        : "",
      description: transaction?.description ?? "",
      date: transaction?.date ?? todayIsoDate(),
      paymentMethod: transaction?.payment_method ?? "PIX_DEBIT",
      status: transaction?.status ?? "PAID",
      fromEnvelopeId: transaction
        ? (transaction.from_envelope_id ?? "__FREE__")
        : defaultExpenseEnvelope,
      toEnvelopeId: transaction
        ? (transaction.to_envelope_id ?? "__FREE__")
        : (preset?.toEnvelopeId ?? "__FREE__"),
      transferMode: isBankTransferEdit ? "BANKS" : "ENVELOPES",
      bankId: transaction?.bank_id ?? "",
      toBankId: transaction?.to_bank_id ?? "",
      isThirdParty: transaction
        ? Boolean(transaction.third_party_id)
        : Boolean(preset?.thirdPartyId),
      thirdPartyId: transaction
        ? (transaction.third_party_id ?? "")
        : (preset?.thirdPartyId ?? ""),
      installments: 1,
    },
  });

  const txType = useWatch({ control, name: "type" });
  const amountInput = useWatch({ control, name: "amount" });
  const paymentMethod = useWatch({ control, name: "paymentMethod" });
  const statusValue = useWatch({ control, name: "status" });
  const fromEnvelopeId = useWatch({ control, name: "fromEnvelopeId" });
  const toEnvelopeId = useWatch({ control, name: "toEnvelopeId" });
  const transferMode = useWatch({ control, name: "transferMode" });
  const bankId = useWatch({ control, name: "bankId" });
  const toBankId = useWatch({ control, name: "toBankId" });
  const dateValue = useWatch({ control, name: "date" });
  const isThirdParty = useWatch({ control, name: "isThirdParty" });
  const selectedThirdPartyId = useWatch({ control, name: "thirdPartyId" });
  const installments = useWatch({ control, name: "installments" }) ?? 1;

  const parsedCents = parseCentsInput(amountInput ?? "");
  const selectedThirdParty =
    isThirdParty && selectedThirdPartyId
      ? (thirdParties.find((tp) => tp.id === selectedThirdPartyId) ?? null)
      : null;

  const handleQuickAddPerson = async () => {
    setPersonError(null);
    const parsed = quickThirdPartySchema.safeParse({ name: newPersonName });
    if (!parsed.success) {
      setPersonError(parsed.error.issues[0]?.message ?? "Nome inválido.");
      return;
    }
    const created = await addThirdParty(parsed.data.name);
    setValue("isThirdParty", true);
    setValue("thirdPartyId", created.id, { shouldValidate: true });
    setNewPersonName("");
    setIsAddingPerson(false);
    toast.success(`Pessoa "${created.name}" adicionada`);
  };

  const submitLockRef = React.useRef(false);

  const onSubmit = async (values: TransactionFormValues) => {
    if (submitLockRef.current) return;
    submitLockRef.current = true;
    setServerError(null);
    const amountCents = parseCentsInput(values.amount);
    const activeThirdParty =
      values.isThirdParty && values.thirdPartyId
        ? (thirdParties.find((tp) => tp.id === values.thirdPartyId) ?? null)
        : null;

    const cleanDescription =
      values.description.trim() ||
      (values.type === "INCOME"
        ? "Recebimento registrado"
        : values.type === "TRANSFER"
          ? values.transferMode === "BANKS"
            ? "Transferência entre bancos"
            : "Transferência entre caixinhas"
          : activeThirdParty
            ? `Compra para ${activeThirdParty.name}`
            : "Despesa registrada");

    const normalizeEnvId = (val: string) => (val === "__FREE__" ? null : val);

    try {
      let payload: NewTransactionInput;
      if (values.type === "INCOME") {
        payload = {
          type: "INCOME",
          amount_cents: amountCents,
          description: cleanDescription,
          date: values.date,
          payment_method: "PIX_DEBIT",
          status: "PAID",
          from_envelope_id: null,
          to_envelope_id: normalizeEnvId(values.toEnvelopeId),
          third_party_id: null,
          bank_id: values.bankId || null,
          to_bank_id: null,
        };
      } else if (values.type === "TRANSFER") {
        if (values.transferMode === "BANKS") {
          const refEnvelopeId = normalizeEnvId(values.fromEnvelopeId);
          payload = {
            type: "TRANSFER",
            amount_cents: amountCents,
            description: cleanDescription,
            date: values.date,
            payment_method: "PIX_DEBIT",
            status: "PAID",
            from_envelope_id: refEnvelopeId,
            to_envelope_id: refEnvelopeId,
            third_party_id: null,
            bank_id: values.bankId || null,
            to_bank_id: values.toBankId || null,
          };
        } else {
          payload = {
            type: "TRANSFER",
            amount_cents: amountCents,
            description: cleanDescription,
            date: values.date,
            payment_method: "PIX_DEBIT",
            status: "PAID",
            from_envelope_id: normalizeEnvId(values.fromEnvelopeId),
            to_envelope_id: normalizeEnvId(values.toEnvelopeId),
            third_party_id: null,
            bank_id: null,
            to_bank_id: null,
          };
        }
      } else {
        const thirdPartyFlag = Boolean(activeThirdParty);
        const defaultStatus =
          thirdPartyFlag || values.paymentMethod === "CREDIT"
            ? "PENDING"
            : "PAID";
        const status = transaction
          ? (values.status ?? transaction.status)
          : defaultStatus;

        payload = {
          type: "EXPENSE",
          amount_cents: amountCents,
          description: cleanDescription,
          date: values.date,
          payment_method: values.paymentMethod,
          status,
          from_envelope_id: thirdPartyFlag
            ? null
            : normalizeEnvId(values.fromEnvelopeId),
          to_envelope_id: null,
          third_party_id: activeThirdParty ? activeThirdParty.id : null,
          bank_id: values.bankId || null,
          to_bank_id: null,
        };
      }

      if (transaction) {
        await updateTransaction(transaction.id, payload);
        onClose();
        toast.success("Movimentação atualizada");
      } else if (
        values.type === "EXPENSE" &&
        values.paymentMethod === "CREDIT" &&
        (values.installments ?? 1) > 1
      ) {
        const count = values.installments ?? 1;
        const installmentPayloads = buildInstallmentTransactions(payload, count);
        await addTransactionsBulk(installmentPayloads);
        onClose();
        toast.success(`${count} parcelas registradas`);
      } else {
        await addTransaction(payload);
        onClose();
        toast.success(
          values.type === "INCOME"
            ? "Recebimento registrado"
            : values.type === "TRANSFER"
              ? "Transferência registrada"
              : "Despesa registrada"
        );
      }
    } catch {
      setServerError("Não foi possível salvar a movimentação.");
      toast.error("Não foi possível salvar a movimentação.");
    } finally {
      submitLockRef.current = false;
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
      <DrawerHeader className="pb-2">
        <div>
          <DrawerTitle>
            {isEditing ? "Editar Movimentação" : "Nova Movimentação"}
          </DrawerTitle>
          <DrawerDescription>
            Registre um gasto, recebimento ou transferência.
          </DrawerDescription>
        </div>
        <DrawerCloseButton onClick={onClose} />
      </DrawerHeader>

      <Tabs
        value={txType}
        onValueChange={(next) => {
          setServerError(null);
          clearErrors();
          const typed = next as TransactionType;
          setValue("type", typed);
          if (typed === "INCOME") {
            setValue("toEnvelopeId", "__FREE__");
          } else if (typed === "TRANSFER") {
            setValue("transferMode", "ENVELOPES");
            setValue("fromEnvelopeId", "__FREE__");
            setValue("toEnvelopeId", envelopes[0]?.id ?? "__FREE__");
            setValue("bankId", "");
            setValue("toBankId", "");
          }
        }}
      >
        <TabsList>
          <TabsTrigger value="EXPENSE">
            <ArrowUpRight size={15} weight="bold" />
            Gasto
          </TabsTrigger>
          <TabsTrigger value="INCOME">
            <ArrowDownLeft size={15} weight="bold" />
            Recebimento
          </TabsTrigger>
          <TabsTrigger value="TRANSFER">
            <ArrowsLeftRight size={15} weight="bold" />
            Transferir
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {/* Value & Date */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-2 flex flex-col gap-1.5">
          <Label htmlFor="tx-amount">Valor (R$)</Label>
          <div className="relative">
            <Input
              ref={amountInputRef}
              id="tx-amount"
              inputMode="decimal"
              placeholder="0,00"
              aria-invalid={Boolean(errors.amount)}
              className="tabular-nums text-lg font-bold pl-11"
              autoFocus
              value={amountInput}
              onChange={(e) =>
                setValue("amount", maskCurrencyInput(e.target.value), {
                  shouldValidate: true,
                })
              }
            />
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm font-semibold text-text-secondary">
              R$
            </span>
          </div>
          {errors.amount ? (
            <p className="text-xs font-medium text-coral-text">
              {errors.amount.message}
            </p>
          ) : (
            amountInput.trim().length > 0 && (
              <span className="text-xs text-text-secondary tabular-nums">
                Interpretado como{" "}
                <strong className="text-primary">
                  {formatCents(parsedCents)}
                </strong>
              </span>
            )
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="tx-date">Data</Label>
          <DatePicker
            id="tx-date"
            value={dateValue}
            onChange={(val) => setValue("date", val, { shouldValidate: true })}
          />
          {errors.date && (
            <p className="text-xs font-medium text-coral-text">
              {errors.date.message}
            </p>
          )}
        </div>
      </div>

      {/* Description */}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="tx-desc">Descrição</Label>
        <Input
          id="tx-desc"
          aria-invalid={Boolean(errors.description)}
          placeholder={
            txType === "INCOME"
              ? "Ex: Salário, Freela, Reembolso..."
              : txType === "TRANSFER"
                ? "Ex: Reserva do mês..."
                : "Ex: Supermercado, Farmácia, Café..."
          }
          {...register("description")}
        />
        {errors.description && (
          <p className="text-xs font-medium text-coral-text">
            {errors.description.message}
          </p>
        )}
      </div>

      {/* EXPENSE controls */}
      {txType === "EXPENSE" && (
        <div className="flex flex-col gap-4 rounded-2xl bg-canvas p-3.5 border border-border-subtle">
          <div className="flex flex-col gap-2">
            <Label>Forma de pagamento</Label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setValue("paymentMethod", "PIX_DEBIT")}
                className={cn(
                  "flex min-h-11 items-center justify-center gap-2 rounded-2xl border px-3 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer",
                  paymentMethod === "PIX_DEBIT"
                    ? "border-primary bg-primary text-white shadow-sm"
                    : "border-border-subtle bg-surface text-primary hover:bg-surface-lavender/60"
                )}
              >
                <PixLogo size={17} weight="duotone" />
                Pix / Débito
              </button>
              <button
                type="button"
                onClick={() => setValue("paymentMethod", "CREDIT")}
                className={cn(
                  "flex min-h-11 items-center justify-center gap-2 rounded-2xl border px-3 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer",
                  paymentMethod === "CREDIT"
                    ? "border-amber-text/30 bg-amber-bg text-amber-text shadow-sm"
                    : "border-border-subtle bg-surface text-primary hover:bg-surface-lavender/60"
                )}
              >
                <CreditCard size={17} weight="duotone" />
                Crédito (A Pagar)
              </button>
            </div>
          </div>

          {isEditing && (
            <div className="flex flex-col gap-1.5">
              <Label>Status</Label>
              <div
                className={cn(
                  "grid gap-2",
                  isThirdParty && paymentMethod === "CREDIT"
                    ? "grid-cols-3"
                    : "grid-cols-2"
                )}
              >
                <button
                  type="button"
                  onClick={() => setValue("status", "PENDING")}
                  className={cn(
                    "flex min-h-10 items-center justify-center rounded-2xl border px-2.5 py-2 text-xs font-semibold transition-all cursor-pointer",
                    statusValue === "PENDING"
                      ? "border-amber-text/30 bg-amber-bg text-amber-text shadow-sm"
                      : "border-border-subtle bg-surface text-primary hover:bg-surface-lavender/60"
                  )}
                >
                  {isThirdParty ? "A Receber" : "Em aberto"}
                </button>
                {isThirdParty && paymentMethod === "CREDIT" && (
                  <button
                    type="button"
                    onClick={() => setValue("status", "RECEIVED")}
                    className={cn(
                      "flex min-h-10 items-center justify-center rounded-2xl border px-2.5 py-2 text-xs font-semibold transition-all cursor-pointer",
                      statusValue === "RECEIVED"
                        ? "border-accent bg-surface-lavender text-primary shadow-sm"
                        : "border-border-subtle bg-surface text-primary hover:bg-surface-lavender/60"
                    )}
                  >
                    Recebido
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setValue("status", "PAID")}
                  className={cn(
                    "flex min-h-10 items-center justify-center rounded-2xl border px-2.5 py-2 text-xs font-semibold transition-all cursor-pointer",
                    statusValue === "PAID"
                      ? "border-sage-text/30 bg-sage-bg text-sage-text shadow-sm"
                      : "border-border-subtle bg-surface text-primary hover:bg-surface-lavender/60"
                  )}
                >
                  {isThirdParty && paymentMethod === "PIX_DEBIT"
                    ? "Reembolsado"
                    : "Pago"}
                </button>
              </div>
            </div>
          )}

          {!isEditing && paymentMethod === "CREDIT" && (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="tx-installments">Parcelas</Label>
                {installments > 1 && parsedCents > 0 && (
                  <span className="text-xs font-medium text-text-secondary tabular-nums">
                    {installments}x de {formatCents(Math.floor(parsedCents / installments))}
                  </span>
                )}
              </div>
              <Select
                id="tx-installments"
                value={String(installments)}
                onChange={(e) =>
                  setValue("installments", Number(e.target.value) || 1)
                }
                options={Array.from({ length: 24 }, (_, idx) => {
                  const n = idx + 1;
                  return {
                    value: String(n),
                    label: n === 1 ? "À vista (1x)" : `${n}x parcelado`,
                  };
                })}
              />
            </div>
          )}

          {/* Third-party selector */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <Label>Para quem é este gasto?</Label>
              <button
                type="button"
                onClick={() => {
                  setPersonError(null);
                  setIsAddingPerson((prev) => !prev);
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-accent cursor-pointer"
              >
                <UserPlus size={14} weight="bold" />
                Nova pessoa
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setValue("isThirdParty", false);
                  setValue("thirdPartyId", "", { shouldValidate: true });
                }}
                className={cn(
                  "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                  !isThirdParty
                    ? "border-primary bg-primary text-white"
                    : "border-border-subtle bg-surface text-primary hover:bg-surface-lavender"
                )}
              >
                <Wallet size={14} weight="duotone" />
                Meu orçamento
              </button>

              {thirdParties.map((person) => {
                const isSelected =
                  isThirdParty && selectedThirdPartyId === person.id;
                return (
                  <button
                    key={person.id}
                    type="button"
                    onClick={() => {
                      setValue("isThirdParty", true);
                      setValue("thirdPartyId", person.id, {
                        shouldValidate: true,
                      });
                    }}
                    className={cn(
                      "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                      isSelected
                        ? "border-mauve-text/30 bg-mauve-bg text-mauve-text"
                        : "border-border-subtle bg-surface text-primary hover:bg-mauve-bg/50"
                    )}
                  >
                    <Users size={14} weight="duotone" />
                    {person.name}
                  </button>
                );
              })}
            </div>

            {errors.thirdPartyId && (
              <p className="text-xs font-medium text-coral-text">
                {errors.thirdPartyId.message}
              </p>
            )}

            {isAddingPerson && (
              <div className="mt-1 flex flex-col gap-1">
                <div className="flex gap-2">
                  <Input
                    placeholder="Nome da pessoa..."
                    value={newPersonName}
                    onChange={(e) => {
                      setPersonError(null);
                      setNewPersonName(e.target.value);
                    }}
                    className="min-h-9 h-9 text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleQuickAddPerson}
                    disabled={!newPersonName.trim()}
                  >
                    <Plus size={14} weight="bold" />
                    Salvar
                  </Button>
                </div>
                {personError && (
                  <p className="text-xs font-medium text-coral-text">
                    {personError}
                  </p>
                )}
              </div>
            )}
          </div>

          {selectedThirdParty ? (
            <div className="rounded-2xl bg-mauve-bg/75 p-3 text-xs text-mauve-text leading-relaxed">
              <strong className="font-semibold">
                Compra para {selectedThirdParty.name}:
              </strong>{" "}
              não abate nenhuma caixinha sua e fica separada em{" "}
              <Badge variant="mauve" className="mx-0.5">
                A Receber
              </Badge>{" "}
              até você confirmar o pagamento.
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <Label htmlFor="tx-envelope">Qual caixinha abater?</Label>
              <RecentEnvelopeChips
                envelopes={recentEnvelopes}
                selectedId={fromEnvelopeId}
                onSelect={(id) => setValue("fromEnvelopeId", id)}
              />
              <Select
                id="tx-envelope"
                value={fromEnvelopeId}
                onChange={(e) => setValue("fromEnvelopeId", e.target.value)}
                options={[
                  {
                    value: "__FREE__",
                    label: `Saldo Livre — ${formatCents(snapshot.freeBalanceCents)}`,
                    icon: (
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-surface-lavender text-primary">
                        <Wallet size={14} weight="duotone" />
                      </span>
                    ),
                  },
                  ...envelopes.map((env): SelectOptionItem => {
                    const style = getEnvelopeColorStyle(env.color);
                    const IconComp = getEnvelopeIcon(env.icon);
                    return {
                      value: env.id,
                      label: `${env.name} — ${formatCents(snapshot.envelopeBalances[env.id] ?? 0)}`,
                      icon: (
                        <span
                          className={cn(
                            "inline-flex h-6 w-6 items-center justify-center rounded-lg",
                            style.bgClass,
                            style.textClass
                          )}
                        >
                          <IconComp size={14} weight="duotone" />
                        </span>
                      ),
                    };
                  }),
                ]}
              />
            </div>
          )}

          {banks.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="tx-bank">
                {paymentMethod === "CREDIT"
                  ? "Banco / cartão (opcional)"
                  : "Banco utilizado (opcional)"}
              </Label>
              <Select
                id="tx-bank"
                value={bankId}
                onChange={(e) => setValue("bankId", e.target.value)}
                options={[
                  { value: "", label: "Não especificar banco" },
                  ...banks.map((bank): SelectOptionItem => ({
                    value: bank.id,
                    label: bank.name,
                    icon: <BankIcon name={bank.name} />,
                  })),
                ]}
              />
            </div>
          )}
        </div>
      )}

      {/* INCOME controls */}
      {txType === "INCOME" && (
        <div className="flex flex-col gap-3 rounded-2xl bg-canvas p-3.5 border border-border-subtle">
          <div className="flex flex-col gap-2">
            <Label htmlFor="income-target">Onde o valor entra?</Label>
            <RecentEnvelopeChips
              envelopes={recentEnvelopes}
              selectedId={toEnvelopeId}
              onSelect={(id) => setValue("toEnvelopeId", id)}
            />
            <Select
              id="income-target"
              value={toEnvelopeId}
              onChange={(e) => setValue("toEnvelopeId", e.target.value)}
              options={[
                {
                  value: "__FREE__",
                  label: "Saldo Livre (“Sala de Espera” — recomendado)",
                  icon: (
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-surface-lavender text-primary">
                      <Wallet size={14} weight="duotone" />
                    </span>
                  ),
                },
                ...envelopes.map((env): SelectOptionItem => {
                  const style = getEnvelopeColorStyle(env.color);
                  const IconComp = getEnvelopeIcon(env.icon);
                  return {
                    value: env.id,
                    label: `Direto para ${env.name}`,
                    icon: (
                      <span
                        className={cn(
                          "inline-flex h-6 w-6 items-center justify-center rounded-lg",
                          style.bgClass,
                          style.textClass
                        )}
                      >
                        <IconComp size={14} weight="duotone" />
                      </span>
                    ),
                  };
                }),
              ]}
            />
          </div>
          {banks.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="income-bank">Banco de destino (opcional)</Label>
              <Select
                id="income-bank"
                value={bankId}
                onChange={(e) => setValue("bankId", e.target.value)}
                options={[
                  { value: "", label: "Não especificar banco" },
                  ...banks.map((bank): SelectOptionItem => ({
                    value: bank.id,
                    label: bank.name,
                    icon: <BankIcon name={bank.name} />,
                  })),
                ]}
              />
            </div>
          )}
        </div>
      )}

      {/* TRANSFER controls */}
      {txType === "TRANSFER" && (
        <div className="flex flex-col gap-3 rounded-2xl bg-canvas p-3.5 border border-border-subtle">
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-surface-lavender/60 p-1">
            <button
              type="button"
              onClick={() => {
                setValue("transferMode", "ENVELOPES");
                clearErrors(["bankId", "toBankId", "toEnvelopeId"]);
              }}
              className={cn(
                "rounded-lg py-1.5 text-xs font-semibold transition-all cursor-pointer",
                transferMode === "ENVELOPES"
                  ? "bg-surface text-primary shadow-xs"
                  : "text-text-secondary hover:text-primary"
              )}
            >
              Entre caixinhas
            </button>
            <button
              type="button"
              onClick={() => {
                setValue("transferMode", "BANKS");
                clearErrors(["bankId", "toBankId", "toEnvelopeId"]);
              }}
              className={cn(
                "rounded-lg py-1.5 text-xs font-semibold transition-all cursor-pointer",
                transferMode === "BANKS"
                  ? "bg-surface text-primary shadow-xs"
                  : "text-text-secondary hover:text-primary"
              )}
            >
              Entre bancos
            </button>
          </div>

          {transferMode === "ENVELOPES" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="transfer-from">Sair de</Label>
                <Select
                  id="transfer-from"
                  value={fromEnvelopeId}
                  onChange={(e) =>
                    setValue("fromEnvelopeId", e.target.value, {
                      shouldValidate: true,
                    })
                  }
                  options={[
                    {
                      value: "__FREE__",
                      label: `Saldo Livre (${formatCents(snapshot.freeBalanceCents)})`,
                      icon: (
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-surface-lavender text-primary">
                          <Wallet size={14} weight="duotone" />
                        </span>
                      ),
                    },
                    ...envelopes.map((env): SelectOptionItem => {
                      const style = getEnvelopeColorStyle(env.color);
                      const IconComp = getEnvelopeIcon(env.icon);
                      return {
                        value: env.id,
                        label: `${env.name} (${formatCents(snapshot.envelopeBalances[env.id] ?? 0)})`,
                        icon: (
                          <span
                            className={cn(
                              "inline-flex h-6 w-6 items-center justify-center rounded-lg",
                              style.bgClass,
                              style.textClass
                            )}
                          >
                            <IconComp size={14} weight="duotone" />
                          </span>
                        ),
                      };
                    }),
                  ]}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="transfer-to">Ir para</Label>
                <Select
                  id="transfer-to"
                  value={toEnvelopeId}
                  onChange={(e) =>
                    setValue("toEnvelopeId", e.target.value, {
                      shouldValidate: true,
                    })
                  }
                  options={[
                    {
                      value: "__FREE__",
                      label: `Saldo Livre (${formatCents(snapshot.freeBalanceCents)})`,
                      icon: (
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-surface-lavender text-primary">
                          <Wallet size={14} weight="duotone" />
                        </span>
                      ),
                    },
                    ...envelopes.map((env): SelectOptionItem => {
                      const style = getEnvelopeColorStyle(env.color);
                      const IconComp = getEnvelopeIcon(env.icon);
                      return {
                        value: env.id,
                        label: `${env.name} (${formatCents(snapshot.envelopeBalances[env.id] ?? 0)})`,
                        icon: (
                          <span
                            className={cn(
                              "inline-flex h-6 w-6 items-center justify-center rounded-lg",
                              style.bgClass,
                              style.textClass
                            )}
                          >
                            <IconComp size={14} weight="duotone" />
                          </span>
                        ),
                      };
                    }),
                  ]}
                />
              </div>
              {errors.toEnvelopeId && (
                <p className="sm:col-span-2 text-xs font-medium text-coral-text">
                  {errors.toEnvelopeId.message}
                </p>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="transfer-bank-from">Banco de origem</Label>
                  <Select
                    id="transfer-bank-from"
                    value={bankId}
                    onChange={(e) =>
                      setValue("bankId", e.target.value, {
                        shouldValidate: true,
                      })
                    }
                    options={[
                      { value: "", label: "Selecione o banco" },
                      ...banks.map((bank): SelectOptionItem => ({
                        value: bank.id,
                        label: bank.name,
                        icon: <BankIcon name={bank.name} />,
                      })),
                    ]}
                  />
                  {errors.bankId && (
                    <p className="text-xs font-medium text-coral-text">
                      {errors.bankId.message}
                    </p>
                  )}
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="transfer-bank-to">Banco de destino</Label>
                  <Select
                    id="transfer-bank-to"
                    value={toBankId}
                    onChange={(e) =>
                      setValue("toBankId", e.target.value, {
                        shouldValidate: true,
                      })
                    }
                    options={[
                      { value: "", label: "Selecione o banco" },
                      ...banks.map((bank): SelectOptionItem => ({
                        value: bank.id,
                        label: bank.name,
                        icon: <BankIcon name={bank.name} />,
                      })),
                    ]}
                  />
                  {errors.toBankId && (
                    <p className="text-xs font-medium text-coral-text">
                      {errors.toBankId.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="transfer-bank-envelope">
                    Caixinha (referência)
                  </Label>
                  <span className="text-[11px] text-text-secondary">
                    Saldo não altera
                  </span>
                </div>
                <Select
                  id="transfer-bank-envelope"
                  value={fromEnvelopeId}
                  onChange={(e) =>
                    setValue("fromEnvelopeId", e.target.value, {
                      shouldValidate: true,
                    })
                  }
                  options={[
                    {
                      value: "__FREE__",
                      label: `Saldo Livre (${formatCents(snapshot.freeBalanceCents)})`,
                      icon: (
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-surface-lavender text-primary">
                          <Wallet size={14} weight="duotone" />
                        </span>
                      ),
                    },
                    ...envelopes.map((env): SelectOptionItem => {
                      const style = getEnvelopeColorStyle(env.color);
                      const IconComp = getEnvelopeIcon(env.icon);
                      return {
                        value: env.id,
                        label: `${env.name} (${formatCents(snapshot.envelopeBalances[env.id] ?? 0)})`,
                        icon: (
                          <span
                            className={cn(
                              "inline-flex h-6 w-6 items-center justify-center rounded-lg",
                              style.bgClass,
                              style.textClass
                            )}
                          >
                            <IconComp size={14} weight="duotone" />
                          </span>
                        ),
                      };
                    }),
                  ]}
                />
              </div>
            </div>
          )}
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

      <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
        <Button type="button" variant="ghost" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting
            ? "Salvando..."
            : isEditing
              ? "Salvar alterações"
              : "Salvar movimentação"}
        </Button>
      </div>
    </form>
  );
}

function RecentEnvelopeChips({
  envelopes,
  selectedId,
  onSelect,
}: {
  envelopes: ReturnType<typeof useBefinData>["envelopes"];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  if (envelopes.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-[11px] font-medium text-text-secondary">
        Recentes:
      </span>
      {envelopes.map((env) => {
        const style = getEnvelopeColorStyle(env.color);
        const IconComp = getEnvelopeIcon(env.icon);
        const isSelected = selectedId === env.id;
        return (
          <button
            key={env.id}
            type="button"
            onClick={() => onSelect(env.id)}
            className={cn(
              "inline-flex min-h-8 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer",
              isSelected
                ? "border-primary bg-primary text-white"
                : "border-border-subtle bg-surface text-primary hover:bg-surface-lavender",
            )}
          >
            <span
              className={cn(
                "inline-flex h-4 w-4 items-center justify-center rounded-full",
                isSelected ? "bg-white/20 text-white" : `${style.bgClass} ${style.textClass}`,
              )}
            >
              <IconComp size={11} weight="duotone" />
            </span>
            <span className="truncate max-w-28">{env.name}</span>
          </button>
        );
      })}
    </div>
  );
}
