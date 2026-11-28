"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import {
  ArrowRight, BookOpen, Check, ChevronDown, ChevronRight, ClipboardList, Copy,
  Database, Download, FileText, Folder, HelpCircle, Layers, LifeBuoy,
  MessageSquare, Plus, Radio, Search, Shield, Trash2, Wrench, X,
} from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { articles, docHref } from "@/lib/docs";

const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500";
const muted = "text-gray-500 dark:text-slate-400";
const panel = "rounded-xl border border-black/[0.06] bg-white dark:border-white/[0.07] dark:bg-[#0f1625]";
const input = "w-full rounded-lg border border-black/10 bg-white px-3 py-2.5 text-xs text-gray-800 outline-none transition-colors placeholder:text-gray-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/10 dark:border-white/10 dark:bg-[#0b1120] dark:text-slate-200";
const secondary = `inline-flex items-center justify-center gap-2 rounded-lg border border-black/10 px-3 py-2 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-50 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5 ${focus}`;

const topics = [
  { name: "Database", icon: Database, description: "Tables, records, and data", href: "/docs/database" },
  { name: "Authentication", icon: Shield, description: "Users and sign-in flows", href: "/docs/authentication" },
  { name: "Storage", icon: Folder, description: "Files, folders, and uploads", href: "/docs/storage" },
  { name: "Real-time", icon: Radio, description: "Events and connections", href: "/docs/realtime" },
];
const categories = ["All topics", "Getting started", "Database", "Authentication", "Storage", "Real-time", "Settings"];
const faqs = [
  { id: "start", category: "Getting started", question: "How do I get started with MyBaaS?", answer: "Follow the quickstart to run the app locally, open the dashboard, and explore the E-commerce App example. You can inspect sample records, configure your project preview, and try the real-time event simulator.", href: "/docs/quickstart", label: "Follow the quickstart" },
  { id: "preview", category: "Getting started", question: "Is my workspace connected to a live backend?", answer: "This workspace is a frontend preview. Resource lists and metrics use sample data, the real-time stream is simulated, and settings are saved in your browser. Live database operations, authentication, file uploads, and account integrations need a connected backend.", href: "/docs/integration", label: "Read integration notes" },
  { id: "data", category: "Database", question: "Why aren’t my database changes being saved?", answer: "The Database page displays sample tables and records. Its mutation, query, and backup controls are preview interfaces. They need implemented backend endpoints before they can update a database.", href: "/docs/database", label: "Explore the database guide" },
  { id: "login", category: "Authentication", question: "Why can’t I sign in or create an account?", answer: "The current sign-in and sign-up forms demonstrate the interface and prevent submission. They do not create accounts or authenticate users. Google and GitHub sign-in also require provider configuration and a backend authentication flow.", href: "/docs/authentication", label: "Understand authentication" },
  { id: "files", category: "Storage", question: "How do uploads and file sharing work?", answer: "The Storage page illustrates a file browser with sample files, folders, usage metrics, and file details. A storage service and permissions must be connected before upload, download, deletion, and sharing controls can operate on real assets.", href: "/docs/storage", label: "Read the storage guide" },
  { id: "events", category: "Real-time", question: "Why is my real-time event feed empty?", answer: "Check that the demo stream is connected and not paused, then reset table and event-type filters. New sample events arrive every four seconds. You can also select Send test event to add a message immediately. Changing source tabs filters the retained event history.", href: "/dashboard/realtime", label: "Open the event simulator" },
  { id: "settings", category: "Settings", question: "Where are my project settings saved?", answer: "Select Save changes to store your project configuration in this browser. Use the same browser profile and origin to see it after a reload. Clearing site data removes saved settings. These changes do not update a deployed application or a backend service.", href: "/docs/settings", label: "Learn about settings" },
  { id: "members", category: "Settings", question: "Why didn’t my teammate receive an invitation?", answer: "Team entries in Project Access are local preview data. Adding a member does not send an email or grant backend permissions. Save changes to keep the entry in this browser while you preview your team configuration.", href: "/dashboard/settings", label: "Open project settings" },
  { id: "clipboard", category: "Getting started", question: "What if a copy button doesn’t work?", answer: "Clipboard actions require browser access to the clipboard. If copying is unavailable, select the visible code, URL, or event payload and copy it manually. Support drafts can also be downloaded as Markdown files.", href: "/docs/integration#troubleshooting", label: "More troubleshooting tips" },
  { id: "support", category: "Getting started", question: "How do I share a support request?", answer: "Use the request form to describe your issue and save a draft locally. Open the draft to copy or download a Markdown report, then share it through your team’s existing support channel. This preview does not send requests or create tickets in an external service.", href: "#support-request", label: "Prepare a request" },
];

type SupportDraft = { id: string; createdAt: string; email: string; project: string; category: string; priority: string; subject: string; details: string };
const storageKey = "mybaas.support-drafts.v1";
const changeEvent = "mybaas-support-drafts-changed";
function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(changeEvent, callback);
  return () => { window.removeEventListener("storage", callback); window.removeEventListener(changeEvent, callback); };
}
function getSnapshot() { try { return localStorage.getItem(storageKey); } catch { return null; } }
function parseDrafts(raw: string | null): SupportDraft[] {
  try {
    const value: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is SupportDraft => item && typeof item === "object" && ["id", "createdAt", "email", "project", "category", "priority", "subject", "details"].every(key => typeof item[key] === "string")).slice(0, 10);
  } catch { return []; }
}
function formatDraft(draft: SupportDraft) {
  return `# ${draft.subject}\n\nLocal support draft — not submitted\n\n- Reference: ${draft.id}\n- Created: ${draft.createdAt} (UTC)\n- Contact: ${draft.email}\n- Project: ${draft.project}\n- Topic: ${draft.category}\n- Priority: ${draft.priority}\n\n## Issue details\n\n${draft.details}\n`;
}

export function SupportCenter() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All topics");
  const [openFaq, setOpenFaq] = useState<string | null>("start");
  const [email, setEmail] = useState("");
  const [project, setProject] = useState("E-commerce App");
  const [requestCategory, setRequestCategory] = useState("General question");
  const [priority, setPriority] = useState("Normal");
  const [subject, setSubject] = useState("");
  const [details, setDetails] = useState("");
  const [notice, setNotice] = useState("");
  const [selected, setSelected] = useState<SupportDraft | null>(null);
  const [copied, setCopied] = useState(false);
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, () => null);
  const drafts = useMemo(() => parseDrafts(snapshot), [snapshot]);
  const normalizedQuery = query.trim().toLowerCase();
  const visibleFaqs = faqs.filter(faq => (category === "All topics" || faq.category === category) && `${faq.question} ${faq.answer} ${faq.category}`.toLowerCase().includes(normalizedQuery));
  const matchingGuides = normalizedQuery ? articles.filter(article => `${article.title} ${article.description}`.toLowerCase().includes(normalizedQuery)).slice(0, 3) : [];

  function persist(next: SupportDraft[]) {
    try { localStorage.setItem(storageKey, JSON.stringify(next)); window.dispatchEvent(new Event(changeEvent)); return true; }
    catch { setNotice("Your browser could not save the draft. Keep this page open and copy or download your request instead."); return false; }
  }

  function createDraft() {
    if (!subject.trim() || !details.trim() || !project.trim()) { setNotice("Enter a project, subject, and description for your request."); return; }
    const draft: SupportDraft = { id: `SUP-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, createdAt: new Date().toISOString(), email: email.trim(), project: project.trim(), category: requestCategory, priority, subject: subject.trim(), details: details.trim() };
    const saved = persist([draft, ...drafts].slice(0, 10));
    setSelected(draft);
    setCopied(false);
    if (saved) { setNotice("Draft saved in this browser. Download or copy it to share with your team; it has not been submitted."); setSubject(""); setDetails(""); }
  }

  function download(draft: SupportDraft) {
    const url = URL.createObjectURL(new Blob([formatDraft(draft)], { type: "text/markdown;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = `${draft.id.toLowerCase()}.md`;
    document.body.appendChild(anchor); anchor.click(); anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function copy(draft: SupportDraft) {
    try { await navigator.clipboard.writeText(formatDraft(draft)); setCopied(true); }
    catch { setNotice("Clipboard access is unavailable. Download the draft or select its text to copy it manually."); }
  }

  return <div className="min-h-screen bg-[#fafbfe] font-sans text-gray-900 selection:bg-indigo-100 dark:bg-[#0b1120] dark:text-slate-100">
    <a href="#support-content" className="sr-only fixed left-4 top-3 z-50 rounded-lg bg-indigo-600 px-4 py-2 text-sm text-white focus:not-sr-only">Skip to content</a>
    <header className="sticky top-0 z-30 border-b border-black/5 bg-white/95 backdrop-blur-md dark:border-white/5 dark:bg-[#0b1120]/95"><div className="mx-auto flex h-16 max-w-[1280px] items-center gap-3 px-4 sm:px-6 lg:px-8">
      <Link href="/" className={`flex items-center gap-2 ${focus}`}><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-400 to-indigo-700 text-white"><Layers className="h-4 w-4" /></span><span className="text-base font-bold tracking-tight">MyBaaS</span></Link><span className="mx-1 hidden h-5 w-px bg-gray-200 sm:block dark:bg-white/10" /><span className={`hidden text-xs font-medium sm:block ${muted}`}>Help center</span>
      <nav aria-label="Support navigation" className="ml-auto flex items-center gap-3 sm:gap-5"><Link href="/docs" className={`text-xs font-medium hover:text-indigo-600 ${muted} ${focus}`}>Docs</Link><span aria-current="page" className="hidden text-xs font-semibold text-indigo-600 sm:block dark:text-indigo-400">Support</span><ThemeToggle /><Link href="/dashboard" className={`inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-700 ${focus}`}>Dashboard<ArrowRight className="hidden h-3.5 w-3.5 sm:block" /></Link></nav>
    </div></header>

    <main id="support-content" tabIndex={-1}>
      <section className="relative overflow-hidden border-b border-indigo-100/60 bg-gradient-to-b from-indigo-50/80 to-[#fafbfe] px-5 pb-16 pt-12 text-center sm:pt-16 dark:border-indigo-500/10 dark:from-indigo-500/[0.08] dark:to-[#0b1120]">
        <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-32 h-80 w-80 rounded-full border-[40px] border-indigo-100/30 dark:border-indigo-500/[0.03]" />
        <div className="relative mx-auto max-w-2xl"><span className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-indigo-100 bg-white/80 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-indigo-600 dark:border-indigo-500/20 dark:bg-indigo-500/5 dark:text-indigo-400"><LifeBuoy className="h-3.5 w-3.5" />MyBaaS support</span><h1 className="text-3xl font-bold tracking-tight sm:text-4xl">How can we help you?</h1><p className={`mx-auto mt-4 max-w-lg text-sm leading-6 ${muted}`}>Find an answer, explore the guides, or put together a support request. Let’s get you back to building.</p>
          <div className="relative mx-auto mt-7 max-w-xl"><Search className="pointer-events-none absolute left-4 top-4 h-4 w-4 text-indigo-400" /><label htmlFor="help-search" className="sr-only">Search help topics</label><input id="help-search" type="search" placeholder="Search for answers, guides, or a feature..." value={query} onChange={event => { setQuery(event.target.value); setCategory("All topics"); }} className="h-12 w-full rounded-xl border border-indigo-100 bg-white pl-11 pr-4 text-sm shadow-sm shadow-indigo-100/30 outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/5 dark:border-white/10 dark:bg-[#0f1625] dark:shadow-none" /></div>
          <div className={`mt-3 flex flex-wrap justify-center gap-1.5 text-[11px] ${muted}`}><span>Popular:</span>{["Real-time", "Settings", "Authentication"].map(term => <button key={term} onClick={() => { setQuery(term); setCategory("All topics"); }} className={`rounded px-1 text-indigo-600 hover:underline dark:text-indigo-400 ${focus}`}>{term}</button>)}</div>
        </div>
      </section>

      <div className="mx-auto max-w-[1280px] px-4 pb-12 sm:px-6 lg:px-8">
        <div className="relative -mt-6 grid gap-4 md:grid-cols-3">
          {[
            { title: "Read the documentation", description: "Step-by-step guides for every part of your workspace.", label: "Explore the guides", href: "/docs", icon: BookOpen, color: "bg-indigo-50 text-indigo-500 dark:bg-indigo-500/10" },
            { title: "Find a quick answer", description: "Troubleshoot common issues and understand the preview.", label: "Browse common questions", href: "#common-questions", icon: Wrench, color: "bg-blue-50 text-blue-500 dark:bg-blue-500/10" },
            { title: "Prepare a support request", description: "Capture the details and download a report to share.", label: "Create a draft", href: "#support-request", icon: MessageSquare, color: "bg-violet-50 text-violet-500 dark:bg-violet-500/10" },
          ].map(item => <Link key={item.title} href={item.href} className={`${panel} group p-5 transition-colors hover:border-indigo-200 dark:hover:border-indigo-500/30 ${focus}`}><div className={`mb-4 flex h-10 w-10 items-center justify-center rounded-xl ${item.color}`}><item.icon className="h-5 w-5" /></div><h2 className="text-sm font-semibold">{item.title}</h2><p className={`mt-2 text-xs leading-5 ${muted}`}>{item.description}</p><span className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400">{item.label}<ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-1" /></span></Link>)}
        </div>

        {matchingGuides.length > 0 && <section aria-label="Matching documentation" className="mt-7"><h2 className="mb-3 text-xs font-semibold">Matching guides</h2><div className="grid gap-3 sm:grid-cols-3">{matchingGuides.map(article => <Link key={article.slug} href={docHref(article.slug)} className={`${panel} flex items-center gap-3 p-4 text-xs hover:border-indigo-200 ${focus}`}><BookOpen className="h-4 w-4 shrink-0 text-indigo-500" /><span>{article.title}</span><ChevronRight className="ml-auto h-3 w-3 text-gray-400" /></Link>)}</div></section>}

        <section className="my-9"><div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-semibold">Browse by topic</h2><Link href="/docs" className={`flex items-center gap-1 text-[11px] text-indigo-600 dark:text-indigo-400 ${focus}`}>All documentation<ArrowRight className="h-3 w-3" /></Link></div><div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{topics.map(topic => <button key={topic.name} onClick={() => { setQuery(""); setCategory(topic.name); document.getElementById("common-questions")?.scrollIntoView({ behavior: "smooth" }); }} className={`${panel} group flex items-start gap-3 p-4 text-left transition-colors hover:border-indigo-200 dark:hover:border-indigo-500/30 ${focus}`}><topic.icon className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" /><span><span className="block text-xs font-semibold">{topic.name}</span><span className={`mt-1 block text-[11px] leading-5 ${muted}`}>{topic.description}</span></span></button>)}</div></section>

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <section id="common-questions" className="min-w-0 scroll-mt-24"><div className="mb-4 flex items-start gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-500 dark:bg-indigo-500/10"><HelpCircle className="h-4 w-4" /></span><div><h2 className="text-lg font-semibold tracking-tight">Common questions</h2><p className={`mt-1 text-xs ${muted}`}>A little clarity to keep you moving.</p></div></div>
            <div className="mb-4 flex gap-2 overflow-x-auto pb-2" aria-label="Filter questions by topic">{categories.map(item => <button key={item} aria-pressed={category === item} onClick={() => setCategory(item)} className={`shrink-0 rounded-lg border px-3 py-2 text-[11px] transition-colors ${focus} ${category === item ? "border-indigo-200 bg-indigo-50 font-medium text-indigo-600 dark:border-indigo-500/20 dark:bg-indigo-500/10 dark:text-indigo-400" : "border-black/5 bg-white text-gray-500 hover:border-indigo-100 dark:border-white/5 dark:bg-[#0f1625] dark:text-slate-400"}`}>{item}</button>)}</div>
            <p role="status" aria-live="polite" className={`mb-3 text-[10px] ${muted}`}>{visibleFaqs.length} {visibleFaqs.length === 1 ? "answer" : "answers"}{normalizedQuery ? ` matching “${query.trim()}”` : ` · ${category}`}</p>
            <div className={`${panel} overflow-hidden`}>{visibleFaqs.length ? visibleFaqs.map(faq => <div key={faq.id} className="border-b border-black/5 last:border-0 dark:border-white/5"><h3><button id={`question-${faq.id}`} aria-expanded={openFaq === faq.id} aria-controls={`answer-${faq.id}`} onClick={() => setOpenFaq(openFaq === faq.id ? null : faq.id)} className={`flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-xs font-medium transition-colors hover:bg-gray-50 dark:hover:bg-white/[0.02] ${focus}`}>{faq.question}<ChevronDown className={`h-4 w-4 shrink-0 text-gray-400 transition-transform ${openFaq === faq.id ? "rotate-180 text-indigo-500" : ""}`} /></button></h3><div id={`answer-${faq.id}`} role="region" aria-labelledby={`question-${faq.id}`} hidden={openFaq !== faq.id} className="px-5 pb-5"><p className={`text-xs leading-6 ${muted}`}>{faq.answer}</p><Link href={faq.href} className={`mt-3 inline-flex items-center gap-1.5 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 ${focus}`}>{faq.label}<ArrowRight className="h-3 w-3" /></Link></div></div>) : <div className="px-5 py-10 text-center"><Search className="mx-auto mb-3 h-7 w-7 text-indigo-200" /><h3 className="text-sm font-medium">No matching answers</h3><p className={`mt-2 text-xs ${muted}`}>Try another keyword, or prepare a support request.</p><button onClick={() => { setQuery(""); setCategory("All topics"); }} className={`mt-4 text-xs font-medium text-indigo-600 dark:text-indigo-400 ${focus}`}>Clear filters</button></div>}</div>
            <div className="mt-4 flex items-start gap-3 rounded-xl border border-indigo-100 bg-indigo-50/40 p-4 dark:border-indigo-500/15 dark:bg-indigo-500/5"><BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" /><div><p className="text-xs font-medium">Prefer a walkthrough?</p><p className={`mt-1 text-[11px] leading-5 ${muted}`}>The quickstart walks you through your project and its first event.</p><Link href="/docs/quickstart" className={`mt-2 inline-flex items-center gap-1.5 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 ${focus}`}>Read the quickstart<ArrowRight className="h-3 w-3" /></Link></div></div>
          </section>

          <div className="min-w-0 space-y-5">
            <section id="support-request" className={`${panel} scroll-mt-24 p-5 sm:p-6`}><div className="mb-5 flex items-start gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-500 dark:bg-indigo-500/10"><ClipboardList className="h-4 w-4" /></span><div><h2 className="text-lg font-semibold tracking-tight">Tell us what’s happening</h2><p className={`mt-1 text-xs leading-5 ${muted}`}>Save a draft, then download or copy it to share. Requests are not sent from this preview.</p></div></div>
              <form onSubmit={event => { event.preventDefault(); createDraft(); }} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2"><div><label htmlFor="support-email" className="mb-1.5 block text-xs font-medium">Your email</label><input id="support-email" type="email" autoComplete="email" required maxLength={254} value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com" className={input} /></div><div><label htmlFor="support-project" className="mb-1.5 block text-xs font-medium">Project</label><input id="support-project" required maxLength={80} value={project} onChange={event => setProject(event.target.value)} className={input} /></div></div>
                <div className="grid grid-cols-2 gap-4"><div><label htmlFor="support-category" className="mb-1.5 block text-xs font-medium">Topic</label><select id="support-category" value={requestCategory} onChange={event => setRequestCategory(event.target.value)} className={input}><option>General question</option>{categories.filter(item => item !== "All topics").map(item => <option key={item}>{item}</option>)}<option>Bug report</option><option>Feature request</option></select></div><div><label htmlFor="support-priority" className="mb-1.5 block text-xs font-medium">Priority</label><select id="support-priority" value={priority} onChange={event => setPriority(event.target.value)} className={input}><option>Low</option><option>Normal</option><option>High</option></select></div></div>
                <div><label htmlFor="support-subject" className="mb-1.5 block text-xs font-medium">Subject</label><input id="support-subject" required maxLength={120} value={subject} onChange={event => setSubject(event.target.value)} placeholder="A short summary of your question" className={input} /></div>
                <div><label htmlFor="support-details" className="mb-1.5 block text-xs font-medium">How can we help?</label><textarea id="support-details" required minLength={20} maxLength={5000} rows={5} aria-describedby="support-details-hint" value={details} onChange={event => setDetails(event.target.value)} placeholder="Describe what happened, what you expected, and the steps to reproduce it..." className={`${input} resize-y leading-6`} /><div id="support-details-hint" className={`mt-1.5 flex justify-between gap-3 text-[10px] ${muted}`}><span>Include useful context, but leave out passwords and API keys.</span><span className="shrink-0 tabular-nums">{details.length}/5000</span></div></div>
                <button type="submit" className={`flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-3 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 ${focus}`}><Plus className="h-3.5 w-3.5" />Create support draft</button><p className={`text-center text-[10px] leading-5 ${muted}`}>Stored in this browser · no email or ticket is sent</p>
              </form>
            </section>

            <section className={`${panel} p-5`}><div className="mb-4 flex items-center justify-between gap-3"><h2 className="text-sm font-semibold">Your support drafts</h2><span className={`rounded-full bg-gray-50 px-2 py-1 text-[10px] dark:bg-white/5 ${muted}`}>{drafts.length}/10</span></div>{drafts.length ? <><div className="space-y-2">{drafts.map(draft => <div key={draft.id} className="flex items-center gap-2 rounded-lg border border-black/5 p-3 dark:border-white/5"><button onClick={() => { setSelected(draft); setCopied(false); }} className={`min-w-0 flex-1 text-left ${focus}`}><span className="block truncate text-xs font-medium">{draft.subject}</span><span className={`mt-1 block text-[10px] ${muted}`}>{draft.category} · {draft.priority} priority · Local draft</span></button><button type="button" aria-label={`Download ${draft.subject}`} className="rounded p-1.5 text-gray-400 hover:bg-indigo-50 hover:text-indigo-500 dark:hover:bg-indigo-500/10" onClick={() => download(draft)}><Download className="h-3.5 w-3.5" /></button><button type="button" aria-label={`Remove draft ${draft.subject}`} className="rounded p-1.5 text-gray-400 hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-500/10" onClick={() => { if (persist(drafts.filter(item => item.id !== draft.id))) setNotice("Local draft removed."); }}><Trash2 className="h-3.5 w-3.5" /></button></div>)}</div><p className={`mt-3 text-[10px] ${muted}`}>Keeps your 10 most recent drafts in this browser.</p></> : <div className={`flex items-start gap-3 rounded-lg bg-gray-50 p-4 dark:bg-white/[0.02] ${muted}`}><FileText className="mt-0.5 h-5 w-5 shrink-0 text-indigo-300" /><div><p className="text-xs font-medium">No drafts yet</p><p className="mt-1 text-[11px] leading-5">Create a request above to keep the details handy.</p></div></div>}</section>
          </div>
        </div>

        <footer className={`mt-12 flex flex-wrap items-center justify-between gap-3 border-t border-black/5 pt-6 text-[11px] dark:border-white/5 ${muted}`}><span>MyBaaS · A little help for your next big thing.</span><div className="flex gap-5"><Link href="/docs" className={`hover:text-indigo-500 ${focus}`}>Documentation</Link><Link href="/dashboard" className={`hover:text-indigo-500 ${focus}`}>Back to workspace</Link></div></footer>
      </div>
    </main>

    <div role="status" aria-live="polite" className={notice ? "fixed bottom-5 left-1/2 z-50 flex w-max max-w-[calc(100%-2rem)] -translate-x-1/2 items-start gap-3 rounded-xl bg-gray-900 px-4 py-3 text-xs leading-5 text-white shadow-lg dark:bg-slate-100 dark:text-gray-900" : "sr-only"}><span>{notice}</span>{notice && <button aria-label="Dismiss notification" className="mt-0.5 shrink-0" onClick={() => setNotice("")}><X className="h-3.5 w-3.5" /></button>}</div>
    <Dialog open={selected !== null} onOpenChange={open => { if (!open) setSelected(null); }}><DialogContent className="sm:max-w-xl"><DialogHeader><DialogTitle>Support draft</DialogTitle><DialogDescription>Saved locally when browser storage is available. Copy or download this report to share; it has not been submitted.</DialogDescription></DialogHeader>{selected && <><div className="flex flex-wrap gap-2 text-[10px]"><span className="rounded-full bg-indigo-50 px-2 py-1 font-medium text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400">{selected.id}</span><span className={`rounded-full bg-gray-50 px-2 py-1 dark:bg-white/5 ${muted}`}>{selected.priority} priority</span></div><pre tabIndex={0} className={`max-h-[45dvh] overflow-auto whitespace-pre-wrap break-words rounded-lg bg-gray-50 p-4 font-mono text-[11px] leading-6 text-gray-600 dark:bg-[#0b1120] dark:text-slate-300 ${focus}`}>{formatDraft(selected)}</pre><div className="flex flex-wrap justify-end gap-2"><button type="button" onClick={() => copy(selected)} className={secondary}>{copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}{copied ? "Copied" : "Copy report"}</button><button type="button" onClick={() => download(selected)} className={`inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-700 ${focus}`}><Download className="h-3.5 w-3.5" />Download draft</button></div></>}</DialogContent></Dialog>
  </div>;
}
