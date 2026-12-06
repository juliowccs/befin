"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { CaretDown, Check } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

export interface MultiSelectOption {
  value: string;
  label: string;
  icon?: React.ReactNode;
}

export interface MultiSelectProps {
  values: string[];
  onChange: (values: string[]) => void;
  options: MultiSelectOption[];
  placeholder: string;
  "aria-label"?: string;
  className?: string;
}

export function MultiSelect({
  values,
  onChange,
  options,
  placeholder,
  "aria-label": ariaLabel,
  className,
}: MultiSelectProps) {
  const [open, setOpen] = React.useState(false);
  const [coords, setCoords] = React.useState<{
    top: number;
    left: number;
    width: number;
    openUpwards: boolean;
  } | null>(null);

  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const popoverRef = React.useRef<HTMLDivElement>(null);

  const updatePosition = React.useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpwards = spaceBelow < 240 && rect.top > spaceBelow;
    const width = Math.max(rect.width, 200);
    const left = Math.min(
      Math.max(12, rect.left),
      window.innerWidth - width - 12
    );
    setCoords({
      top: openUpwards ? rect.top - 6 : rect.bottom + 6,
      left,
      width: Math.min(width, window.innerWidth - 24),
      openUpwards,
    });
  }, []);

  React.useEffect(() => {
    if (!open) return;
    updatePosition();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, updatePosition]);

  const toggleValue = (val: string) => {
    if (values.includes(val)) {
      onChange(values.filter((v) => v !== val));
    } else {
      onChange([...values, val]);
    }
  };

  const displayLabel = React.useMemo(() => {
    if (values.length === 0) return placeholder;
    if (values.length === 1) {
      return options.find((o) => o.value === values[0])?.label ?? placeholder;
    }
    return `${values.length} selecionados`;
  }, [values, options, placeholder]);

  return (
    <div className={cn("relative w-full", className)}>
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel ?? placeholder}
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          "flex min-h-11 w-full items-center justify-between gap-2 rounded-2xl border border-border-subtle bg-surface px-3.5 py-2.5 text-left text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:border-accent cursor-pointer",
          values.length === 0 ? "text-text-secondary" : "text-primary",
          open && "border-accent ring-2 ring-accent/40"
        )}
      >
        <span className="truncate">{displayLabel}</span>
        <CaretDown
          size={15}
          weight="bold"
          aria-hidden="true"
          className={cn(
            "shrink-0 text-text-secondary transition-transform",
            open && "rotate-180"
          )}
        />
      </button>

      {open &&
        coords &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={popoverRef}
            style={{
              position: "fixed",
              top: coords.top,
              left: coords.left,
              width: coords.width,
              maxHeight: coords.openUpwards
                ? Math.max(160, coords.top - 12)
                : Math.max(160, window.innerHeight - coords.top - 12),
              overflowY: "auto",
              transform: coords.openUpwards ? "translateY(-100%)" : undefined,
              zIndex: 100,
            }}
            className="rounded-2xl border border-border-subtle bg-surface p-1.5 shadow-xl"
          >
            {values.length > 0 && (
              <button
                type="button"
                onClick={() => onChange([])}
                className="mb-1 flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-semibold text-accent hover:bg-surface-lavender transition-colors cursor-pointer"
              >
                <span>Limpar seleção</span>
                <span>{values.length}</span>
              </button>
            )}
            <div className="flex flex-col gap-0.5">
              {options.map((opt) => {
                const selected = values.includes(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => toggleValue(opt.value)}
                    className={cn(
                      "flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm transition-colors cursor-pointer",
                      selected
                        ? "bg-surface-lavender/70 font-semibold text-primary"
                        : "text-primary hover:bg-canvas"
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors",
                        selected
                          ? "border-primary bg-primary text-white"
                          : "border-border-subtle bg-surface"
                      )}
                    >
                      {selected && <Check size={11} weight="bold" />}
                    </span>
                    {opt.icon && <span className="shrink-0">{opt.icon}</span>}
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
