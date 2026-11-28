"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import {
  Check, Code2, Copy, Database, Globe, Info, Link2, Mail, Plus,
  Puzzle, RotateCcw, Save, Settings, Shield, ShoppingBag, Trash2, Users, X,
} from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type Section = "General" | "Project Access" | "Environment Variables" | "Webhooks" | "Integrations" | "Danger Zone";
type Member = { id: string; name: string; email: string; role: "Owner" | "Developer" | "Viewer"; pending?: boolean };
type ProjectSettings = {
  name: string;
  slug: string;
  description: string;
  icon: "shop" | "database" | "globe";
  region: string;
  redirectUrl: string;
  siteUrl: string;
  analytics: boolean;
  logs: boolean;
  maintenance: boolean;
  ssl: boolean;
  members: Member[];
  variables: { id: string; key: string; value: string }[];
  webhooks: { id: string; url: string; event: string; enabled: boolean }[];
  integrations: { github: boolean; slack: boolean };
};

const defaults: ProjectSettings = {
  name: "E-commerce App",
  slug: "e-commerce-app",
  description: "An e-commerce platform for buying and selling products online, built with Next.js and MyBaaS.",
  icon: "shop",
  region: "eu-central-1",
  redirectUrl: "https://e-commerce-app.vercel.app/auth/callback",
  siteUrl: "https://e-commerce-app.vercel.app",
  analytics: true,
  logs: true,
  maintenance: false,
  ssl: true,
  members: [
    { id: "owner", name: "Roland Koranteng", email: "roland@example.com", role: "Owner" },
    { id: "ama", name: "Ama Mensah", email: "ama@example.com", role: "Developer" },
    { id: "kwame", name: "Kwame Asante", email: "kwame@example.com", role: "Developer" },
    { id: "sarah", name: "Sarah Mensah", email: "sarah@example.com", role: "Viewer" },
  ],
  variables: [{ id: "environment", key: "APP_ENV", value: "production" }],
  webhooks: [],
  integrations: { github: false, slack: false },
};

const storageKey = "mybaas.project-settings.v1";
const changeEvent = "mybaas-settings-changed";
const panel = "rounded-xl border-[0.5px] border-black/5 bg-white dark:border-white/5 dark:bg-[#0f1117]";
const muted = "text-gray-500 dark:text-slate-400";
const input = "w-full rounded-lg border border-black/10 bg-white px-3 py-2.5 text-sm text-gray-800 outline-none transition-colors placeholder:text-gray-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/10 dark:border-white/10 dark:bg-[#151b2b] dark:text-slate-200";
const secondary = "inline-flex items-center justify-center gap-2 rounded-lg border border-black/10 px-3 py-2 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-indigo-500 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5";
const primary = "inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 disabled:cursor-not-allowed disabled:opacity-40";
const sections = [
  { name: "General", icon: Settings },
  { name: "Project Access", icon: Users },
  { name: "Environment Variables", icon: Code2 },
  { name: "Webhooks", icon: Link2 },
  { name: "Integrations", icon: Puzzle },
  { name: "Danger Zone", icon: Trash2 },
] as const;

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(changeEvent, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(changeEvent, onChange);
  };
}

function readSnapshot() {
  try { return window.localStorage.getItem(storageKey); } catch { return null; }
}

function parseSettings(raw: string | null): ProjectSettings {
  if (!raw) return defaults;
  try {
    const value = JSON.parse(raw);
    // Only accept the complete schema written by this page.
    if (!value || typeof value !== "object") return defaults;
    for (const key of Object.keys(defaults) as (keyof ProjectSettings)[]) {
      if (typeof value[key] !== typeof defaults[key]) return defaults;
    }
    if (!["shop", "database", "globe"].includes(value.icon)) return defaults;
    if (![value.members, value.variables, value.webhooks].every(Array.isArray)) return defaults;
    if (!value.members.every((member: Member) => member && typeof member.id === "string" && typeof member.name === "string" && typeof member.email === "string" && ["Owner", "Developer", "Viewer"].includes(member.role))) return defaults;
    if (!value.variables.every((variable: { id: string; key: string; value: string }) => variable && [variable.id, variable.key, variable.value].every(item => typeof item === "string"))) return defaults;
    if (!value.webhooks.every((hook: { id: string; url: string; event: string; enabled: boolean }) => hook && [hook.id, hook.url, hook.event].every(item => typeof item === "string") && typeof hook.enabled === "boolean")) return defaults;
    if (typeof value.integrations?.github !== "boolean" || typeof value.integrations?.slack !== "boolean") return defaults;
    return value as ProjectSettings;
  } catch { return defaults; }
}

function CardHeader({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <div className="mb-5 flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-sm font-semibold text-gray-900 dark:text-slate-100">{title}</h2><p className={`mt-1 text-xs leading-relaxed ${muted}`}>{description}</p></div>{action}</div>;
}

function Field({ label, id, hint, children }: { label: string; id: string; hint?: string; children: ReactNode }) {
  return <div><label htmlFor={id} className="mb-1.5 block text-xs font-medium">{label}</label>{children}{hint && <p id={`${id}-hint`} className={`mt-1.5 text-[11px] leading-relaxed ${muted}`}>{hint}</p>}</div>;
}

function Toggle({ label, description, checked, onChange }: { label: string; description: string; checked: boolean; onChange: () => void }) {
  return <div className="flex items-center justify-between gap-5 py-2"><div><p className="text-xs font-medium">{label}</p><p className={`mt-1 text-[11px] leading-relaxed ${muted}`}>{description}</p></div><button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={onChange} className={`relative h-5 w-9 shrink-0 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 ${checked ? "bg-indigo-600" : "bg-gray-300 dark:bg-slate-600"}`}><span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${checked ? "left-0.5 translate-x-4" : "left-0.5"}`} /></button></div>;
}

export default function SettingsPage() {
  const snapshot = useSyncExternalStore(subscribe, readSnapshot, () => null);
  const saved = useMemo(() => parseSettings(snapshot), [snapshot]);
  const [draft, setDraft] = useState<ProjectSettings | null>(null);
  const settings = draft ?? saved;
  const dirty = draft !== null && JSON.stringify(draft) !== JSON.stringify(saved);
  const [section, setSection] = useState<Section>("General");
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"Developer" | "Viewer">("Developer");
  const [inviteError, setInviteError] = useState("");
  const [dangerAction, setDangerAction] = useState<"reset" | "clear" | null>(null);
  const [confirmation, setConfirmation] = useState("");
  const Icon = settings.icon === "database" ? Database : settings.icon === "globe" ? Globe : ShoppingBag;

  function update<K extends keyof ProjectSettings>(key: K, value: ProjectSettings[K]) {
    setDraft({ ...settings, [key]: value });
    setNotice("");
  }

  function save() {
    if (!settings.name.trim() || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(settings.slug)) {
      setSection("General");
      setNotice("Enter a project name and a slug using lowercase letters, numbers, and hyphens.");
      return;
    }
    const validUrl = (url: string) => { try { return ["https:", "http:"].includes(new URL(url).protocol); } catch { return false; } };
    if (!validUrl(settings.siteUrl) || !validUrl(settings.redirectUrl)) {
      setSection("General");
      setNotice("Enter valid HTTP or HTTPS URLs for your site and redirect URL.");
      return;
    }
    if (settings.variables.some(variable => !/^[A-Z_][A-Z0-9_]*$/.test(variable.key)) || new Set(settings.variables.map(variable => variable.key)).size !== settings.variables.length) {
      setSection("Environment Variables");
      setNotice("Use unique variable names with uppercase letters, numbers, and underscores.");
      return;
    }
    if (settings.webhooks.some(hook => { try { return new URL(hook.url).protocol !== "https:"; } catch { return true; } })) {
      setSection("Webhooks");
      setNotice("Enter a valid HTTPS URL for each webhook.");
      return;
    }
    try {
      window.localStorage.setItem(storageKey, JSON.stringify({ ...settings, name: settings.name.trim() }));
      window.dispatchEvent(new Event(changeEvent));
      setDraft(null);
      setNotice("Changes saved in this browser.");
    } catch { setNotice("Your browser could not save these changes. Your edits are still available on this page."); }
  }

  async function copyUrl() {
    try { await navigator.clipboard.writeText(`https://${settings.slug}.mybaas.com`); setCopied(true); window.setTimeout(() => setCopied(false), 2000); }
    catch { setNotice("Copy is unavailable. Select the public URL and copy it manually."); }
  }

  function addMember() {
    const email = inviteEmail.trim().toLowerCase();
    if (settings.members.some(member => member.email.toLowerCase() === email)) { setInviteError("This person is already a member or has a pending invitation."); return; }
    update("members", [...settings.members, { id: crypto.randomUUID(), name: email.split("@")[0], email, role: inviteRole, pending: true }]);
    setInviteOpen(false);
    setInviteEmail("");
    setInviteError("");
    setNotice("Member added to this preview. Save changes to keep it in this browser. No email was sent.");
  }

  const accessCard = <section className={`${panel} min-w-0 p-5`}>
    <CardHeader title="Project access" description="Manage who can access this project." action={<button type="button" onClick={() => setInviteOpen(true)} className={primary}><Plus className="h-3.5 w-3.5" />Add member</button>} />
    <div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead><tr className={`border-b border-black/5 bg-gray-50 text-[11px] dark:border-white/5 dark:bg-white/[0.02] ${muted}`}><th className="px-2 py-2 font-medium">User</th><th className="px-2 py-2 font-medium">Role</th><th className="px-2 py-2 text-right font-medium">Actions</th></tr></thead><tbody>{settings.members.map((member, index) => <tr key={member.id} className="border-b border-black/5 last:border-0 dark:border-white/5"><td className="px-2 py-3"><div className="flex items-center gap-2.5"><div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white ${["bg-purple-500", "bg-emerald-500", "bg-indigo-500", "bg-blue-500"][index % 4]}`}>{member.name[0]?.toUpperCase()}</div><div><p className="whitespace-nowrap font-medium">{member.name}{member.pending && <span className="ml-2 text-[10px] font-normal text-amber-600 dark:text-amber-400">Pending</span>}</p><p className={`mt-0.5 text-[10px] ${muted}`}>{member.email}</p></div></div></td><td className="px-2 py-3">{member.role === "Owner" ? <span className="rounded bg-indigo-50 px-2 py-1 text-[10px] font-medium text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400">Owner</span> : <select aria-label={`Role for ${member.email}`} value={member.role} onChange={event => update("members", settings.members.map(item => item.id === member.id ? { ...item, role: event.target.value as Member["role"] } : item))} className="rounded-md border border-black/5 bg-transparent px-1.5 py-1 text-[11px] outline-indigo-500 dark:border-white/10 dark:bg-[#0f1117]"><option>Developer</option><option>Viewer</option></select>}</td><td className="px-2 py-3 text-right">{member.role === "Owner" ? <Shield className="ml-auto h-3.5 w-3.5 text-gray-400" aria-label="Project owner" /> : <button type="button" aria-label={`Remove ${member.email}`} onClick={() => update("members", settings.members.filter(item => item.id !== member.id))} className="rounded-md p-1.5 text-gray-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10"><X className="h-3.5 w-3.5" /></button>}</td></tr>)}</tbody></table></div>
    <p className={`mt-3 text-[11px] ${muted}`}>Team changes are local to this preview. No invitations are emailed.</p>
  </section>;

  const dangerCard = <section className={`${panel} p-5`}>
    <CardHeader title="Danger zone" description="Reset or remove the settings saved in this browser." />
    <div className="space-y-3">{([
      { action: "reset", title: "Reset demo settings", description: "Restore the original project details, members, and preferences.", icon: RotateCcw, label: "Reset settings" },
      { action: "clear", title: "Clear local project data", description: "Remove this preview’s saved configuration from this browser.", icon: Trash2, label: "Clear local data" },
    ] as const).map(item => <div key={item.action} className="flex flex-wrap items-center gap-3 rounded-lg border border-rose-100 bg-rose-50/40 p-3 dark:border-rose-500/15 dark:bg-rose-500/5"><div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-100 text-rose-500 dark:bg-rose-500/10"><item.icon className="h-4 w-4" /></div><div className="min-w-0 flex-1"><h3 className="text-xs font-semibold">{item.title}</h3><p className={`mt-1 text-[11px] leading-relaxed ${muted}`}>{item.description}</p></div><button type="button" onClick={() => { setDangerAction(item.action); setConfirmation(""); }} className={`shrink-0 rounded-lg border border-rose-200 px-3 py-2 text-[11px] font-medium focus-visible:outline-2 focus-visible:outline-rose-500 dark:border-rose-500/30 ${item.action === "clear" ? "bg-rose-500 text-white hover:bg-rose-600" : "text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"}`}>{item.label}</button></div>)}</div>
  </section>;

  return (
    <div className="mx-auto max-w-[1400px] pb-10 text-gray-900 dark:text-slate-100">
      <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div className="flex items-start gap-4"><div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-[0.5px] border-indigo-200 bg-indigo-50 text-indigo-600 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-400"><Settings className="h-6 w-6" /></div><div><h1 className="mb-1 text-2xl font-bold leading-tight md:text-3xl">Settings</h1><p className={`max-w-2xl text-sm ${muted}`}>Manage your project settings, configure preferences, and control project access.</p></div></div>
        <div className="flex shrink-0 items-center gap-2">{dirty && <button type="button" onClick={() => { setDraft(null); setNotice("Unsaved changes discarded."); }} className={secondary}>Discard</button>}<button type="submit" form="project-settings" disabled={!dirty} className={primary}><Save className="h-3.5 w-3.5" />Save changes</button></div>
      </div>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-indigo-100 bg-indigo-50/60 px-4 py-2.5 dark:border-indigo-500/15 dark:bg-indigo-500/5"><p className="flex items-center gap-2 text-[11px] text-indigo-600 dark:text-indigo-400"><Info className="h-3.5 w-3.5 shrink-0" />Local preview · changes are saved in this browser.</p><span className={`text-[11px] ${dirty ? "font-medium text-amber-600 dark:text-amber-400" : muted}`}>{dirty ? "Unsaved changes" : "No unsaved changes"}</span></div>
      {notice && <div role="status" className="mb-5 flex items-center justify-between gap-3 rounded-lg border border-black/5 bg-white px-4 py-3 text-xs dark:border-white/10 dark:bg-[#0f1117]"><span>{notice}</span><button type="button" aria-label="Dismiss notification" className="shrink-0 rounded p-1 hover:bg-gray-100 dark:hover:bg-white/5" onClick={() => setNotice("")}><X className="h-3.5 w-3.5" /></button></div>}

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[210px_minmax(0,1fr)]">
        <nav aria-label="Project settings" className={`${panel} flex gap-1 overflow-x-auto p-3 xl:sticky xl:top-0 xl:min-h-[540px] xl:flex-col`}>
          {sections.map(({ name, icon: NavIcon }) => <button key={name} type="button" aria-current={section === name ? "page" : undefined} onClick={() => setSection(name)} className={`flex shrink-0 items-center gap-3 rounded-lg px-3 py-3 text-left text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-indigo-500 ${section === name ? "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400" : `hover:bg-gray-50 dark:hover:bg-white/5 ${muted}`}`}><NavIcon className="h-4 w-4 shrink-0" />{name}</button>)}
        </nav>

        <form id="project-settings" onSubmit={event => { event.preventDefault(); save(); }} className="min-w-0 space-y-4">
          {section === "General" && <>
            <div className="grid gap-4 lg:grid-cols-2">
              <section className={`${panel} p-5`}>
                <CardHeader title="Project information" description="Update your project details and basic configuration." />
                <div className="space-y-4">
                  <Field label="Project name" id="project-name"><input id="project-name" required maxLength={80} value={settings.name} onChange={event => update("name", event.target.value)} className={input} /></Field>
                  <Field label="Project slug" id="project-slug" hint="Used in your project’s public URL. Use lowercase letters, numbers, and hyphens."><input id="project-slug" aria-describedby="project-slug-hint" required pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={63} value={settings.slug} onChange={event => update("slug", event.target.value)} className={input} /></Field>
                  <Field label="Description" id="project-description"><textarea id="project-description" rows={3} maxLength={500} value={settings.description} onChange={event => update("description", event.target.value)} className={`${input} resize-y`} /></Field>
                  <div><p id="project-icon-label" className="mb-2 text-xs font-medium">Project icon</p><div className="flex items-center gap-4"><div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400"><Icon className="h-7 w-7" /></div><div><div role="group" aria-labelledby="project-icon-label" className="flex gap-2">{([{ key: "shop", icon: ShoppingBag, label: "Shopping bag" }, { key: "database", icon: Database, label: "Database" }, { key: "globe", icon: Globe, label: "Globe" }] as const).map(item => <button key={item.key} type="button" aria-label={item.label} aria-pressed={settings.icon === item.key} onClick={() => update("icon", item.key)} className={`rounded-lg border p-2 focus-visible:outline-2 focus-visible:outline-indigo-500 ${settings.icon === item.key ? "border-indigo-300 bg-indigo-50 text-indigo-600 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-400" : "border-black/10 text-gray-400 dark:border-white/10"}`}><item.icon className="h-4 w-4" /></button>)}</div><p className={`mt-2 text-[10px] ${muted}`}>Choose an icon for your project.</p></div></div></div>
                  <Field label="Project region" id="project-region" hint="Choose the region closest to your users."><select id="project-region" aria-describedby="project-region-hint" className={input} value={settings.region} onChange={event => update("region", event.target.value)}><option value="eu-central-1">Frankfurt (EU Central)</option><option value="eu-west-1">Dublin (EU West)</option><option value="us-east-1">Virginia (US East)</option><option value="ap-southeast-1">Singapore (Asia Pacific)</option></select></Field>
                  <div className="flex flex-wrap items-center gap-2 pt-1 text-xs"><span className="font-medium">Project status</span><span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${settings.maintenance ? "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400" : "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400"}`}>{settings.maintenance ? "Maintenance" : "Active"}</span><span className={`text-[10px] ${muted}`}>Preview configuration</span></div>
                </div>
              </section>
              <section className={`${panel} p-5`}>
                <CardHeader title="Project configuration" description="Core configuration for your application." />
                <div className="space-y-4">
                  <Field label="Public URL" id="project-public-url" hint="Your project’s example public endpoint."><div className="flex gap-2"><input id="project-public-url" readOnly value={`https://${settings.slug}.mybaas.com`} className={`${input} min-w-0 !bg-gray-50 text-xs dark:!bg-white/[0.03]`} /><button type="button" aria-label={copied ? "Public URL copied" : "Copy public URL"} onClick={copyUrl} className={`${secondary} !px-2.5`}>{copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}</button></div></Field>
                  <Field label="Default redirect URL" id="project-redirect" hint="Used for authentication callbacks."><input id="project-redirect" type="url" required aria-describedby="project-redirect-hint" value={settings.redirectUrl} onChange={event => update("redirectUrl", event.target.value)} className={`${input} !text-xs`} /></Field>
                  <Field label="Site URL" id="project-site" hint="Used in emails and for CORS configuration."><input id="project-site" type="url" required aria-describedby="project-site-hint" value={settings.siteUrl} onChange={event => update("siteUrl", event.target.value)} className={`${input} !text-xs`} /></Field>
                  <div className="space-y-3 pt-2">
                    <Toggle label="Enable analytics" description="Collect anonymous usage data for your project." checked={settings.analytics} onChange={() => update("analytics", !settings.analytics)} />
                    <Toggle label="Enable log retention" description="Keep project logs for 30 days." checked={settings.logs} onChange={() => update("logs", !settings.logs)} />
                    <Toggle label="Maintenance mode" description="Temporarily pause access to your application." checked={settings.maintenance} onChange={() => update("maintenance", !settings.maintenance)} />
                    <Toggle label="Enable SSL" description="Automatically provision SSL certificates." checked={settings.ssl} onChange={() => update("ssl", !settings.ssl)} />
                  </div>
                </div>
              </section>
            </div>
            <div className="grid items-start gap-4 2xl:grid-cols-2">{accessCard}{dangerCard}</div>
          </>}

          {section === "Project Access" && accessCard}

          {section === "Environment Variables" && <section className={`${panel} p-5`}>
            <CardHeader title="Environment variables" description="Preview the environment configuration for your project. Use sample values here; this is browser-local storage." action={<button type="button" className={secondary} onClick={() => update("variables", [...settings.variables, { id: crypto.randomUUID(), key: "", value: "" }])}><Plus className="h-3.5 w-3.5" />Add variable</button>} />
            <div className="space-y-3">{settings.variables.map(variable => <div key={variable.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"><div><label htmlFor={`key-${variable.id}`} className={`mb-1.5 block text-[11px] ${muted}`}>Name</label><input id={`key-${variable.id}`} placeholder="APP_ENV" required pattern="[A-Z_][A-Z0-9_]*" value={variable.key} onChange={event => update("variables", settings.variables.map(item => item.id === variable.id ? { ...item, key: event.target.value } : item))} className={`${input} font-mono !text-xs`} /></div><div className="col-start-1 row-start-2 sm:col-start-auto sm:row-start-auto"><label htmlFor={`value-${variable.id}`} className={`mb-1.5 block text-[11px] ${muted}`}>Sample value</label><input id={`value-${variable.id}`} placeholder="production" value={variable.value} onChange={event => update("variables", settings.variables.map(item => item.id === variable.id ? { ...item, value: event.target.value } : item))} className={`${input} font-mono !text-xs`} /></div><button type="button" aria-label={`Remove variable ${variable.key || "unnamed"}`} onClick={() => update("variables", settings.variables.filter(item => item.id !== variable.id))} className={`${secondary} col-start-2 row-start-2 !p-2.5 text-rose-500 sm:col-start-auto sm:row-start-auto`}><Trash2 className="h-4 w-4" /></button></div>)}</div>
            {!settings.variables.length && <p className={`rounded-lg border border-dashed border-black/10 p-8 text-center text-xs dark:border-white/10 ${muted}`}>No environment variables yet. Add a variable to get started.</p>}
          </section>}

          {section === "Webhooks" && <section className={`${panel} p-5`}>
            <CardHeader title="Webhooks" description="Configure example endpoints for project events. This preview does not send HTTP requests." action={<button type="button" className={secondary} onClick={() => update("webhooks", [...settings.webhooks, { id: crypto.randomUUID(), url: "", event: "database.insert", enabled: true }])}><Plus className="h-3.5 w-3.5" />Add webhook</button>} />
            <div className="space-y-4">{settings.webhooks.map(hook => <div key={hook.id} className="space-y-3 rounded-xl border border-black/5 p-4 dark:border-white/10"><div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_180px]"><Field label="Endpoint URL" id={`hook-${hook.id}`}><input id={`hook-${hook.id}`} type="url" required placeholder="https://your-app.com/api/webhook" value={hook.url} onChange={event => update("webhooks", settings.webhooks.map(item => item.id === hook.id ? { ...item, url: event.target.value } : item))} className={`${input} !text-xs`} /></Field><Field label="Event" id={`hook-event-${hook.id}`}><select id={`hook-event-${hook.id}`} value={hook.event} onChange={event => update("webhooks", settings.webhooks.map(item => item.id === hook.id ? { ...item, event: event.target.value } : item))} className={`${input} !text-xs`}><option value="database.insert">Database insert</option><option value="database.update">Database update</option><option value="auth.signup">User signup</option></select></Field></div><div className="flex items-center justify-between gap-3"><Toggle label="Enabled" description="Include this endpoint in your configuration." checked={hook.enabled} onChange={() => update("webhooks", settings.webhooks.map(item => item.id === hook.id ? { ...item, enabled: !item.enabled } : item))} /><button type="button" className={secondary} aria-label={`Remove webhook ${hook.url || "unnamed"}`} onClick={() => update("webhooks", settings.webhooks.filter(item => item.id !== hook.id))}><Trash2 className="h-3.5 w-3.5" /></button></div></div>)}</div>
            {!settings.webhooks.length && <div className={`flex flex-col items-center rounded-xl border border-dashed border-black/10 px-5 py-12 text-center dark:border-white/10 ${muted}`}><Link2 className="mb-3 h-7 w-7 text-indigo-300" /><p className="text-sm font-medium text-gray-700 dark:text-slate-300">No webhooks configured</p><p className="mt-1 text-xs">Add an endpoint to preview your event delivery setup.</p></div>}
          </section>}

          {section === "Integrations" && <section className={`${panel} p-5`}>
            <CardHeader title="Integrations" description="Choose the services you would like to use with your project. Account connections require a backend integration." />
            <div className="grid gap-4 sm:grid-cols-2">{([{ key: "github", name: "GitHub", description: "Keep your project connected to your source code.", icon: Code2 }, { key: "slack", name: "Slack", description: "Bring project notifications into your team’s workspace.", icon: Mail }] as const).map(item => <div key={item.key} className="rounded-xl border border-black/5 p-4 dark:border-white/10"><div className="mb-3 flex items-center gap-3"><div className="rounded-lg bg-indigo-50 p-2.5 text-indigo-500 dark:bg-indigo-500/10"><item.icon className="h-5 w-5" /></div><h3 className="text-sm font-semibold">{item.name}</h3></div><p className={`mb-4 min-h-10 text-xs leading-relaxed ${muted}`}>{item.description}</p><Toggle label="Include in configuration" description={settings.integrations[item.key] ? "Selected · account not connected" : "Not configured"} checked={settings.integrations[item.key]} onChange={() => update("integrations", { ...settings.integrations, [item.key]: !settings.integrations[item.key] })} /></div>)}</div>
          </section>}

          {section === "Danger Zone" && dangerCard}
        </form>
      </div>

      <Dialog open={inviteOpen} onOpenChange={open => { setInviteOpen(open); setInviteError(""); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add a team member</DialogTitle><DialogDescription>Preview project access. No invitation email will be sent.</DialogDescription></DialogHeader>
          <form onSubmit={event => { event.preventDefault(); addMember(); }} className="space-y-4">
            <Field label="Email address" id="member-email"><input id="member-email" type="email" required autoComplete="email" value={inviteEmail} onChange={event => { setInviteEmail(event.target.value); setInviteError(""); }} placeholder="teammate@example.com" className={input} /></Field>
            <Field label="Role" id="member-role"><select id="member-role" value={inviteRole} onChange={event => setInviteRole(event.target.value as "Developer" | "Viewer")} className={input}><option>Developer</option><option>Viewer</option></select></Field>
            <p className={`text-xs ${muted}`}>{inviteRole === "Developer" ? "Developers can manage project resources and configuration." : "Viewers can inspect project resources without making changes."}</p>
            {inviteError && <p role="alert" className="text-xs text-rose-600">{inviteError}</p>}
            <div className="flex justify-end gap-2"><button type="button" onClick={() => setInviteOpen(false)} className={secondary}>Cancel</button><button type="submit" className={primary}><Plus className="h-3.5 w-3.5" />Add member</button></div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={dangerAction !== null} onOpenChange={open => { if (!open) setDangerAction(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>{dangerAction === "reset" ? "Reset demo settings?" : "Clear local project data?"}</DialogTitle><DialogDescription>{dangerAction === "reset" ? "Your local settings and unsaved edits will be replaced with the demo defaults." : "This removes saved settings and unsaved edits from this preview. The demo will return to its default configuration."} Your actual backend and project data are unaffected.</DialogDescription></DialogHeader>
          <form className="space-y-4" onSubmit={event => {
            event.preventDefault();
            if (confirmation !== settings.slug) return;
            try {
              if (dangerAction === "reset") window.localStorage.setItem(storageKey, JSON.stringify(defaults));
              else window.localStorage.removeItem(storageKey);
              window.dispatchEvent(new Event(changeEvent));
              setDraft(null);
              setDangerAction(null);
              setNotice(dangerAction === "reset" ? "Demo settings restored." : "Local project settings cleared.");
            } catch { setNotice("Your browser could not update local storage. No settings were removed."); setDangerAction(null); }
          }}>
            <Field label={`Type ${settings.slug} to confirm`} id="danger-confirmation"><input id="danger-confirmation" autoComplete="off" required value={confirmation} onChange={event => setConfirmation(event.target.value)} className={input} /></Field>
            <div className="flex justify-end gap-2"><button type="button" onClick={() => setDangerAction(null)} className={secondary}>Cancel</button><button type="submit" disabled={confirmation !== settings.slug} className="rounded-lg bg-rose-500 px-4 py-2 text-xs font-medium text-white hover:bg-rose-600 disabled:cursor-not-allowed disabled:opacity-40">{dangerAction === "reset" ? "Reset settings" : "Clear local data"}</button></div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
