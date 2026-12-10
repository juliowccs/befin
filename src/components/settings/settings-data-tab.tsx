"use client";

import * as React from "react";
import { toast } from "sonner";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowCounterClockwise,
  ArrowsClockwise,
  Bell,
  Database,
  DownloadSimple,
  SignOut,
  Trash,
  UploadSimple,
  UserCircle,
} from "@phosphor-icons/react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TabsContent } from "@/components/ui/tabs";
import { useBefinData } from "@/hooks/use-befin-data";
import { usePrivacyMode } from "@/hooks/use-privacy-mode";
import { useSync } from "@/hooks/use-sync";
import {
  clearAllLocalData,
  db,
  resetDemoData,
  restoreDeletedEntity,
  todayIsoDate,
} from "@/lib/db";
import {
  type RecentDeletionItem,
  getEntityTypeLabel,
} from "@/lib/recent-deletions";
import {
  type BackupImportMode,
  exportFullBackup,
  type FullBackupPayload,
  importFullBackup,
  parseFullBackup,
} from "@/lib/backup";
import {
  getLocalAlertsConfig,
  getServerLocalAlertsConfig,
  saveLocalAlertsConfig,
  subscribeLocalAlertsConfig,
} from "@/lib/local-alerts";
import {
  type SetPasswordValues,
  setPasswordSchema,
} from "@/src/lib/schemas/auth";
import { authClient, useSession } from "@/src/lib/auth-client";

interface SettingsDataTabProps {
  onOpenChange: (open: boolean) => void;
}

export function SettingsDataTab({ onOpenChange }: SettingsDataTabProps) {
  const router = useRouter();
  const { data: session } = useSession();
  const { formatPrivateCents } = usePrivacyMode();
  const { recentDeletions } = useBefinData();
  const [restoringKey, setRestoringKey] = React.useState<string | null>(null);
  const {
    status: syncStatus,
    lastSyncedAt,
    error: syncError,
    history: syncHistory,
    syncNow,
  } = useSync();
  const [confirmDeleteAccount, setConfirmDeleteAccount] = React.useState(false);
  const [isAccountBusy, setIsAccountBusy] = React.useState(false);
  const [accountError, setAccountError] = React.useState<string | null>(null);
  const [passwordMessage, setPasswordMessage] = React.useState<string | null>(
    null,
  );

  const syncStatusLabel = React.useMemo(() => {
    if (!session?.user) return "Dados salvos apenas neste dispositivo.";
    if (syncStatus === "syncing") return "Sincronizando...";
    if (syncStatus === "offline") return "Offline — salvo neste dispositivo";
    if (syncStatus === "error") {
      return syncError || "Erro ao sincronizar com a nuvem.";
    }
    if (lastSyncedAt) {
      const formattedTime = new Intl.DateTimeFormat("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(lastSyncedAt));
      return `Sincronizado às ${formattedTime}`;
    }
    return "Conta conectada para sincronização na nuvem.";
  }, [session?.user, syncStatus, syncError, lastSyncedAt]);

  const passwordForm = useForm<SetPasswordValues>({
    resolver: zodResolver(setPasswordSchema),
    defaultValues: { newPassword: "" },
  });

  const [confirmClear, setConfirmClear] = React.useState(false);
  const backupFileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [pendingBackup, setPendingBackup] =
    React.useState<FullBackupPayload | null>(null);
  const [backupError, setBackupError] = React.useState<string | null>(null);
  const [isBackupBusy, setIsBackupBusy] = React.useState(false);

  const handleExportFullBackup = async () => {
    setBackupError(null);
    setIsBackupBusy(true);
    try {
      const payload = await exportFullBackup(db);
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `befin-backup-${todayIsoDate()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Backup exportado com sucesso!");
    } catch {
      setBackupError("Não foi possível exportar o backup agora.");
    } finally {
      setIsBackupBusy(false);
    }
  };

  const handleSelectBackupFile = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    setBackupError(null);
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    try {
      const rawText = await file.text();
      const parsed = parseFullBackup(JSON.parse(rawText));
      if (!parsed.success) {
        setBackupError(
          parsed.error ||
            "Arquivo inválido. Selecione um backup JSON exportado pelo befin.",
        );
        return;
      }
      setPendingBackup(parsed.backup);
    } catch {
      setBackupError("Não foi possível ler o arquivo de backup.");
    }
  };

  const handleConfirmImportBackup = async (mode: BackupImportMode) => {
    if (!pendingBackup) return;
    setBackupError(null);
    setIsBackupBusy(true);
    try {
      const { importedCount } = await importFullBackup(db, pendingBackup, mode);
      setPendingBackup(null);
      toast.success(`Backup restaurado (${importedCount} registros).`);
    } catch {
      setBackupError("Falha ao restaurar o backup selecionado.");
    } finally {
      setIsBackupBusy(false);
    }
  };

  const alertsConfig = React.useSyncExternalStore(
    subscribeLocalAlertsConfig,
    getLocalAlertsConfig,
    getServerLocalAlertsConfig,
  );
  const [notifPermission, setNotifPermission] = React.useState<
    NotificationPermission | "unsupported"
  >(() =>
    typeof window !== "undefined" && "Notification" in window
      ? Notification.permission
      : "unsupported",
  );

  const handleRequestNotifications = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      toast.error("Este navegador não suporta notificações.");
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      setNotifPermission(permission);
      if (permission === "granted") {
        saveLocalAlertsConfig({ enabled: true });
        toast.success("Notificações locais ativadas!");
      } else {
        toast.error("Permissão de notificação negada.");
      }
    } catch {
      toast.error("Não foi possível solicitar permissão.");
    }
  };

  const handleExportJson = async () => {
    setAccountError(null);
    setIsAccountBusy(true);
    try {
      const [
        localBanks,
        localEnvelopes,
        localThirdParties,
        localTransactions,
        localReconciliations,
      ] = await Promise.all([
        db.banks.toArray(),
        db.envelopes.toArray(),
        db.third_parties.toArray(),
        db.transactions.toArray(),
        db.reconciliations.toArray(),
      ]);

      let cloudData: unknown = null;
      if (session?.user) {
        const res = await fetch("/api/account");
        if (res.ok) {
          cloudData = await res.json();
        }
      }

      const payload = {
        exported_at: new Date().toISOString(),
        mode: session?.user ? "authenticated" : "guest_local",
        profile: session?.user
          ? {
              id: session.user.id,
              email: session.user.email,
              name: session.user.name,
            }
          : null,
        local_data: {
          banks: localBanks,
          envelopes: localEnvelopes,
          third_parties: localThirdParties,
          transactions: localTransactions,
          reconciliations: localReconciliations,
        },
        cloud_data: cloudData,
      };

      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "befin-dados-lgpd.json";
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setAccountError("Não foi possível exportar seus dados agora.");
    } finally {
      setIsAccountBusy(false);
    }
  };

  const handleDeleteAccount = async () => {
    setAccountError(null);
    setIsAccountBusy(true);
    try {
      const res = await fetch("/api/account", { method: "DELETE" });
      if (!res.ok) {
        setAccountError("Não foi possível excluir sua conta no servidor.");
        return;
      }
      await clearAllLocalData();
      await authClient.signOut();
      setConfirmDeleteAccount(false);
      onOpenChange(false);
      router.push("/");
      router.refresh();
    } catch {
      setAccountError("Erro ao excluir conta. Tente novamente.");
    } finally {
      setIsAccountBusy(false);
    }
  };

  return (
        <TabsContent value="data" className="mt-2 flex flex-col gap-3">
          {/* Account & LGPD Section */}
          <div className="flex flex-col gap-3 rounded-2xl border border-border-subtle bg-surface p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <UserCircle
                  size={22}
                  weight="duotone"
                  className="shrink-0 text-primary"
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-primary truncate">
                    {session?.user
                      ? session.user.email
                      : "Modo Convidado (Local)"}
                  </p>
                  <p
                    className={`text-xs ${
                      session?.user && syncStatus === "error"
                        ? "font-medium text-coral-text"
                        : "text-text-secondary"
                    }`}
                  >
                    {syncStatusLabel}
                  </p>
                </div>
              </div>
              <Badge
                variant={
                  !session?.user
                    ? "outline"
                    : syncStatus === "synced"
                      ? "sage"
                      : syncStatus === "error"
                        ? "coral"
                        : syncStatus === "syncing"
                          ? "lavender"
                          : "outline"
                }
              >
                {!session?.user
                  ? "Convidado"
                  : syncStatus === "syncing"
                    ? "Sincronizando..."
                    : syncStatus === "synced"
                      ? "Sincronizado"
                      : syncStatus === "offline"
                        ? "Offline"
                        : syncStatus === "error"
                          ? "Erro"
                          : "Conectado"}
              </Badge>
            </div>

            {session?.user ? (
              <div className="flex flex-col gap-3">
                <form
                  onSubmit={passwordForm.handleSubmit(async (values) => {
                    setAccountError(null);
                    setPasswordMessage(null);
                    setIsAccountBusy(true);
                    try {
                      const res = await fetch("/api/account/password", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          newPassword: values.newPassword,
                        }),
                      });
                      const data = (await res.json()) as { error?: string };
                      if (!res.ok) {
                        setAccountError(
                          data.error ?? "Não foi possível definir a senha.",
                        );
                        return;
                      }
                      passwordForm.reset();
                      setPasswordMessage(
                        "Senha definida! Agora você também pode entrar com e-mail e senha.",
                      );
                    } catch {
                      setAccountError("Erro ao salvar senha. Tente novamente.");
                    } finally {
                      setIsAccountBusy(false);
                    }
                  })}
                  noValidate
                  className="flex flex-col gap-2 rounded-2xl border border-border-subtle bg-canvas p-3"
                >
                  <Label htmlFor="settings-new-password">
                    Definir senha de acesso (para contas Google)
                  </Label>
                  <div className="flex gap-2">
                    <Input
                      id="settings-new-password"
                      type="password"
                      placeholder="Mínimo 8 caracteres"
                      aria-invalid={Boolean(
                        passwordForm.formState.errors.newPassword
                      )}
                      {...passwordForm.register("newPassword")}
                    />
                    <Button
                      type="submit"
                      size="sm"
                      disabled={
                        isAccountBusy || passwordForm.formState.isSubmitting
                      }
                    >
                      Salvar
                    </Button>
                  </div>
                  {passwordForm.formState.errors.newPassword && (
                    <p className="text-xs font-medium text-coral-text">
                      {passwordForm.formState.errors.newPassword.message}
                    </p>
                  )}
                  {passwordMessage && (
                    <p className="text-xs font-medium text-sage-text">
                      {passwordMessage}
                    </p>
                  )}
                </form>

                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={isAccountBusy || syncStatus === "syncing"}
                    onClick={() => void syncNow()}
                  >
                    <ArrowsClockwise
                      size={15}
                      weight="bold"
                      className={syncStatus === "syncing" ? "animate-spin" : undefined}
                    />
                    {syncStatus === "syncing"
                      ? "Sincronizando..."
                      : "Sincronizar agora"}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isAccountBusy}
                    onClick={async () => {
                      setAccountError(null);
                      setIsAccountBusy(true);
                      try {
                        const res = await authClient.signOut();
                        if (res?.error) {
                          setAccountError(
                            res.error.message || "Não foi possível sair da conta.",
                          );
                          return;
                        }
                        onOpenChange(false);
                        router.push("/");
                        router.refresh();
                      } catch {
                        setAccountError("Erro ao sair da conta. Tente novamente.");
                      } finally {
                        setIsAccountBusy(false);
                      }
                    }}
                  >
                    <SignOut size={15} weight="bold" />
                    Sair da conta
                  </Button>
                </div>

                {syncHistory.length > 0 && (
                  <div className="mt-1 flex flex-col gap-1.5 rounded-2xl border border-border-subtle bg-canvas p-3">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
                      Histórico recente de sincronizações
                    </span>
                    <ul className="flex flex-col gap-1.5">
                      {syncHistory.slice(0, 6).map((entry, idx) => {
                        const formatted = new Intl.DateTimeFormat("pt-BR", {
                          day: "2-digit",
                          month: "2-digit",
                          hour: "2-digit",
                          minute: "2-digit",
                        }).format(new Date(entry.timestamp));

                        return (
                          <li
                            key={`${entry.timestamp}-${idx}`}
                            className="flex flex-wrap items-center justify-between gap-2 text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <Badge
                                variant={
                                  entry.status === "success"
                                    ? "sage"
                                    : entry.status === "error"
                                      ? "coral"
                                      : "outline"
                                }
                              >
                                {entry.status === "success"
                                  ? "OK"
                                  : entry.status === "error"
                                    ? "Erro"
                                    : "Offline"}
                              </Badge>
                              <span className="tabular-nums text-text-secondary">
                                {formatted}
                              </span>
                            </div>
                            <span className="truncate text-[11px] text-text-secondary tabular-nums">
                              {entry.status === "success"
                                ? `↑ ${entry.pushedCount} enviados • ↓ ${entry.pulledCount} recebidos`
                                : entry.error || "Sem conexão"}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Link href="/login" onClick={() => onOpenChange(false)}>
                  <Button size="sm" variant="default">
                    Entrar para sincronizar
                  </Button>
                </Link>
                <Link href="/cadastro" onClick={() => onOpenChange(false)}>
                  <Button size="sm" variant="outline">
                    Criar conta grátis
                  </Button>
                </Link>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-3 rounded-2xl border border-border-subtle bg-surface p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Bell size={20} weight="duotone" className="shrink-0 text-primary" />
                <div>
                  <p className="text-sm font-semibold text-primary">
                    Alertas locais &amp; Fatura (PWA)
                  </p>
                  <p className="text-xs text-text-secondary">
                    Disparam ao abrir o app até 3 dias antes do fechamento ou vencimento.
                  </p>
                </div>
              </div>
              <Badge variant={alertsConfig.enabled ? "sage" : "outline"}>
                {alertsConfig.enabled ? "Ativo" : "Pausado"}
              </Badge>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="flex flex-col gap-1">
                <Label htmlFor="alerts-close-day">Dia de fechamento (1-31)</Label>
                <Input
                  id="alerts-close-day"
                  type="number"
                  min={1}
                  max={31}
                  placeholder="Ex: 5"
                  value={alertsConfig.invoiceCloseDay ?? ""}
                  onChange={(e) => {
                    const raw = e.target.value.trim();
                    const parsed = raw ? Number(raw) : null;
                    saveLocalAlertsConfig({
                      invoiceCloseDay:
                        parsed !== null && Number.isFinite(parsed)
                          ? parsed
                          : null,
                    });
                  }}
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="alerts-due-day">Dia de vencimento (1-31)</Label>
                <Input
                  id="alerts-due-day"
                  type="number"
                  min={1}
                  max={31}
                  placeholder="Ex: 12"
                  value={alertsConfig.invoiceDueDay ?? ""}
                  onChange={(e) => {
                    const raw = e.target.value.trim();
                    const parsed = raw ? Number(raw) : null;
                    saveLocalAlertsConfig({
                      invoiceDueDay:
                        parsed !== null && Number.isFinite(parsed)
                          ? parsed
                          : null,
                    });
                  }}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-primary cursor-pointer">
                <input
                  type="checkbox"
                  checked={alertsConfig.notifyThirdParties}
                  onChange={(e) =>
                    saveLocalAlertsConfig({
                      notifyThirdParties: e.target.checked,
                    })
                  }
                  className="h-4 w-4 rounded border-border-subtle accent-primary cursor-pointer"
                />
                Lembrar de cobrar terceiros pendentes
              </label>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    saveLocalAlertsConfig({ enabled: !alertsConfig.enabled })
                  }
                >
                  {alertsConfig.enabled ? "Pausar alertas" : "Reativar alertas"}
                </Button>
                {notifPermission !== "unsupported" && (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={notifPermission === "granted"}
                    onClick={() => void handleRequestNotifications()}
                  >
                    <Bell size={14} weight="bold" />
                    {notifPermission === "granted"
                      ? "Notificações permitidas"
                      : notifPermission === "denied"
                        ? "Permissão bloqueada"
                        : "Permitir notificação"}
                  </Button>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-3 rounded-2xl border border-border-subtle bg-surface p-4">
            <div className="flex items-start gap-2.5">
              <Database size={20} weight="duotone" className="shrink-0 text-primary" />
              <div>
                <p className="text-sm font-semibold text-primary">
                  Backup completo (Exportar &amp; Importar)
                </p>
                <p className="text-xs text-text-secondary">
                  Salve um snapshot completo do seu ledger local ou restaure um arquivo `.json`.
                </p>
              </div>
            </div>

            <input
              ref={backupFileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={(e) => void handleSelectBackupFile(e)}
              className="hidden"
              aria-label="Selecionar arquivo de backup JSON"
            />

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isBackupBusy}
                onClick={() => void handleExportFullBackup()}
              >
                <DownloadSimple size={15} weight="bold" />
                Exportar backup completo (.json)
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={isBackupBusy}
                onClick={() => backupFileInputRef.current?.click()}
              >
                <UploadSimple size={15} weight="bold" />
                Importar backup (.json)
              </Button>
            </div>

            {backupError && (
              <p
                role="alert"
                className="rounded-2xl bg-coral-bg/70 px-3 py-2 text-xs font-medium text-coral-text"
              >
                {backupError}
              </p>
            )}

            {pendingBackup && (
              <div className="flex flex-col gap-2.5 rounded-2xl border border-accent-soft bg-surface-lavender/60 p-3 text-xs">
                <p className="font-semibold text-primary">
                  Confirmar importação do backup ({pendingBackup.exported_at.slice(0, 10)})
                </p>
                <p className="text-text-secondary tabular-nums">
                  {pendingBackup.data.banks.length} banco(s) •{" "}
                  {pendingBackup.data.envelopes.length} caixinha(s) •{" "}
                  {pendingBackup.data.third_parties.length} terceiro(s) •{" "}
                  {pendingBackup.data.transactions.length} movimentação(ões) •{" "}
                  {pendingBackup.data.reconciliations.length} conciliação(ões) •{" "}
                  {pendingBackup.data.distribution_templates.length} template(s)
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="default"
                    disabled={isBackupBusy}
                    onClick={() => void handleConfirmImportBackup("MERGE")}
                  >
                    Mesclar (Last-Write-Wins)
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="coral"
                    disabled={isBackupBusy}
                    onClick={() => void handleConfirmImportBackup("REPLACE")}
                  >
                    Substituir tudo
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={isBackupBusy}
                    onClick={() => setPendingBackup(null)}
                  >
                    Cancelar
                  </Button>
                </div>
              </div>
            )}
          </div>

          <div
            id="ultimas-exclusoes"
            className="flex flex-col gap-3 rounded-2xl border border-border-subtle bg-surface p-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <ArrowCounterClockwise
                  size={20}
                  weight="duotone"
                  className="shrink-0 text-primary"
                />
                <div>
                  <p className="text-sm font-semibold text-primary">
                    Últimas exclusões
                  </p>
                  <p className="text-xs text-text-secondary">
                    Até 10 itens excluídos recentemente podem ser restaurados com um toque.
                  </p>
                </div>
              </div>
              <Badge variant="outline" className="tabular-nums shrink-0">
                {recentDeletions.length}/10
              </Badge>
            </div>

            {recentDeletions.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-border-subtle p-4 text-center text-xs text-text-secondary">
                Nenhuma exclusão recente.
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {recentDeletions.map((item: RecentDeletionItem) => {
                  const itemKey = `${item.entityType}:${item.id}`;
                  const isRestoring = restoringKey === itemKey;
                  const deletedAtLabel = new Intl.DateTimeFormat("pt-BR", {
                    day: "2-digit",
                    month: "2-digit",
                    hour: "2-digit",
                    minute: "2-digit",
                  }).format(new Date(item.deletedAt));

                  return (
                    <li
                      key={itemKey}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border-subtle bg-canvas p-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="outline" className="text-[11px]">
                            {getEntityTypeLabel(item.entityType)}
                          </Badge>
                          <p className="truncate text-sm font-semibold text-primary">
                            {item.title}
                          </p>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-text-secondary tabular-nums">
                          {item.subtitle && <span>{item.subtitle}</span>}
                          {item.amountCents !== undefined && (
                            <span className="font-semibold text-primary">
                              {formatPrivateCents(item.amountCents)}
                            </span>
                          )}
                          <span>Excluído em {deletedAtLabel}</span>
                        </div>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={isRestoring}
                        className="cursor-pointer shrink-0"
                        onClick={() => {
                          setRestoringKey(itemKey);
                          void restoreDeletedEntity(item.entityType, item.id)
                            .then((restored) => {
                              if (restored) {
                                toast.success(`"${item.title}" restaurado`);
                              }
                            })
                            .catch(() => {
                              toast.error("Não foi possível restaurar este item.");
                            })
                            .finally(() => {
                              setRestoringKey((prev) =>
                                prev === itemKey ? null : prev
                              );
                            });
                        }}
                      >
                        <ArrowCounterClockwise size={14} weight="bold" />
                        Restaurar
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="rounded-2xl bg-surface-lavender p-4 text-sm text-primary">
            <p className="font-semibold">
              Privacidade &amp; Direitos LGPD
            </p>
            <p className="mt-1 text-xs text-text-secondary leading-relaxed">
              Todos os seus lançamentos, caixinhas, terceiros e conciliações
              ficam salvos com segurança no seu navegador. Você pode exportar
              uma cópia em JSON ou excluir seus dados a qualquer momento.{" "}
              <Link
                href="/privacidade"
                onClick={() => onOpenChange(false)}
                className="font-semibold text-primary underline"
              >
                Ver Política de Privacidade
              </Link>
              .
            </p>
          </div>

          {accountError && (
            <p
              role="alert"
              className="rounded-2xl bg-coral-bg/70 px-3.5 py-2.5 text-xs font-medium text-coral-text"
            >
              {accountError}
            </p>
          )}

          <div className="flex flex-col gap-2 rounded-2xl border border-border-subtle p-4">
            <Button
              variant="outline"
              disabled={isAccountBusy}
              onClick={handleExportJson}
              className="justify-start"
            >
              <DownloadSimple size={17} weight="bold" />
              Exportar meus dados (JSON - LGPD)
            </Button>

            <Button
              variant="secondary"
              onClick={async () => {
                await resetDemoData();
                onOpenChange(false);
              }}
              className="justify-start"
            >
              <ArrowCounterClockwise size={17} weight="bold" />
              Restaurar dados iniciais de exemplo
            </Button>

            {!confirmClear ? (
              <Button
                variant="coral"
                onClick={() => setConfirmClear(true)}
                className="justify-start"
              >
                <Trash size={17} weight="bold" />
                Zerar todos os dados locais
              </Button>
            ) : (
              <div className="flex flex-col gap-2 rounded-2xl bg-coral-bg/70 p-3">
                <p className="text-xs font-semibold text-coral-text">
                  Tem certeza? Isso apagará todas as caixinhas, bancos e
                  lançamentos deste dispositivo.
                </p>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setConfirmClear(false)}
                  >
                    Cancelar
                  </Button>
                  <Button
                    size="sm"
                    variant="coral"
                    onClick={async () => {
                      await clearAllLocalData();
                      setConfirmClear(false);
                      onOpenChange(false);
                    }}
                  >
                    Confirmar limpeza total
                  </Button>
                </div>
              </div>
            )}

            {session?.user && (
              <>
                {!confirmDeleteAccount ? (
                  <Button
                    variant="coral"
                    disabled={isAccountBusy}
                    onClick={() => setConfirmDeleteAccount(true)}
                    className="justify-start"
                  >
                    <Trash size={17} weight="bold" />
                    Excluir minha conta e dados (LGPD)
                  </Button>
                ) : (
                  <div className="flex flex-col gap-2 rounded-2xl bg-coral-bg/80 p-3">
                    <p className="text-xs font-semibold text-coral-text">
                      Ação irreversível: isso excluirá permanentemente sua conta
                      e todos os seus dados na nuvem e neste navegador.
                    </p>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isAccountBusy}
                        onClick={() => setConfirmDeleteAccount(false)}
                      >
                        Cancelar
                      </Button>
                      <Button
                        size="sm"
                        variant="coral"
                        disabled={isAccountBusy}
                        onClick={handleDeleteAccount}
                      >
                        {isAccountBusy
                          ? "Excluindo..."
                          : "Confirmar exclusão definitiva"}
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </TabsContent>
  );
}
