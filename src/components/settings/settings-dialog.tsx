"use client";

import * as React from "react";
import { Bank, Database, Users } from "@phosphor-icons/react";
import { SettingsBanksTab } from "@/components/settings/settings-banks-tab";
import { SettingsDataTab } from "@/components/settings/settings-data-tab";
import { SettingsThirdPartiesTab } from "@/components/settings/settings-third-parties-tab";
import {
  Dialog,
  DialogCloseButton,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

export type SettingsTab = "banks" | "third_parties" | "data";

interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultTab?: SettingsTab;
  embedded?: boolean;
}

export function SettingsDialog({
  open,
  onOpenChange,
  defaultTab = "banks",
  embedded = false,
}: SettingsDialogProps) {
  const [activeTab, setActiveTab] = React.useState<SettingsTab>(defaultTab);

  // Sync defaultTab when dialog opens
  const [lastDefaultTab, setLastDefaultTab] =
    React.useState<SettingsTab>(defaultTab);
  if (defaultTab !== lastDefaultTab) {
    setLastDefaultTab(defaultTab);
    setActiveTab(defaultTab);
  }

  const tabsBody = (
    <Tabs
      value={activeTab}
      onValueChange={(value) => setActiveTab(value as SettingsTab)}
      className={
        embedded
          ? "md:grid md:grid-cols-[230px_1fr] md:items-start md:gap-8"
          : undefined
      }
    >
      {/* Mobile tabs */}
      <TabsList className={embedded ? "md:hidden" : undefined}>
        <TabsTrigger value="banks">
          <Bank size={15} weight="bold" />
          Bancos
        </TabsTrigger>
        <TabsTrigger value="third_parties">
          <Users size={15} weight="bold" />
          Terceiros
        </TabsTrigger>
        <TabsTrigger value="data">
          <Database size={15} weight="bold" />
          Dados
        </TabsTrigger>
      </TabsList>

      {/* Desktop vertical sidebar */}
      {embedded && (
        <aside className="hidden md:sticky md:top-24 md:flex md:flex-col md:gap-1.5 md:rounded-3xl md:border md:border-border-subtle md:bg-surface md:p-2">
          {(
            [
              { id: "banks", label: "Bancos", icon: Bank },
              { id: "third_parties", label: "Terceiros", icon: Users },
              { id: "data", label: "Dados & Conta", icon: Database },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex cursor-pointer items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-left text-sm font-semibold transition-colors ${
                  isActive
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-text-secondary hover:bg-canvas hover:text-primary"
                }`}
              >
                <Icon size={17} weight={isActive ? "fill" : "bold"} />
                {item.label}
              </button>
            );
          })}
        </aside>
      )}

      <div className={embedded ? "min-w-0" : undefined}>
        <SettingsBanksTab />
        <SettingsThirdPartiesTab />
        <SettingsDataTab onOpenChange={onOpenChange} />
      </div>
    </Tabs>
  );

  if (embedded) {
    return tabsBody;
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogHeader>
        <div>
          <DialogTitle>Bancos &amp; Terceiros</DialogTitle>
          <DialogDescription>
            Gerencie seus bancos físicos, pessoas de compras compartilhadas e
            dados locais.
          </DialogDescription>
        </div>
        <DialogCloseButton onClick={() => onOpenChange(false)} />
      </DialogHeader>
      {tabsBody}
    </Dialog>
  );
}
