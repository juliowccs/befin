"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Suspense } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight,
  Bank,
  CheckCircle,
  Copy,
  CreditCard,
  Eye,
  Funnel,
  MagnifyingGlass,
  Users,
  Wallet,
  WhatsappLogo,
  X,
} from "@phosphor-icons/react";
import { BefinMascot } from "@/components/brand/befin-mascot";
import { TransactionRow } from "@/components/transactions/transaction-row";
import { DateRangeFilter } from "@/components/transactions/date-range-filter";
import { PriceRangeFilter } from "@/components/transactions/price-range-filter";
import { BankIcon } from "@/lib/bank-icons";

const NewTransactionDialog = dynamic(
  () =>
    import("@/components/transactions/new-transaction-dialog").then(
      (m) => m.NewTransactionDialog
    ),
  { ssr: false }
);
const TransactionDetailDrawer = dynamic(
  () =>
    import("@/components/transactions/transaction-detail-drawer").then(
      (m) => m.TransactionDetailDrawer
    ),
  { ssr: false }
);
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
import { MultiSelect, type MultiSelectOption } from "@/components/ui/multi-select";
import { Select, type SelectOptionItem } from "@/components/ui/select";
import { getEnvelopeColorStyle, getEnvelopeIcon } from "@/lib/envelope-styles";
import { cn } from "@/lib/utils";
import { useBefinData } from "@/hooks/use-befin-data";
import { usePrivacyMode } from "@/hooks/use-privacy-mode";
import {
  assignBankToTransactionsInDb,
  deleteTransaction,
  restoreTransaction,
  settleTransactionsInDb,
} from "@/lib/db";
import { showUndoDeleteToast } from "@/lib/undo-toast";
import {
  isTransactionMissingBank,
  type PaymentMethod,
  type TransactionRecord,
  type TransactionStatus,
  type TransactionType,
} from "@/lib/ledger";
import {
  buildWhatsAppShareUrl,
  formatThirdPartyBillingMessage,
} from "@/lib/whatsapp-billing";
import { matchesPriceRange } from "@/lib/money";
import { editorialSpring } from "@/lib/motion";

function ExtratoSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <div className="space-y-2">
        <div className="h-8 w-56 animate-pulse rounded-xl bg-surface" />
        <div className="h-4 w-72 max-w-full animate-pulse rounded-lg bg-surface" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
        <div className="h-40 animate-pulse rounded-3xl bg-surface" />
        <div className="h-40 animate-pulse rounded-3xl bg-surface" />
      </div>
      <div className="h-96 animate-pulse rounded-3xl bg-surface" />
    </div>
  );
}

export default function ExtratoPage() {
  return (
    <Suspense fallback={<ExtratoSkeleton />}>
      <ExtratoContent />
    </Suspense>
  );
}

function resolveBankFilterFromParam(param: string | null): string[] {
  if (param === "NONE") return ["__NONE__"];
  if (param) return [param];
  return [];
}

function ExtratoContent() {
  const searchParams = useSearchParams();
  const initialStatusParam = searchParams.get("status");
  const bankParam = searchParams.get("bank");
  const initialStatus: TransactionStatus[] =
    initialStatusParam === "PENDING" ||
    initialStatusParam === "RECEIVED" ||
    initialStatusParam === "PAID"
      ? [initialStatusParam]
      : [];

  const { isLoading, banks, envelopes, thirdParties, transactions, snapshot } =
    useBefinData();
  const { formatPrivateCents } = usePrivacyMode();

  const [searchQuery, setSearchQuery] = React.useState("");
  const [minPrice, setMinPrice] = React.useState("");
  const [maxPrice, setMaxPrice] = React.useState("");
  const [typeFilter, setTypeFilter] = React.useState<TransactionType[]>([]);
  const [statusFilter, setStatusFilter] =
    React.useState<TransactionStatus[]>(initialStatus);
  const [paymentMethodFilter, setPaymentMethodFilter] =
    React.useState<PaymentMethod[]>([]);
  const [envelopeFilter, setEnvelopeFilter] = React.useState<string[]>([]);
  const [bankFilter, setBankFilter] = React.useState<string[]>(() =>
    resolveBankFilterFromParam(bankParam)
  );
  const [thirdPartyFilter, setThirdPartyFilter] = React.useState<string>("ALL");
  const [startDate, setStartDate] = React.useState<string>("");
  const [endDate, setEndDate] = React.useState<string>("");

  const prevBankParamRef = React.useRef<string | null>(bankParam);
  React.useEffect(() => {
    if (prevBankParamRef.current !== bankParam) {
      prevBankParamRef.current = bankParam;
      setBankFilter(resolveBankFilterFromParam(bankParam));
    }
  }, [bankParam]);

  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(
    () => new Set()
  );
  const [anchorIndex, setAnchorIndex] = React.useState<number | null>(null);
  const [isSettling, setIsSettling] = React.useState(false);
  const [bulkBankId, setBulkBankId] = React.useState<string>("");
  const [isAssigningBank, setIsAssigningBank] = React.useState(false);
  const [editingTransaction, setEditingTransaction] = React.useState<
    import("@/lib/ledger").TransactionRecord | null
  >(null);
  const [editSessionKey, setEditSessionKey] = React.useState(0);
  const [detailIds, setDetailIds] = React.useState<string[]>([]);
  const [isDetailOpen, setIsDetailOpen] = React.useState(false);

  const filterKey = React.useMemo(
    () =>
      JSON.stringify([
        searchQuery,
        minPrice,
        maxPrice,
        typeFilter,
        statusFilter,
        paymentMethodFilter,
        envelopeFilter,
        bankFilter,
        thirdPartyFilter,
        startDate,
        endDate,
      ]),
    [
      searchQuery,
      minPrice,
      maxPrice,
      typeFilter,
      statusFilter,
      paymentMethodFilter,
      envelopeFilter,
      bankFilter,
      thirdPartyFilter,
      startDate,
      endDate,
    ]
  );
  const [pagination, setPagination] = React.useState<{
    key: string;
    count: number;
  }>({ key: filterKey, count: 40 });
  const visibleCount = pagination.key === filterKey ? pagination.count : 40;

  const envelopesById = React.useMemo(
    () => Object.fromEntries(envelopes.map((env) => [env.id, env])),
    [envelopes]
  );

  const banksById = React.useMemo(
    () => Object.fromEntries(banks.map((b) => [b.id, b])),
    [banks]
  );

  const activeBankIds = React.useMemo(
    () => new Set(banks.map((b) => b.id)),
    [banks]
  );

  const thirdPartiesById = React.useMemo(
    () => Object.fromEntries(thirdParties.map((tp) => [tp.id, tp])),
    [thirdParties]
  );

  const transactionsById = React.useMemo(
    () => Object.fromEntries(transactions.map((tx) => [tx.id, tx])),
    [transactions]
  );

  const detailTransactions = React.useMemo(
    () =>
      detailIds
        .map((id) => transactionsById[id])
        .filter((tx): tx is TransactionRecord => Boolean(tx)),
    [detailIds, transactionsById]
  );

  const userPendingCreditTxs = React.useMemo(
    () =>
      transactions.filter(
        (tx) =>
          tx.type === "EXPENSE" &&
          tx.third_party_id == null &&
          tx.payment_method === "CREDIT" &&
          tx.status === "PENDING"
      ),
    [transactions]
  );

  const thirdPartyPendingGroups = React.useMemo(() => {
    const groups = new Map<
      string,
      {
        name: string;
        totalCents: number;
        txIds: string[];
        txs: TransactionRecord[];
      }
    >();

    for (const tx of transactions) {
      if (
        tx.type === "EXPENSE" &&
        tx.third_party_id != null &&
        tx.status === "PENDING"
      ) {
        const tp = thirdPartiesById[tx.third_party_id];
        const current = groups.get(tx.third_party_id) ?? {
          name: tp?.name ?? "Terceiro",
          totalCents: 0,
          txIds: [],
          txs: [],
        };
        current.totalCents += tx.amount_cents;
        current.txIds.push(tx.id);
        current.txs.push(tx);
        groups.set(tx.third_party_id, current);
      }
    }

    return Array.from(groups.entries()).map(([id, data]) => ({ id, ...data }));
  }, [transactions, thirdPartiesById]);

  const thirdPartyReceivedGroups = React.useMemo(() => {
    const groups = new Map<
      string,
      {
        name: string;
        totalCents: number;
        txIds: string[];
      }
    >();

    for (const tx of transactions) {
      if (
        tx.type === "EXPENSE" &&
        tx.third_party_id != null &&
        tx.payment_method === "CREDIT" &&
        tx.status === "RECEIVED"
      ) {
        const tp = thirdPartiesById[tx.third_party_id];
        const current = groups.get(tx.third_party_id) ?? {
          name: tp?.name ?? "Terceiro",
          totalCents: 0,
          txIds: [],
        };
        current.totalCents += tx.amount_cents;
        current.txIds.push(tx.id);
        groups.set(tx.third_party_id, current);
      }
    }

    return Array.from(groups.entries()).map(([id, data]) => ({ id, ...data }));
  }, [transactions, thirdPartiesById]);

  const filteredTransactions = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (q && !tx.description.toLowerCase().includes(q)) return false;
      if (!matchesPriceRange(tx.amount_cents, minPrice, maxPrice)) return false;
      if (typeFilter.length > 0 && !typeFilter.includes(tx.type)) return false;
      if (statusFilter.length > 0 && !statusFilter.includes(tx.status))
        return false;
      if (
        paymentMethodFilter.length > 0 &&
        !paymentMethodFilter.includes(tx.payment_method)
      )
        return false;
      if (startDate && tx.date < startDate) return false;
      if (endDate && tx.date > endDate) return false;

      if (envelopeFilter.length > 0) {
        const matchesFree =
          envelopeFilter.includes("__FREE__") &&
          tx.third_party_id == null &&
          (tx.from_envelope_id == null || tx.to_envelope_id == null);
        const matchesEnvelope =
          (tx.from_envelope_id != null &&
            envelopeFilter.includes(tx.from_envelope_id)) ||
          (tx.to_envelope_id != null &&
            envelopeFilter.includes(tx.to_envelope_id));
        if (!matchesFree && !matchesEnvelope) {
          return false;
        }
      }

      if (bankFilter.length > 0) {
        const matchesNone =
          bankFilter.includes("__NONE__") &&
          isTransactionMissingBank(tx, activeBankIds);
        const matchesBank =
          (tx.bank_id != null && bankFilter.includes(tx.bank_id)) ||
          (tx.to_bank_id != null && bankFilter.includes(tx.to_bank_id));
        if (!matchesNone && !matchesBank) {
          return false;
        }
      }

      if (thirdPartyFilter === "__OWN__") {
        if (tx.third_party_id != null) return false;
      } else if (thirdPartyFilter !== "ALL") {
        if (tx.third_party_id !== thirdPartyFilter) return false;
      }

      return true;
    });
  }, [
    transactions,
    searchQuery,
    minPrice,
    maxPrice,
    typeFilter,
    statusFilter,
    paymentMethodFilter,
    envelopeFilter,
    bankFilter,
    activeBankIds,
    thirdPartyFilter,
    startDate,
    endDate,
  ]);

  const toggleRangeOrItem = (
    index: number,
    tx: TransactionRecord,
    opts: { shiftKey: boolean; ctrlOrMetaKey: boolean; fromCheckbox?: boolean }
  ) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (opts.shiftKey && anchorIndex !== null) {
        const start = Math.min(anchorIndex, index);
        const end = Math.max(anchorIndex, index);
        for (let i = start; i <= end; i += 1) {
          const item = filteredTransactions[i];
          if (item) next.add(item.id);
        }
        return next;
      }

      if (opts.fromCheckbox || opts.ctrlOrMetaKey || prev.size > 0) {
        if (next.has(tx.id)) {
          next.delete(tx.id);
        } else {
          next.add(tx.id);
        }
        return next;
      }

      // Plain click when nothing was selected yet: start selection on that item
      next.add(tx.id);
      return next;
    });
    setAnchorIndex(index);
  };

  const selectedTransactions = React.useMemo(
    () => filteredTransactions.filter((tx) => selectedIds.has(tx.id)),
    [filteredTransactions, selectedIds]
  );

  const selectedActionableIds = React.useMemo(
    () =>
      selectedTransactions
        .filter((tx) => tx.status === "PENDING" || tx.status === "RECEIVED")
        .map((tx) => tx.id),
    [selectedTransactions]
  );

  const selectedTotalCents = React.useMemo(
    () =>
      selectedTransactions.reduce((sum, tx) => sum + tx.amount_cents, 0),
    [selectedTransactions]
  );

  const settleLockRef = React.useRef(false);

  const handleSettleIds = async (
    ids: string[],
    options?: { bankId?: string | null }
  ) => {
    if (ids.length === 0 || settleLockRef.current) return;
    settleLockRef.current = true;
    setIsSettling(true);
    try {
      await settleTransactionsInDb(ids, options);
      setSelectedIds(new Set());
      setAnchorIndex(null);
      toast.success(
        ids.length === 1
          ? "Status atualizado"
          : `${ids.length} lançamentos atualizados`
      );
    } catch {
      toast.error("Não foi possível quitar os lançamentos.");
    } finally {
      settleLockRef.current = false;
      setIsSettling(false);
    }
  };

  const handleBulkAssignBank = async () => {
    if (!bulkBankId || selectedTransactions.length === 0 || isAssigningBank) {
      return;
    }
    setIsAssigningBank(true);
    try {
      const updated = await assignBankToTransactionsInDb(
        selectedTransactions.map((tx) => tx.id),
        bulkBankId
      );
      if (updated > 0) {
        toast.success(
          updated === 1
            ? "Banco aplicado a 1 lançamento"
            : `Banco aplicado a ${updated} lançamentos`
        );
      } else {
        toast.info("Nenhum lançamento elegível foi alterado");
      }
      setSelectedIds(new Set());
      setAnchorIndex(null);
      setBulkBankId("");
    } catch {
      toast.error("Não foi possível aplicar o banco aos lançamentos.");
    } finally {
      setIsAssigningBank(false);
    }
  };

  const handleDeleteTransaction = async (item: TransactionRecord) => {
    try {
      await deleteTransaction(item.id);
      showUndoDeleteToast({
        message: "Movimentação excluída",
        restoreMessage: "Movimentação restaurada",
        onUndo: () => restoreTransaction(item.id),
      });
    } catch {
      toast.error("Não foi possível excluir a movimentação.");
    }
  };

  const loadMoreRef = React.useRef<HTMLDivElement | null>(null);
  const hasMore = visibleCount < filteredTransactions.length;

  React.useEffect(() => {
    if (!hasMore) return;
    const el = loadMoreRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setPagination((prev) => ({
            key: filterKey,
            count: (prev.key === filterKey ? prev.count : 40) + 40,
          }));
        }
      },
      { rootMargin: "300px" }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, filterKey]);

  const hasActiveFilters =
    searchQuery.trim() !== "" ||
    minPrice.trim() !== "" ||
    maxPrice.trim() !== "" ||
    typeFilter.length > 0 ||
    statusFilter.length > 0 ||
    paymentMethodFilter.length > 0 ||
    envelopeFilter.length > 0 ||
    bankFilter.length > 0 ||
    thirdPartyFilter !== "ALL" ||
    startDate !== "" ||
    endDate !== "";

  if (isLoading) {
    return <ExtratoSkeleton />;
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-primary">
          Extrato &amp; Fatura Aberta
        </h1>
        <p className="text-sm text-text-secondary">
          Audite lançamentos, filtre por pessoa ou caixinha e quite faturas em
          lote.
        </p>
      </div>

      {/* Open Invoice Panel (Ela vs Terceiros) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
        <Card className="border-amber-text/15 bg-amber-bg/40">
          <CardHeader className="pb-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <CardDescription className="text-amber-text/90 font-semibold">
                  Meus Gastos no Crédito (A Pagar)
                </CardDescription>
                <CardTitle className="mt-1 text-2xl text-amber-text tabular-nums">
                  {formatPrivateCents(snapshot.creditPayableCents)}
                </CardTitle>
              </div>
              {userPendingCreditTxs.length === 0 ? (
                <BefinMascot pose="sleeping" mood="calm" size="xs" className="-my-1" />
              ) : (
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-bg text-amber-text">
                  <CreditCard size={20} weight="duotone" />
                </span>
              )}
            </div>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-amber-text/90">
              {userPendingCreditTxs.length === 0
                ? "Tudo quitado no seu cartão."
                : `${userPendingCreditTxs.length} compra(s) aguardando pagamento da fatura`}
            </span>
            <Button
              size="sm"
              variant="amber"
              disabled={userPendingCreditTxs.length === 0 || isSettling}
              onClick={() =>
                void handleSettleIds(userPendingCreditTxs.map((tx) => tx.id))
              }
            >
              <CheckCircle size={15} weight="bold" />
              Pagar tudo
            </Button>
          </CardContent>
        </Card>

        <Card className="border-mauve-text/15 bg-mauve-bg/40">
          <CardHeader className="pb-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <CardDescription className="text-mauve-text/90 font-semibold">
                  Gastos de Terceiros (A Receber)
                </CardDescription>
                <CardTitle className="mt-1 text-2xl text-mauve-text tabular-nums">
                  {formatPrivateCents(snapshot.thirdPartyReceivableCents)}
                </CardTitle>
              </div>
              <div className="flex flex-col items-end gap-2">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-mauve-bg text-mauve-text">
                  <Users size={20} weight="duotone" />
                </span>
                <Link
                  href="/terceiros"
                  className="inline-flex items-center gap-1 text-xs font-bold text-mauve-text hover:underline cursor-pointer"
                >
                  Ver detalhes
                  <ArrowRight size={13} weight="bold" />
                </Link>
              </div>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {thirdPartyPendingGroups.length === 0 ? (
              <span className="text-xs text-mauve-text/85">
                Nenhum valor pendente de terceiros.
              </span>
            ) : (
              thirdPartyPendingGroups.map((group) => {
                const handleCopyBilling = async () => {
                  const message = formatThirdPartyBillingMessage(group.txs);
                  if (!message) return;
                  try {
                    await navigator.clipboard.writeText(message);
                    toast.success("Cobrança copiada!");
                  } catch {
                    toast.error("Não foi possível copiar a cobrança.");
                  }
                };

                const handleOpenWhatsApp = () => {
                  const message = formatThirdPartyBillingMessage(group.txs);
                  if (!message) return;
                  window.open(
                    buildWhatsAppShareUrl(message),
                    "_blank",
                    "noopener,noreferrer",
                  );
                };

                return (
                  <div
                    key={group.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-surface/80 px-3 py-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Link
                        href={`/terceiros/${group.id}`}
                        className="truncate text-xs font-semibold text-primary hover:underline cursor-pointer"
                      >
                        {group.name}
                      </Link>
                      <Badge variant="mauve" className="tabular-nums">
                        {formatPrivateCents(group.totalCents)}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void handleCopyBilling()}
                        aria-label={`Copiar cobrança de ${group.name}`}
                      >
                        <Copy size={14} weight="bold" />
                        Copiar cobrança
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="outline"
                        onClick={handleOpenWhatsApp}
                        aria-label={`Enviar cobrança de ${group.name} no WhatsApp`}
                        title="Abrir no WhatsApp"
                      >
                        <WhatsappLogo size={15} weight="duotone" />
                      </Button>
                      <Button
                        size="sm"
                        variant="mauve"
                        disabled={isSettling}
                        onClick={() => void handleSettleIds(group.txIds)}
                      >
                        Marcar recebido
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
            {thirdPartyReceivedGroups.length > 0 && (
              <div className="mt-2 flex flex-col gap-2 border-t border-mauve-text/15 pt-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-primary">
                    Recebidos — Aguardando fatura (
                    <span className="tabular-nums">
                      {formatPrivateCents(snapshot.thirdPartyReceivedCents)}
                    </span>
                    )
                  </span>
                  {thirdPartyReceivedGroups.length > 1 && (
                    <Button
                      size="sm"
                      variant="sage"
                      disabled={isSettling}
                      onClick={() =>
                        void handleSettleIds(
                          thirdPartyReceivedGroups.flatMap((g) => g.txIds)
                        )
                      }
                    >
                      <CheckCircle size={14} weight="bold" />
                      Quitar todas
                    </Button>
                  )}
                </div>
                {thirdPartyReceivedGroups.map((group) => (
                  <div
                    key={`received-${group.id}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-surface/80 px-3 py-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="truncate text-xs font-semibold text-primary">
                        {group.name}
                      </span>
                      <Badge variant="lavender" className="tabular-nums">
                        {formatPrivateCents(group.totalCents)}
                      </Badge>
                    </div>
                    <Button
                      size="sm"
                      variant="sage"
                      disabled={isSettling}
                      onClick={() => void handleSettleIds(group.txIds)}
                    >
                      <CheckCircle size={14} weight="bold" />
                      Quitar fatura
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4 sm:p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-text-secondary">
              <Funnel size={14} weight="bold" />
              Filtros do extrato
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setMinPrice("");
                  setMaxPrice("");
                  setTypeFilter([]);
                  setStatusFilter([]);
                  setPaymentMethodFilter([]);
                  setEnvelopeFilter([]);
                  setBankFilter([]);
                  setThirdPartyFilter("ALL");
                  setStartDate("");
                  setEndDate("");
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-accent cursor-pointer"
              >
                <X size={13} weight="bold" />
                Limpar filtros
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            <div className="relative lg:col-span-2">
              <MagnifyingGlass
                size={16}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-text-secondary"
              />
              <Input
                placeholder="Buscar por descrição..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>

            <MultiSelect
              aria-label="Filtrar por tipo"
              placeholder="Todos os tipos"
              values={typeFilter}
              onChange={(vals) => setTypeFilter(vals as TransactionType[])}
              options={[
                { value: "EXPENSE", label: "Gastos" },
                { value: "INCOME", label: "Receitas" },
                { value: "TRANSFER", label: "Transferências" },
              ]}
            />

            <MultiSelect
              aria-label="Filtrar por status"
              placeholder="Todos os status"
              values={statusFilter}
              onChange={(vals) => setStatusFilter(vals as TransactionStatus[])}
              options={[
                { value: "PENDING", label: "Em aberto" },
                { value: "RECEIVED", label: "Recebidos (Aguardando fatura)" },
                { value: "PAID", label: "Pagos" },
              ]}
            />

            <MultiSelect
              aria-label="Filtrar por forma de pagamento"
              placeholder="Todas as formas"
              values={paymentMethodFilter}
              onChange={(vals) =>
                setPaymentMethodFilter(vals as PaymentMethod[])
              }
              options={[
                { value: "PIX_DEBIT", label: "Pix / Débito" },
                { value: "CREDIT", label: "Crédito" },
              ]}
            />

            <MultiSelect
              aria-label="Filtrar por caixinha"
              placeholder="Todas as caixinhas"
              values={envelopeFilter}
              onChange={setEnvelopeFilter}
              options={[
                {
                  value: "__FREE__",
                  label: "Saldo Livre",
                  icon: (
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-surface-lavender text-primary">
                      <Wallet size={14} weight="duotone" />
                    </span>
                  ),
                },
                ...envelopes.map((env): MultiSelectOption => {
                  const style = getEnvelopeColorStyle(env.color);
                  const IconComp = getEnvelopeIcon(env.icon);
                  return {
                    value: env.id,
                    label: env.name,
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

          <div className="flex flex-col sm:flex-row sm:items-start gap-2.5 flex-wrap">
            <DateRangeFilter
              startDate={startDate}
              endDate={endDate}
              onChange={(nextStart, nextEnd) => {
                setStartDate(nextStart);
                setEndDate(nextEnd);
              }}
              className="flex-1 min-w-[220px] max-w-md"
            />
            <PriceRangeFilter
              minPrice={minPrice}
              maxPrice={maxPrice}
              onChange={(nextMin, nextMax) => {
                setMinPrice(nextMin);
                setMaxPrice(nextMax);
              }}
              className="flex-1 min-w-[220px] max-w-md"
            />
            {banks.length > 0 && (
              <div className="flex-1 min-w-[200px] sm:max-w-xs">
                <MultiSelect
                  aria-label="Filtrar por banco"
                  placeholder="Todos os bancos"
                  values={bankFilter}
                  onChange={setBankFilter}
                  options={[
                    {
                      value: "__NONE__",
                      label: "Sem banco",
                      icon: (
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-amber-bg text-amber-text">
                          <Bank size={14} weight="duotone" />
                        </span>
                      ),
                    },
                    ...banks.map(
                      (bank): MultiSelectOption => ({
                        value: bank.id,
                        label: bank.name,
                        icon: <BankIcon name={bank.name} />,
                      })
                    ),
                  ]}
                />
              </div>
            )}
          </div>

          {thirdParties.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-xs font-medium text-text-secondary">
                Pessoa:
              </span>
              <button
                type="button"
                aria-pressed={thirdPartyFilter === "ALL"}
                onClick={() => setThirdPartyFilter("ALL")}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  thirdPartyFilter === "ALL"
                    ? "bg-primary text-white"
                    : "bg-surface-lavender text-primary hover:bg-surface-lavender-strong"
                }`}
              >
                Todos
              </button>
              <button
                type="button"
                aria-pressed={thirdPartyFilter === "__OWN__"}
                onClick={() => setThirdPartyFilter("__OWN__")}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  thirdPartyFilter === "__OWN__"
                    ? "bg-primary text-white"
                    : "bg-surface-lavender text-primary hover:bg-surface-lavender-strong"
                }`}
              >
                Meu orçamento
              </button>
              {thirdParties.map((person) => (
                <button
                  key={person.id}
                  type="button"
                  aria-pressed={thirdPartyFilter === person.id}
                  onClick={() => setThirdPartyFilter(person.id)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                    thirdPartyFilter === person.id
                      ? "bg-mauve-bg text-mauve-text ring-1 ring-mauve-text/30"
                      : "bg-surface-lavender text-primary hover:bg-mauve-bg/60"
                  }`}
                >
                  {person.name}
                </button>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Multi-select helper bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <p className="text-xs text-text-secondary">
          {filteredTransactions.length} lançamento(s) encontrado(s).{" "}
          <span className="hidden sm:inline">
            Use <kbd className="rounded bg-surface-lavender px-1.5 py-0.5 font-mono text-[11px]">Ctrl+Clique</kbd> ou{" "}
            <kbd className="rounded bg-surface-lavender px-1.5 py-0.5 font-mono text-[11px]">Shift+Clique</kbd> para seleção múltipla.
          </span>
        </p>

        {filteredTransactions.some((tx) => tx.status !== "PAID") && (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              const actionableIds = filteredTransactions
                .filter((tx) => tx.status !== "PAID")
                .map((tx) => tx.id);
              setSelectedIds(new Set(actionableIds));
            }}
          >
            Selecionar pendentes visíveis
          </Button>
        )}
      </div>

      {/* Transactions List */}
      {filteredTransactions.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-10 text-center text-sm text-text-secondary">
            <BefinMascot pose="detective" mood="curious" size="md" />
            <p>Nenhuma transação corresponde aos filtros selecionados.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-2.5">
          <AnimatePresence initial={false} mode="popLayout">
            {filteredTransactions.slice(0, visibleCount).map((tx, idx) => (
              <TransactionRow
                key={tx.id}
                transaction={tx}
                envelopesById={envelopesById}
                thirdPartiesById={thirdPartiesById}
                banksById={banksById}
                selectable
                onEdit={(item) => {
                  setEditingTransaction(item);
                  setEditSessionKey((k) => k + 1);
                }}
                selected={selectedIds.has(tx.id)}
                onRowClick={(item, event) => {
                  if (
                    selectedIds.size === 0 &&
                    !event.shiftKey &&
                    !event.ctrlKey &&
                    !event.metaKey
                  ) {
                    setDetailIds([item.id]);
                    setIsDetailOpen(true);
                    return;
                  }
                  toggleRangeOrItem(idx, item, {
                    shiftKey: event.shiftKey,
                    ctrlOrMetaKey: event.ctrlKey || event.metaKey,
                  });
                }}
                onCheckboxToggle={(item, shiftKey) =>
                  toggleRangeOrItem(idx, item, {
                    shiftKey,
                    ctrlOrMetaKey: true,
                    fromCheckbox: true,
                  })
                }
                onDelete={(item) => void handleDeleteTransaction(item)}
              />
            ))}
          </AnimatePresence>
          {visibleCount < filteredTransactions.length && (
            <div ref={loadMoreRef} className="h-4" aria-hidden="true" />
          )}
        </div>
      )}

      {/* Floating Multi-select Action Bar */}
      <AnimatePresence>
        {selectedIds.size > 0 && (
          <div className="pointer-events-none fixed bottom-22 inset-x-0 z-40 px-4">
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.96 }}
              transition={editorialSpring}
              className="pointer-events-auto mx-auto w-full max-w-2xl rounded-3xl border border-accent-soft bg-primary p-3.5 text-white shadow-editorial-lg"
            >
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-col">
                    <span className="text-xs font-medium text-accent-soft">
                      {selectedIds.size} item(ns) selecionado(s)
                    </span>
                    <span className="font-display text-base font-bold tabular-nums">
                      Total: {formatPrivateCents(selectedTotalCents)}
                    </span>
                  </div>

                  <Button
                    size="sm"
                    variant="ghost"
                    className="sm:hidden text-white hover:bg-white/10 hover:text-white"
                    onClick={() => {
                      setSelectedIds(new Set());
                      setAnchorIndex(null);
                    }}
                  >
                    Limpar
                  </Button>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="hidden sm:inline-flex text-white hover:bg-white/10 hover:text-white"
                    onClick={() => {
                      setSelectedIds(new Set());
                      setAnchorIndex(null);
                    }}
                  >
                    Limpar
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    className="flex-1 sm:flex-initial"
                    onClick={() => {
                      setDetailIds(selectedTransactions.map((tx) => tx.id));
                      setIsDetailOpen(true);
                    }}
                  >
                    <Eye size={15} weight="bold" />
                    Ver detalhes
                  </Button>
                  <Button
                    size="sm"
                    variant="sage"
                    className="flex-1 sm:flex-initial"
                    disabled={selectedActionableIds.length === 0 || isSettling}
                    onClick={() => void handleSettleIds(selectedActionableIds)}
                  >
                    <CheckCircle size={15} weight="bold" />
                    {selectedActionableIds.length > 0 ? (
                      <>
                        <span className="sm:hidden">
                          Quitar ({selectedActionableIds.length})
                        </span>
                        <span className="hidden sm:inline">
                          Avançar / Quitar ({selectedActionableIds.length})
                        </span>
                      </>
                    ) : (
                      "Nenhuma pendente"
                    )}
                  </Button>
                </div>
              </div>

              {banks.length > 0 && (
                <div className="mt-2.5 flex flex-col gap-2 border-t border-white/15 pt-2.5 sm:flex-row sm:items-center">
                  <span className="text-xs font-medium text-accent-soft shrink-0">
                    Atribuir banco em lote:
                  </span>
                  <div className="flex flex-1 items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <Select
                        aria-label="Selecionar banco para aplicar em lote"
                        value={bulkBankId}
                        disabled={isAssigningBank}
                        onChange={(e) => setBulkBankId(e.target.value)}
                        className="min-h-9 py-1.5 text-xs"
                        options={[
                          { value: "", label: "Escolher banco..." },
                          ...banks.map(
                            (bank): SelectOptionItem => ({
                              value: bank.id,
                              label: bank.name,
                              icon: <BankIcon name={bank.name} />,
                            })
                          ),
                        ]}
                      />
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={!bulkBankId || isAssigningBank}
                      onClick={() => void handleBulkAssignBank()}
                    >
                      <Bank size={14} weight="bold" />
                      Aplicar banco
                    </Button>
                  </div>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {Boolean(editingTransaction) && (
        <NewTransactionDialog
          open={Boolean(editingTransaction)}
          onOpenChange={(open) => {
            if (!open) setEditingTransaction(null);
          }}
          transaction={editingTransaction}
          sessionKey={editSessionKey}
        />
      )}

      {isDetailOpen && (
        <TransactionDetailDrawer
          open={isDetailOpen}
          onOpenChange={(open) => {
            setIsDetailOpen(open);
            if (!open) setDetailIds([]);
          }}
          transactions={detailTransactions}
          envelopesById={envelopesById}
          thirdPartiesById={thirdPartiesById}
          banksById={banksById}
          onEdit={(item) => {
            setEditingTransaction(item);
            setEditSessionKey((k) => k + 1);
          }}
          onDelete={handleDeleteTransaction}
          onSettle={handleSettleIds}
          isSettling={isSettling}
        />
      )}
    </div>
  );
}
