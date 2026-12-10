"use client";

import * as React from "react";
import { Sparkle } from "@phosphor-icons/react";
import { BefinMascot } from "@/components/brand/befin-mascot";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { maskCurrencyInput, parseCentsInput } from "@/lib/money";
import {
  calculatePendingYieldToSend,
  type YieldHistorySummary,
} from "@/lib/yield-history";

interface YieldHistoryCardProps {
  yieldHistory: YieldHistorySummary;
  isPrivate: boolean;
  formatPrivateCents: (cents: number) => string;
  showComparator?: boolean;
  maxEntries?: number;
}

export function YieldHistoryCard({
  yieldHistory,
  isPrivate,
  formatPrivateCents,
  showComparator = false,
  maxEntries,
}: YieldHistoryCardProps) {
  const [accumulatedBankYieldInput, setAccumulatedBankYieldInput] =
    React.useState("");

  const accumulatedBankYieldCents = React.useMemo(
    () => Math.max(0, parseCentsInput(accumulatedBankYieldInput)),
    [accumulatedBankYieldInput],
  );

  const pendingYieldDiffCents = React.useMemo(() => {
    if (!accumulatedBankYieldInput.trim()) return null;
    return calculatePendingYieldToSend(
      accumulatedBankYieldCents,
      yieldHistory.totalSentCents,
    );
  }, [
    accumulatedBankYieldInput,
    accumulatedBankYieldCents,
    yieldHistory.totalSentCents,
  ]);

  const visibleEntries = maxEntries
    ? yieldHistory.entries.slice(0, maxEntries)
    : yieldHistory.entries;

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle as="h2" className="flex items-center gap-2 text-lg">
              <Sparkle size={18} weight="duotone" className="text-sage-text" />
              Histórico de Rendimentos
            </CardTitle>
            <CardDescription>
              {showComparator
                ? "Rastreie os envios feitos para a Reserva e compare com o acumulado exibido nos bancos."
                : "Total acumulado enviado para a Reserva de Emergência via conciliação."}
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            {!showComparator && yieldHistory.entries.length > 0 && (
              <BefinMascot
                pose="sprout"
                mood="celebrating"
                size="xs"
                className="hidden sm:inline-block"
              />
            )}
            <Badge variant="sage" className="tabular-nums">
              {showComparator ? "Enviado" : "Acumulado"}:{" "}
              {formatPrivateCents(yieldHistory.totalSentCents)}
            </Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {showComparator && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-2xl border border-border-subtle bg-canvas p-3.5">
            <div className="flex flex-col gap-1">
              <Label htmlFor="yield-accumulated-compare">
                Rendimento acumulado nos bancos (R$)
              </Label>
              <Input
                id="yield-accumulated-compare"
                inputMode="decimal"
                placeholder="0,00"
                value={accumulatedBankYieldInput}
                onChange={(e) =>
                  setAccumulatedBankYieldInput(
                    maskCurrencyInput(e.target.value),
                  )
                }
                className="tabular-nums font-semibold"
              />
            </div>
            <div className="flex flex-col justify-center gap-1 text-xs">
              <span className="text-text-secondary">
                Último envio:{" "}
                <strong className="text-primary tabular-nums">
                  {yieldHistory.lastSentDate
                    ? yieldHistory.lastSentDate.split("-").reverse().join("/")
                    : "Nenhum envio ainda"}
                </strong>
              </span>
              {pendingYieldDiffCents !== null && (
                <span
                  className={`font-semibold tabular-nums ${
                    pendingYieldDiffCents > 0
                      ? "text-sage-text"
                      : pendingYieldDiffCents === 0
                        ? "text-primary"
                        : "text-amber-text"
                  }`}
                >
                  {pendingYieldDiffCents > 0
                    ? `Falta enviar: ${formatPrivateCents(pendingYieldDiffCents)}`
                    : pendingYieldDiffCents === 0
                      ? "Rendimento 100% conciliado!"
                      : `Enviado ${formatPrivateCents(Math.abs(pendingYieldDiffCents))} além do informado`}
                </span>
              )}
            </div>
          </div>
        )}

        {visibleEntries.length === 0 ? (
          showComparator ? (
            <p className="py-2 text-center text-xs text-text-secondary">
              Quando você enviar sobras de rendimento na conciliação, o
              histórico aparecerá aqui.
            </p>
          ) : (
            <div className="flex flex-col items-center gap-2 py-5 text-center text-sm text-text-secondary">
              <BefinMascot pose="sprout" mood="calm" size="md" />
              <p>Nenhum rendimento enviado para a Reserva até o momento.</p>
            </div>
          )
        ) : (
          <div className="flex flex-col gap-2">
            {visibleEntries.map((entry) => (
              <div
                key={entry.id}
                className={`flex items-center justify-between gap-3 rounded-2xl border border-border-subtle px-3.5 py-2.5 text-xs ${
                  showComparator ? "bg-surface" : "bg-canvas"
                }`}
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-primary">
                    {entry.description}
                  </p>
                  <span className="text-text-secondary tabular-nums">
                    {entry.date.split("-").reverse().join("/")} •{" "}
                    {entry.envelopeName}
                  </span>
                </div>
                <Badge variant="sage" className="tabular-nums shrink-0">
                  {isPrivate ? "" : "+"}
                  {formatPrivateCents(entry.amountCents)}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
