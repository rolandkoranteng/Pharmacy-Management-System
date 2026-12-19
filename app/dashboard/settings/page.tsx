"use client";

import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import {
  Building,
  User,
  CreditCard,
  Receipt,
  Bell,
  DatabaseBackup,
  Shield,
  Save,
  Download,
  RotateCcw,
  Check,
  FolderOpen,
  Upload,
  Users,
  Plus,
} from "lucide-react";
import { usePharma } from "@/components/pharma/pharma-provider";
import { authClient } from "@/lib/auth-client";
import type { PharmaSettings } from "@/lib/pharma-types";
import type { DesktopUser, DesktopUserRole } from "@/types/pharma-api";
import {
  NumberInput,
  StatusBadge,
  inputClass,
  panelClass,
  primaryBtnClass,
  secondaryBtnClass,
  selectClass,
} from "@/components/pharma/ui-kit";

type SettingsSection =
  | "Pharmacy Information"
  | "Owner Profile"
  | "Staff & Roles"
  | "Payment Configuration"
  | "Receipt Configuration"
  | "Notification Preferences"
  | "Backup and Restore"
  | "Security Settings";

const navItems: { name: SettingsSection; icon: typeof Building }[] = [
  { name: "Pharmacy Information", icon: Building },
  { name: "Owner Profile", icon: User },
  { name: "Staff & Roles", icon: Users },
  { name: "Payment Configuration", icon: CreditCard },
  { name: "Receipt Configuration", icon: Receipt },
  { name: "Notification Preferences", icon: Bell },
  { name: "Backup and Restore", icon: DatabaseBackup },
  { name: "Security Settings", icon: Shield },
];

function Toggle({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-5 py-2.5">
      <div>
        <p className="text-xs font-semibold text-gray-800 dark:text-slate-200">{label}</p>
        <p className="mt-0.5 text-[11px] text-gray-500 dark:text-slate-400">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={onChange}
        className={`relative h-5 w-9 shrink-0 rounded-full transition-colors cursor-pointer ${
          checked ? "bg-indigo-600" : "bg-gray-300 dark:bg-slate-600"
        }`}
      >
        <span
          className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
            checked ? "left-0.5 translate-x-4" : "left-0.5"
          }`}
        />
      </button>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <label className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-slate-300">{label}</label>
      {children}
    </div>
  );
}

export default function SettingsPage() {
  const { db, isDesktop, currentUser, hydrated, updateSettings, refreshFromBackend } = usePharma();
  const isAdmin = currentUser?.role === "ADMIN";
  const canBackup = isAdmin || currentUser?.role === "PHARMACIST";

  const [section, setSection] = useState<SettingsSection>("Pharmacy Information");
  const [draft, setDraft] = useState<PharmaSettings>(db.settings);
  const [savingSettings, setSavingSettings] = useState(false);
  const [busyBackup, setBusyBackup] = useState(false);
  const [togglingUserId, setTogglingUserId] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState("");
  const [errorNotice, setErrorNotice] = useState("");

  // Backup & staff state (SQLite across Electron & HTTP)
  const [dbPaths, setDbPaths] = useState<{ databasePath: string; defaultBackupDir: string } | null>(null);
  const [backupDir, setBackupDir] = useState<string>("");
  const [backups, setBackups] = useState<any[]>([]);
  const [staff, setStaff] = useState<Array<DesktopUser & { lastLoginAt?: string | null }>>([]);
  const [newUser, setNewUser] = useState({ fullName: "", username: "", password: "", role: "CASHIER" as DesktopUserRole });
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [generatedKey, setGeneratedKey] = useState<string | null>(null);

  useEffect(() => {
    setDraft(db.settings);
  }, [db.settings]);

  const loadBackupState = useCallback(async () => {
    if (!hydrated || !currentUser) return;
    const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
    if (api) {
      const [pathsRes, listRes] = await Promise.all([api.backup.getPaths(), api.backup.list()]);
      if (pathsRes.ok) {
        setDbPaths(pathsRes.data);
        setBackupDir(db.settings.backupDirectory || pathsRes.data.defaultBackupDir);
      }
      if (listRes.ok) setBackups(listRes.data);
      return;
    }
    const res = await fetch("/api/settings/backup", { cache: "no-store" });
    const json = await res.json();
    if (json?.ok) {
      setDbPaths(json.data.paths);
      setBackupDir(db.settings.backupDirectory || json.data.paths.defaultBackupDir);
      setBackups(json.data.backups ?? []);
    }
  }, [hydrated, currentUser, db.settings.backupDirectory]);

  const loadStaff = useCallback(async () => {
    if (!hydrated || currentUser?.role !== "ADMIN") return;
    const res = await authClient.listUsers();
    if (res.ok) setStaff(res.data);
  }, [hydrated, currentUser]);

  useEffect(() => {
    void loadBackupState();
    void loadStaff();
  }, [loadBackupState, loadStaff]);

  function patch<K extends keyof PharmaSettings>(key: K, value: PharmaSettings[K]) {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setSavedNotice("");
    setErrorNotice("");
  }

  async function handleSave() {
    if (!isAdmin || savingSettings) return;
    setErrorNotice("");
    setSavedNotice("");
    setSavingSettings(true);
    try {
      await updateSettings(draft);
      setSavedNotice("Settings saved to SQLite database.");
      await loadBackupState();
    } catch (err) {
      setErrorNotice(err instanceof Error ? err.message : "Failed to save settings.");
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleCreateBackup(customDir?: string) {
    if (!canBackup || busyBackup) return;
    setErrorNotice("");
    setSavedNotice("");
    setBusyBackup(true);
    try {
      const targetDir = customDir || backupDir || undefined;
      const api = window.pharmaAPI;
      if (api) {
        const res = await api.backup.create(targetDir);
        if (!res.ok) {
          setErrorNotice(res.error);
          return;
        }
        setSavedNotice(`SQLite backup created: ${res.data.filePath}`);
      } else {
        const res = await fetch("/api/settings/backup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ targetDir }),
        });
        const json = await res.json();
        if (!json?.ok) {
          setErrorNotice(json?.error || "Failed to create SQLite backup.");
          return;
        }
        setSavedNotice(`SQLite backup created: ${json.data.filePath}`);
      }
      await loadBackupState();
    } catch (err) {
      setErrorNotice(err instanceof Error ? err.message : "Failed to create backup.");
    } finally {
      setBusyBackup(false);
    }
  }

  async function handleChooseBackupFolder() {
    const api = window.pharmaAPI;
    if (!api) return;
    const res = await api.backup.chooseDirectory();
    if (res.ok && res.data) {
      setBackupDir(res.data);
      patch("backupDirectory", res.data);
      await handleCreateBackup(res.data);
    }
  }

  async function handleRestoreBackup(explicitPath?: string) {
    if (!isAdmin || busyBackup) return;
    setErrorNotice("");
    setSavedNotice("");
    setBusyBackup(true);
    try {
      const api = window.pharmaAPI;
      let targetPath = explicitPath;
      if (!targetPath && api) {
        const fileRes = await api.backup.chooseFile();
        if (!fileRes.ok || !fileRes.data) return;
        targetPath = fileRes.data;
      }
      if (!targetPath) return;

      if (api) {
        const restoreRes = await api.backup.restore(targetPath);
        if (!restoreRes.ok) {
          setErrorNotice(restoreRes.error);
          return;
        }
        setSavedNotice(
          `Database restored safely. Safety backup created at ${restoreRes.data.safetyBackupPath}`
        );
      } else {
        const res = await fetch("/api/settings/backup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "restore", filePath: targetPath }),
        });
        const json = await res.json();
        if (!json?.ok) {
          setErrorNotice(json?.error || "Failed to restore backup.");
          return;
        }
        setSavedNotice(
          `Database restored safely. Safety backup created at ${json.data.safetyBackupPath}`
        );
      }
      await Promise.all([refreshFromBackend(), loadBackupState(), loadStaff()]);
    } catch (err) {
      setErrorNotice(err instanceof Error ? err.message : "Failed to restore backup.");
    } finally {
      setBusyBackup(false);
    }
  }

  async function handleCreateStaff(e: React.FormEvent) {
    e.preventDefault();
    if (!isAdmin) return;
    setErrorNotice("");
    setSavedNotice("");
    const res = await authClient.createUser(newUser);
    if (!res.ok) {
      setErrorNotice(res.error);
      return;
    }
    setNewUser({ fullName: "", username: "", password: "", role: "CASHIER" });
    setSavedNotice(
      `Created ${res.data.role} account for ${res.data.fullName}. Recovery key: ${res.data.recoveryKey}`
    );
    await loadStaff();
  }

  async function handleToggleStaffActive(userId: string) {
    if (!isAdmin || togglingUserId) return;
    setErrorNotice("");
    setSavedNotice("");
    setTogglingUserId(userId);
    try {
      const res = await authClient.toggleUserActive(userId);
      if (!res.ok) {
        setErrorNotice(res.error);
        return;
      }
      setSavedNotice(`${res.data.isActive ? "Activated" : "Disabled"} account @${res.data.username}.`);
      await loadStaff();
    } finally {
      setTogglingUserId(null);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setErrorNotice("");
    const res = await authClient.changePassword({ currentPassword, newPassword });
    if (!res.ok) {
      setErrorNotice(res.error);
      return;
    }
    setCurrentPassword("");
    setNewPassword("");
    setSavedNotice("Account password updated in SQLite.");
  }

  async function handleRegenerateRecoveryKey() {
    setErrorNotice("");
    const res = await authClient.regenerateRecoveryKey();
    if (!res.ok) {
      setErrorNotice(res.error);
      return;
    }
    setGeneratedKey(res.data.recoveryKey);
    setSavedNotice("New offline recovery key generated and stored.");
  }

  function handleJsonFallbackDownload() {
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pharmacare-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="mx-auto max-w-[1200px] pb-12 text-gray-900 dark:text-slate-100">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b-[0.5px] border-black/5 dark:border-white/5 pb-5">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-indigo-200/70 bg-indigo-50 text-indigo-600 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-400">
            <Building className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
            <p className="mt-0.5 text-sm text-gray-500 dark:text-slate-400">
              Configure {db.settings.pharmacyName}, staff accounts, receipts, alerts, and local SQLite backups.
            </p>
          </div>
        </div>
        <button type="button" disabled={!isAdmin || savingSettings} onClick={() => void handleSave()} className={primaryBtnClass}>
          <Save className="h-4 w-4" /> {savingSettings ? "Saving..." : "Save Changes"}
        </button>
      </div>

      {!isAdmin && currentUser && (
        <div className="mb-5 rounded-xl border border-amber-200/70 bg-amber-50 dark:bg-amber-500/10 dark:border-amber-500/20 px-4 py-3 text-xs font-medium text-amber-800 dark:text-amber-300">
          View-only configuration: Only ADMIN accounts can save global pharmacy settings. Personal password and recovery key updates remain available under Security Settings.
        </div>
      )}

      {savedNotice && (
        <div className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-200/70 bg-emerald-50 dark:bg-emerald-500/10 dark:border-emerald-500/20 px-4 py-3 text-xs font-medium text-emerald-700 dark:text-emerald-300">
          <Check className="h-4 w-4 shrink-0" /> {savedNotice}
        </div>
      )}

      {errorNotice && (
        <div className="mb-5 rounded-xl border border-red-200/70 bg-red-50 dark:bg-red-500/10 dark:border-red-500/20 px-4 py-3 text-xs font-medium text-red-700 dark:text-red-300">
          {errorNotice}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <aside className="lg:col-span-3">
          <div className={`${panelClass} p-2 flex flex-col gap-1`}>
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = section === item.name;
              return (
                <button
                  key={item.name}
                  type="button"
                  onClick={() => setSection(item.name)}
                  className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                    active
                      ? "bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-semibold"
                      : "text-gray-600 dark:text-slate-400 hover:bg-gray-50 dark:hover:bg-[#151b2b]"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {item.name}
                </button>
              );
            })}
          </div>
        </aside>

        <div className="lg:col-span-9">
          {section === "Pharmacy Information" && (
            <div className={`${panelClass} p-6 grid grid-cols-1 sm:grid-cols-2 gap-4`}>
              <Field label="Pharmacy Name">
                <input value={draft.pharmacyName} onChange={(e) => patch("pharmacyName", e.target.value)} className={inputClass} />
              </Field>
              <Field label="Branch Name">
                <input value={draft.branchName} onChange={(e) => patch("branchName", e.target.value)} className={inputClass} />
              </Field>
              <Field label="Pharmacy Council License">
                <input value={draft.licenseNumber} onChange={(e) => patch("licenseNumber", e.target.value)} className={inputClass} />
              </Field>
              <Field label="Currency Symbol">
                <select value={draft.currency} onChange={(e) => patch("currency", e.target.value)} className={`${selectClass} w-full`}>
                  <option value="GH₵">GH₵ (GHS)</option>
                  <option value="$">$ (USD)</option>
                  <option value="£">£ (GBP)</option>
                  <option value="€">€ (EUR)</option>
                </select>
              </Field>
              <Field label="Phone">
                <input value={draft.phone} onChange={(e) => patch("phone", e.target.value)} className={inputClass} />
              </Field>
              <Field label="Contact Email">
                <input value={draft.email} onChange={(e) => patch("email", e.target.value)} className={inputClass} />
              </Field>
              <div className="sm:col-span-2">
                <Field label="Street Address">
                  <input value={draft.address} onChange={(e) => patch("address", e.target.value)} className={inputClass} />
                </Field>
              </div>
            </div>
          )}

          {section === "Owner Profile" && (
            <div className={`${panelClass} p-6 grid grid-cols-1 sm:grid-cols-2 gap-4`}>
              <Field label="Active User">
                <input value={currentUser?.fullName ?? draft.ownerName} readOnly className={inputClass} />
              </Field>
              <Field label="Role">
                <input value={currentUser?.role ?? draft.ownerRole} readOnly className={inputClass} />
              </Field>
              <Field label="Contact Email">
                <input type="email" value={draft.ownerEmail} onChange={(e) => patch("ownerEmail", e.target.value)} className={inputClass} />
              </Field>
              <Field label="Contact Phone">
                <input value={draft.ownerPhone} onChange={(e) => patch("ownerPhone", e.target.value)} className={inputClass} />
              </Field>
            </div>
          )}

          {section === "Staff & Roles" && (
            <div className="flex flex-col gap-5">
              {!isAdmin ? (
                <div className={`${panelClass} p-6 text-xs text-gray-500 dark:text-slate-400`}>
                  Administrator access is required to manage staff accounts and roles.
                </div>
              ) : (
                <>
                  <form onSubmit={handleCreateStaff} className={`${panelClass} p-6 grid grid-cols-1 sm:grid-cols-2 gap-4`}>
                    <div className="sm:col-span-2">
                      <h2 className="text-sm font-bold">Add Staff Account</h2>
                    </div>
                    <Field label="Full Name">
                      <input required value={newUser.fullName} onChange={(e) => setNewUser((p) => ({ ...p, fullName: e.target.value }))} className={inputClass} />
                    </Field>
                    <Field label="Username">
                      <input required value={newUser.username} onChange={(e) => setNewUser((p) => ({ ...p, username: e.target.value }))} className={inputClass} />
                    </Field>
                    <Field label="Password (min 8 chars)">
                      <input required minLength={8} type="password" value={newUser.password} onChange={(e) => setNewUser((p) => ({ ...p, password: e.target.value }))} className={inputClass} />
                    </Field>
                    <Field label="Role">
                      <select value={newUser.role} onChange={(e) => setNewUser((p) => ({ ...p, role: e.target.value as DesktopUserRole }))} className={`${selectClass} w-full`}>
                        <option value="PHARMACIST">PHARMACIST</option>
                        <option value="CASHIER">CASHIER</option>
                        <option value="ADMIN">ADMIN</option>
                      </select>
                    </Field>
                    <div className="sm:col-span-2 flex justify-end">
                      <button type="submit" className={primaryBtnClass}>
                        <Plus className="h-4 w-4" /> Create Staff User
                      </button>
                    </div>
                  </form>

                  <div className={`${panelClass} divide-y divide-black/5 dark:divide-white/5`}>
                    {staff.map((u) => (
                      <div key={u.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div>
                          <p className="font-semibold text-sm text-gray-900 dark:text-slate-100">{u.fullName}</p>
                          <p className="text-gray-400 font-mono">
                            @{u.username}
                            {u.lastLoginAt ? ` · Last login ${u.lastLoginAt.slice(0, 10)}` : ""}
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <StatusBadge label={u.role} tone="info" />
                          <StatusBadge label={u.isActive ? "Active" : "Disabled"} tone={u.isActive ? "success" : "danger"} />
                          {u.id !== currentUser?.id && (
                            <button
                              type="button"
                              disabled={togglingUserId === u.id}
                              onClick={() => void handleToggleStaffActive(u.id)}
                              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer disabled:opacity-40"
                            >
                              {togglingUserId === u.id ? "Updating..." : u.isActive ? "Disable" : "Activate"}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          {section === "Payment Configuration" && (
            <div className={`${panelClass} p-6 flex flex-col gap-4`}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label="Default Tax Rate (%)">
                  <NumberInput min={0} max={100} value={draft.taxRate} onValueChange={(v) => patch("taxRate", v)} className={inputClass} />
                </Field>
              </div>
              <Toggle
                label="Allow Partial Payments"
                description="Permit insurance co-pays or split payments at the counter."
                checked={draft.allowPartialPayments}
                onChange={() => patch("allowPartialPayments", !draft.allowPartialPayments)}
              />
            </div>
          )}

          {section === "Receipt Configuration" && (
            <div className={`${panelClass} p-6 flex flex-col gap-4`}>
              <Field label="Receipt Header Tagline">
                <input value={draft.receiptHeader} onChange={(e) => patch("receiptHeader", e.target.value)} className={inputClass} />
              </Field>
              <Field label="Receipt Footer Policy">
                <input value={draft.receiptFooter} onChange={(e) => patch("receiptFooter", e.target.value)} className={inputClass} />
              </Field>
              <Toggle
                label="Show Pharmacist Name on Receipt"
                description="Print the owner / dispensing pharmacist name on counter receipts."
                checked={draft.showPharmacistOnReceipt}
                onChange={() => patch("showPharmacistOnReceipt", !draft.showPharmacistOnReceipt)}
              />
            </div>
          )}

          {section === "Notification Preferences" && (
            <div className={`${panelClass} p-6 flex flex-col gap-4`}>
              <Field label="Expiry Alert Lead Time (Days)">
                <NumberInput
                  min={7}
                  max={365}
                  integer
                  emptyValue={30}
                  value={draft.expiryAlertDays}
                  onValueChange={(v) => patch("expiryAlertDays", v)}
                  className={inputClass}
                />
              </Field>
              <Toggle
                label="Low Stock Alerts"
                description="Highlight medicines whenever stock reaches or drops below reorder level."
                checked={draft.notifyLowStock}
                onChange={() => patch("notifyLowStock", !draft.notifyLowStock)}
              />
              <Toggle
                label="Expiry Alerts"
                description="Surface warning badges for near-expiry and expired batches."
                checked={draft.notifyExpiry}
                onChange={() => patch("notifyExpiry", !draft.notifyExpiry)}
              />
            </div>
          )}

          {section === "Backup and Restore" && (
            <div className={`${panelClass} p-6 flex flex-col gap-5`}>
              <div>
                <h2 className="text-sm font-bold">Offline SQLite Database Backup & Restore</h2>
                <p className="text-xs text-gray-500 dark:text-slate-400 mt-1">
                  Creates transactionally consistent WAL-checkpointed `.db` snapshots and always saves a safety backup before restoring.
                </p>
                {dbPaths && (
                  <p className="text-[11px] font-mono text-gray-400 mt-2 break-all">
                    Active DB: {dbPaths.databasePath}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-y-[0.5px] border-black/5 dark:border-white/5 py-4">
                <div className="sm:col-span-2">
                  <Toggle
                    label="Automatic Scheduled Backups"
                    description="Run periodic WAL-safe SQLite backups automatically in the background."
                    checked={draft.autoBackupEnabled}
                    onChange={() => patch("autoBackupEnabled", !draft.autoBackupEnabled)}
                  />
                </div>
                <Field label="Backup Interval (Minutes)">
                  <NumberInput
                    min={5}
                    max={1440}
                    integer
                    emptyValue={60}
                    value={draft.autoBackupIntervalMinutes}
                    onValueChange={(v) => patch("autoBackupIntervalMinutes", v)}
                    className={inputClass}
                  />
                </Field>
                <Field label="Backup Folder Path (Optional)">
                  <input
                    value={draft.backupDirectory}
                    onChange={(e) => patch("backupDirectory", e.target.value)}
                    placeholder={dbPaths?.defaultBackupDir ?? "Default AppData Backups folder"}
                    className={inputClass}
                  />
                </Field>
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={!canBackup || busyBackup}
                  onClick={() => void handleCreateBackup()}
                  className={primaryBtnClass}
                >
                  <Download className="h-4 w-4" /> {busyBackup ? "Working..." : "Create SQLite Backup"}
                </button>
                {isDesktop && (
                  <>
                    <button
                      type="button"
                      disabled={!canBackup || busyBackup}
                      onClick={() => void handleChooseBackupFolder()}
                      className={secondaryBtnClass}
                    >
                      <FolderOpen className="h-4 w-4" /> Backup to Folder / USB Drive
                    </button>
                    <button
                      type="button"
                      disabled={!isAdmin || busyBackup}
                      onClick={() => void handleRestoreBackup()}
                      className={secondaryBtnClass}
                    >
                      <Upload className="h-4 w-4" /> Restore from Backup (.db)
                    </button>
                  </>
                )}
                <button type="button" onClick={handleJsonFallbackDownload} className={secondaryBtnClass}>
                  <Download className="h-4 w-4" /> Export JSON Snapshot
                </button>
              </div>

              {backups.length > 0 && (
                <div className="border-t-[0.5px] border-black/10 dark:border-white/10 pt-4">
                  <p className="text-xs font-semibold mb-2">Recent Local SQLite Backups ({backups.length})</p>
                  <div className="flex flex-col gap-2 max-h-56 overflow-y-auto">
                    {backups.map((b) => (
                      <div
                        key={b.filePath}
                        className="flex flex-wrap items-center justify-between gap-2 text-xs p-2.5 rounded-lg bg-gray-50 dark:bg-[#151b2b]"
                      >
                        <div className="min-w-0">
                          <p className="font-mono truncate font-medium text-gray-800 dark:text-slate-200">
                            {b.fileName}
                          </p>
                          <p className="text-[11px] text-gray-400">
                            {Math.round(b.sizeBytes / 1024)} KB · {b.createdAt.slice(0, 16).replace("T", " ")}
                          </p>
                        </div>
                        {isAdmin && (
                          <button
                            type="button"
                            disabled={busyBackup}
                            onClick={() => void handleRestoreBackup(b.filePath)}
                            className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline shrink-0 cursor-pointer disabled:opacity-40"
                          >
                            <RotateCcw className="h-3 w-3 inline mr-1" />
                            Restore
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {section === "Security Settings" && (
            <div className="flex flex-col gap-5">
              <div className={`${panelClass} p-6 flex flex-col gap-4`}>
                <Field label="Session Auto-Lock Timeout (Minutes)">
                  <NumberInput
                    min={5}
                    max={1440}
                    integer
                    emptyValue={30}
                    value={draft.sessionTimeoutMinutes}
                    onValueChange={(v) => patch("sessionTimeoutMinutes", v)}
                    className={inputClass}
                  />
                </Field>
                <Toggle
                  label="Argon2id Local Password Hashing"
                  description="All staff credentials are hashed locally using Argon2id and verified against SQLite."
                  checked={true}
                  onChange={() => {}}
                />
              </div>

              <form onSubmit={handleChangePassword} className={`${panelClass} p-6 grid grid-cols-1 sm:grid-cols-2 gap-4`}>
                <div className="sm:col-span-2">
                  <h2 className="text-sm font-bold">Change Account Password</h2>
                </div>
                <Field label="Current Password">
                  <input type="password" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className={inputClass} />
                </Field>
                <Field label="New Password (min 8 chars)">
                  <input type="password" required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className={inputClass} />
                </Field>
                <div className="sm:col-span-2 flex justify-end">
                  <button type="submit" className={primaryBtnClass}>Update Password</button>
                </div>
              </form>

              <div className={`${panelClass} p-6 flex flex-col gap-3`}>
                <div>
                  <h2 className="text-sm font-bold">Offline Password Recovery Key</h2>
                  <p className="text-xs text-gray-500 dark:text-slate-400 mt-1">
                    Regenerate your personal recovery key if you lost the one shown during initial setup.
                  </p>
                </div>
                {generatedKey && (
                  <div className="rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200/70 dark:border-amber-500/20 px-4 py-3 font-mono text-sm font-bold text-amber-800 dark:text-amber-300">
                    {generatedKey}
                  </div>
                )}
                <div>
                  <button type="button" onClick={handleRegenerateRecoveryKey} className={secondaryBtnClass}>
                    Regenerate Offline Recovery Key
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
