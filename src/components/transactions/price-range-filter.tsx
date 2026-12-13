"use client";

import * as React from "react";
import { X } from "@phosphor-icons/react";
import { Input } from "@/components/ui/input";
import { maskCurrencyInput } from "@/lib/money";
import { cn } from "@/lib/utils";

export interface PriceRangeFilterProps {
  minPrice: string;
  maxPrice: string;
  onChange: (minPrice: string, maxPrice: string) => void;
  className?: string;
}

export function PriceRangeFilter({
  minPrice,
  maxPrice,
  onChange,
  className,
}: PriceRangeFilterProps) {
  const trimmedMin = minPrice.trim();
  const trimmedMax = maxPrice.trim();
  const hasValue = Boolean(trimmedMin || trimmedMax);
  const activeValue = trimmedMin || trimmedMax;

  const isGreater = Boolean(trimmedMin && !trimmedMax);
  const isLess = Boolean(!trimmedMin && trimmedMax);
  const isExact = Boolean(trimmedMin && trimmedMin === trimmedMax);

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-text-secondary">
            R$
          </span>
          <Input
            type="text"
            inputMode="decimal"
            aria-label="Preço mínimo"
            placeholder="Preço mín."
            value={minPrice}
            onChange={(e) => onChange(maskCurrencyInput(e.target.value), maxPrice)}
            className="pl-9"
          />
        </div>
        <span className="shrink-0 text-xs font-medium text-text-secondary">
          até
        </span>
        <div className="relative min-w-0 flex-1">
          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-text-secondary">
            R$
          </span>
          <Input
            type="text"
            inputMode="decimal"
            aria-label="Preço máximo"
            placeholder="Preço máx."
            value={maxPrice}
            onChange={(e) => onChange(minPrice, maskCurrencyInput(e.target.value))}
            className="pl-9"
          />
        </div>
        {hasValue && (
          <button
            type="button"
            aria-label="Limpar preços"
            onClick={() => onChange("", "")}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border-subtle bg-surface text-text-secondary hover:border-accent hover:text-primary transition-colors cursor-pointer"
          >
            <X size={14} weight="bold" />
          </button>
        )}
      </div>

      {activeValue && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-pressed={isGreater}
            onClick={() => onChange(activeValue, "")}
            className={cn(
              "rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors cursor-pointer",
              isGreater
                ? "bg-primary text-white"
                : "bg-surface-lavender text-primary hover:bg-surface-lavender-strong"
            )}
          >
            Maior que {activeValue}
          </button>
          <button
            type="button"
            aria-pressed={isLess}
            onClick={() => onChange("", activeValue)}
            className={cn(
              "rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors cursor-pointer",
              isLess
                ? "bg-primary text-white"
                : "bg-surface-lavender text-primary hover:bg-surface-lavender-strong"
            )}
          >
            Menor que {activeValue}
          </button>
          <button
            type="button"
            aria-pressed={isExact}
            onClick={() => onChange(activeValue, activeValue)}
            className={cn(
              "rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors cursor-pointer",
              isExact
                ? "bg-primary text-white"
                : "bg-surface-lavender text-primary hover:bg-surface-lavender-strong"
            )}
          >
            Exatamente {activeValue}
          </button>
        </div>
      )}
    </div>
  );
}
