"use client";

import * as React from "react";
import { X } from "@phosphor-icons/react";
import { DatePicker, type DatePickerPreset } from "@/components/ui/date-picker";
import { cn } from "@/lib/utils";

function formatIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export interface DateRangeFilterProps {
  startDate: string;
  endDate: string;
  onChange: (startDate: string, endDate: string) => void;
  className?: string;
}

export function DateRangeFilter({
  startDate,
  endDate,
  onChange,
  className,
}: DateRangeFilterProps) {
  const presets = React.useMemo<DatePickerPreset[]>(() => {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();

    const thisMonthStart = new Date(year, month, 1);
    const thisMonthEnd = new Date(year, month + 1, 0);

    const lastMonthStart = new Date(year, month - 1, 1);
    const lastMonthEnd = new Date(year, month, 0);

    const quarterStartMonth = Math.floor(month / 3) * 3;
    const quarterStart = new Date(year, quarterStartMonth, 1);
    const quarterEnd = new Date(year, quarterStartMonth + 3, 0);

    const last3MonthsStart = new Date(year, month - 2, 1);

    const thisYearStart = new Date(year, 0, 1);
    const thisYearEnd = new Date(year, 11, 31);

    return [
      {
        label: "Este mês",
        onSelect: () => onChange(formatIso(thisMonthStart), formatIso(thisMonthEnd)),
      },
      {
        label: "Mês passado",
        onSelect: () => onChange(formatIso(lastMonthStart), formatIso(lastMonthEnd)),
      },
      {
        label: "Trimestre atual",
        onSelect: () => onChange(formatIso(quarterStart), formatIso(quarterEnd)),
      },
      {
        label: "Últimos 3 meses",
        onSelect: () => onChange(formatIso(last3MonthsStart), formatIso(thisMonthEnd)),
      },
      {
        label: "Este ano",
        onSelect: () => onChange(formatIso(thisYearStart), formatIso(thisYearEnd)),
      },
    ];
  }, [onChange]);

  const hasValue = Boolean(startDate || endDate);

  return (
    <div className={cn("flex items-center gap-2", className)}>
      <div className="min-w-0 flex-1">
        <DatePicker
          aria-label="Data início"
          placeholder="Data início"
          value={startDate}
          presets={presets}
          onChange={(nextStart) => onChange(nextStart, endDate)}
        />
      </div>
      <span className="shrink-0 text-xs font-medium text-text-secondary">até</span>
      <div className="min-w-0 flex-1">
        <DatePicker
          aria-label="Data fim"
          placeholder="Data fim"
          value={endDate}
          onChange={(nextEnd) => onChange(startDate, nextEnd)}
        />
      </div>
      {hasValue && (
        <button
          type="button"
          aria-label="Limpar datas"
          onClick={() => onChange("", "")}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border-subtle bg-surface text-text-secondary hover:border-accent hover:text-primary transition-colors cursor-pointer"
        >
          <X size={14} weight="bold" />
        </button>
      )}
    </div>
  );
}
