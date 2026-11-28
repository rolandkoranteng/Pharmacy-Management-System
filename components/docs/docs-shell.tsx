"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft, ArrowRight, BookOpen, Check, ChevronRight, Clock3, Code2,
  Copy, Database, Folder, Info, Key, Layers, LayoutDashboard, Menu,
  Radio, Search, Settings, Shield, Terminal, ThumbsDown, ThumbsUp, Zap,
} from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { articles, docHref } from "@/lib/docs";
import type { DocArticle, DocSection } from "@/lib/docs";

const icons = { book: BookOpen, terminal: Terminal, layers: Layers, database: Database, shield: Shield, folder: Folder, radio: Radio, key: Key, settings: Settings, code: Code2 };
const muted = "text-gray-500 dark:text-slate-400";
const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500";
const groups = ["Getting started", "Build your backend", "Reference"] as const;

function CodeBlock({ examples }: { examples: NonNullable<DocSection["code"]> }) {
  const [index, setIndex] = useState(0);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState(false);
  const example = examples[index];

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try { await navigator.clipboard.writeText(example.value); setCopied(true); setError(false); }
    catch { setError(true); }
  }

  return <div className="my-5 overflow-hidden rounded-xl border border-slate-800 bg-[#0e1525]">
    <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-white/[0.03] px-4 py-3">
      <div className="flex min-w-0 items-center gap-2"><Terminal className="h-3.5 w-3.5 shrink-0 text-indigo-400" />{examples.length > 1 ? <select aria-label="Example language" value={index} onChange={event => { setIndex(Number(event.target.value)); setCopied(false); }} className="min-w-0 rounded bg-slate-900 text-xs text-slate-300">{examples.map((item, i) => <option key={item.title} value={i}>{item.title}</option>)}</select> : <span className="truncate font-mono text-[11px] text-slate-300">{example.title}</span>}</div>
      <button type="button" onClick={copy} aria-label={copied ? "Code copied" : `Copy ${example.title}`} className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-[11px] text-slate-400 transition-colors hover:bg-white/10 hover:text-white ${focus}`}>{copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}{copied ? "Copied" : "Copy"}</button>
    </div>
    <pre tabIndex={0} className={`overflow-x-auto p-5 font-mono text-xs leading-6 text-indigo-100 ${focus}`}><code data-language={example.language}>{example.value}</code></pre>
    {error && <p role="status" className="border-t border-white/10 px-4 py-2 text-xs text-amber-200">Select the code and copy it manually. Clipboard access is unavailable.</p>}
  </div>;
}

function TopicCard({ article }: { article: DocArticle }) {
  const Icon = icons[article.icon];
  return <Link href={docHref(article.slug)} className={`group rounded-xl border border-black/[0.07] bg-white p-4 transition-colors hover:border-indigo-200 hover:bg-indigo-50/30 dark:border-white/[0.08] dark:bg-[#0f1625] dark:hover:border-indigo-500/40 dark:hover:bg-indigo-500/5 ${focus}`}>
    <div className="mb-3 flex items-center justify-between"><span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400"><Icon className="h-4 w-4" /></span><ArrowRight className="h-3.5 w-3.5 text-gray-300 transition-transform group-hover:translate-x-1 group-hover:text-indigo-500 dark:text-slate-600" /></div>
    <h3 className="text-sm font-semibold text-gray-900 dark:text-slate-100">{article.title}</h3><p className={`mt-1.5 text-xs leading-5 ${muted}`}>{article.description}</p>
  </Link>;
}

export function DocsShell({ slug }: { slug: string }) {
  const article = articles.find(item => item.slug === slug)!;
  const position = articles.indexOf(article);
  const previous = articles[position - 1];
  const next = articles[position + 1];
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [feedback, setFeedback] = useState<"yes" | "no" | null>(null);
  const [activeSection, setActiveSection] = useState(article.sections[0].id);
  const searchRef = useRef<HTMLInputElement>(null);
  const normalizedQuery = query.trim().toLowerCase();
  const results = normalizedQuery ? articles.flatMap(item => {
    if (`${item.title} ${item.description}`.toLowerCase().includes(normalizedQuery)) return [{ article: item, title: item.title, description: item.description, href: docHref(item.slug) }];
    return item.sections.filter(section => `${section.title} ${section.paragraphs.join(" ")} ${section.steps?.join(" ") ?? ""}`.toLowerCase().includes(normalizedQuery)).map(section => ({ article: item, title: section.title, description: section.paragraphs[0], href: `${docHref(item.slug)}#${section.id}` }));
  }).slice(0, 12) : articles.slice(0, 5).map(item => ({ article: item, title: item.title, description: item.description, href: docHref(item.slug) }));

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") { event.preventDefault(); setSearchOpen(value => !value); }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  useEffect(() => {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) setActiveSection(entry.target.id);
    }, { rootMargin: "-100px 0px -60% 0px", threshold: 0 });
    article.sections.forEach(section => { const node = document.getElementById(section.id); if (node) observer.observe(node); });
    return () => observer.disconnect();
  }, [article]);

  const navigation = <>
    {groups.map(group => <div key={group} className="mb-7"><p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-gray-400 dark:text-slate-500">{group}</p><div className="space-y-1">{articles.filter(item => item.group === group).map(item => {
      const Icon = icons[item.icon];
      return <Link key={item.slug} href={docHref(item.slug)} aria-current={item.slug === slug ? "page" : undefined} onClick={() => setMenuOpen(false)} className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-xs transition-colors ${focus} ${item.slug === slug ? "bg-indigo-50 font-semibold text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400" : `hover:bg-gray-50 hover:text-gray-900 dark:hover:bg-white/5 dark:hover:text-white ${muted}`}`}><Icon className="h-3.5 w-3.5 shrink-0" />{item.title}{item.slug === "quickstart" && <span className="ml-auto rounded bg-indigo-50 px-1.5 py-0.5 text-[9px] font-medium text-indigo-500 dark:bg-indigo-500/10">Start here</span>}</Link>;
    })}</div></div>)}
    <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-4 dark:border-indigo-500/15 dark:bg-indigo-500/5"><Zap className="mb-2 h-4 w-4 text-indigo-500" /><p className="text-xs font-semibold">Ready to explore?</p><p className={`mb-3 mt-1 text-[11px] leading-5 ${muted}`}>Put the guides into practice in your workspace.</p><Link href="/dashboard" className={`inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 ${focus}`}>Open dashboard<ArrowRight className="h-3 w-3" /></Link></div>
  </>;

  return <div className="min-h-screen bg-white font-sans text-gray-900 selection:bg-indigo-100 dark:bg-[#0b1120] dark:text-slate-100 dark:selection:bg-indigo-500/30">
    <a href="#docs-content" className="sr-only fixed left-4 top-3 z-[60] rounded-lg bg-indigo-600 px-4 py-2 text-sm text-white focus:not-sr-only">Skip to content</a>
    <header className="sticky top-0 z-30 h-16 border-b border-black/5 bg-white/95 backdrop-blur-md dark:border-white/5 dark:bg-[#0b1120]/95">
      <div className="mx-auto flex h-full max-w-[1536px] items-center gap-3 px-4 sm:px-6 lg:px-8">
        <button type="button" aria-label="Open documentation navigation" onClick={() => setMenuOpen(true)} className={`rounded-lg p-2 text-gray-500 hover:bg-gray-100 lg:hidden dark:text-slate-400 dark:hover:bg-white/5 ${focus}`}><Menu className="h-5 w-5" /></button>
        <Link href="/" aria-label="MyBaaS home" className={`flex shrink-0 items-center gap-2 ${focus}`}><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-400 to-indigo-700 text-white shadow-sm"><Layers className="h-4 w-4" /></span><span className="text-base font-bold tracking-tight">MyBaaS</span></Link>
        <span className="ml-1 hidden h-5 w-px bg-gray-200 sm:block dark:bg-white/10" /><Link href="/docs" className={`hidden text-xs font-medium text-gray-500 sm:block dark:text-slate-400 ${focus}`}>Documentation</Link>
        <button type="button" onClick={() => setSearchOpen(true)} className={`ml-auto flex h-9 items-center gap-2 rounded-lg border border-black/[0.07] bg-gray-50 px-2.5 text-xs text-gray-400 transition-colors hover:border-indigo-200 sm:w-52 sm:px-3 xl:w-72 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-500 ${focus}`}><Search className="h-3.5 w-3.5 shrink-0" /><span className="hidden min-w-0 flex-1 truncate text-left sm:block">Search documentation...</span><kbd className="ml-auto hidden shrink-0 whitespace-nowrap rounded border border-black/5 bg-white px-1.5 py-0.5 font-mono text-[10px] sm:inline dark:border-white/10 dark:bg-white/5">Ctrl K</kbd><span className="sr-only sm:hidden">Search documentation</span></button>
        <div className="hidden items-center gap-5 px-3 xl:flex"><Link href="/docs/quickstart" className={`text-xs font-medium ${muted} hover:text-indigo-600 ${focus}`}>Quickstart</Link><Link href="/docs/integration" className={`text-xs font-medium ${muted} hover:text-indigo-600 ${focus}`}>Integration notes</Link></div>
        <ThemeToggle />
        <Link href="/dashboard" className={`hidden items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-indigo-700 md:inline-flex ${focus}`}>Dashboard<ArrowRight className="h-3.5 w-3.5" /></Link>
      </div>
    </header>

    <div className="mx-auto grid max-w-[1536px] grid-cols-1 lg:grid-cols-[236px_minmax(0,1fr)] xl:grid-cols-[236px_minmax(0,1fr)_200px]">
      <aside className="sticky top-16 hidden h-[calc(100dvh-4rem)] overflow-y-auto border-r border-black/5 px-5 py-8 lg:block dark:border-white/5"><nav aria-label="Documentation navigation">{navigation}</nav></aside>

      <main id="docs-content" className="min-w-0 px-5 py-7 sm:px-10 sm:py-10 xl:px-14" tabIndex={-1}>
        <article className="mx-auto max-w-[780px]">
          <div className={`mb-7 flex items-center gap-2 text-[11px] ${muted}`}><Link href="/docs" className={`hover:text-indigo-500 ${focus}`}>Docs</Link><ChevronRight className="h-3 w-3" /><span>{article.group}</span><ChevronRight className="h-3 w-3" /><span className="truncate text-indigo-600 dark:text-indigo-400">{article.title}</span></div>
          <div className="mb-9 border-b border-black/5 pb-8 dark:border-white/5"><p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.15em] text-indigo-600 dark:text-indigo-400">{article.group}</p><h1 className="mb-4 text-3xl font-bold tracking-tight sm:text-4xl">{article.title}</h1><p className={`max-w-2xl text-sm leading-7 sm:text-base ${muted}`}>{article.description}</p><div className="mt-5 flex flex-wrap items-center gap-4"><span className={`flex items-center gap-1.5 text-[11px] ${muted}`}><Clock3 className="h-3.5 w-3.5" />{article.time}</span><span className="rounded-full border border-emerald-100 bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-600 dark:border-emerald-500/10 dark:bg-emerald-500/10 dark:text-emerald-400">Dashboard guide</span></div></div>

          {slug === "introduction" && <Link href="/docs/quickstart" className={`group mb-10 flex items-center gap-4 rounded-xl border border-indigo-100 bg-gradient-to-r from-indigo-50 to-white p-5 dark:border-indigo-500/20 dark:from-indigo-500/10 dark:to-[#0f1625] ${focus}`}><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white"><Terminal className="h-5 w-5" /></span><span className="flex-1"><span className="block text-sm font-semibold">Go from exploring to building.</span><span className={`mt-1 block text-xs leading-5 ${muted}`}>Get your workspace running with the quickstart.</span></span><ArrowRight className="h-4 w-4 shrink-0 text-indigo-500 transition-transform group-hover:translate-x-1" /></Link>}

          <div className="mb-8 rounded-xl border border-black/5 bg-gray-50/70 p-4 xl:hidden dark:border-white/5 dark:bg-white/[0.02]"><p className="mb-2 text-xs font-semibold">On this page</p><div className="flex flex-wrap gap-x-5 gap-y-2">{article.sections.map(section => <a key={section.id} href={`#${section.id}`} className={`text-[11px] hover:text-indigo-600 ${muted} ${focus}`}>{section.title}</a>)}</div></div>

          {article.sections.map(section => <section key={section.id} id={section.id} className="group/section mb-10 scroll-mt-24">
            <h2 className="mb-4 text-xl font-semibold tracking-tight"><a href={`#${section.id}`} className={`rounded ${focus}`}>{section.title}<span className="ml-2 text-indigo-300 opacity-0 transition-opacity group-hover/section:opacity-100" aria-hidden="true">#</span></a></h2>
            {section.paragraphs.map(paragraph => <p key={paragraph} className="mb-4 text-[13px] leading-7 text-gray-600 sm:text-sm dark:text-slate-400">{paragraph}</p>)}
            {section.steps && <ol className="my-5 space-y-3">{section.steps.map((step, index) => <li key={step} className="flex items-start gap-3"><span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-indigo-100 bg-indigo-50 text-[10px] font-semibold text-indigo-600 dark:border-indigo-500/20 dark:bg-indigo-500/10 dark:text-indigo-400">{index + 1}</span><span className="text-[13px] leading-6 text-gray-600 dark:text-slate-400">{step}</span></li>)}</ol>}
            {section.code && <CodeBlock examples={section.code} />}
            {section.note && <div className="my-5 flex items-start gap-3 rounded-xl border border-indigo-100 bg-indigo-50/50 p-4 dark:border-indigo-500/15 dark:bg-indigo-500/5"><Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" /><p className="text-xs leading-6 text-indigo-800/75 dark:text-indigo-200/75">{section.note}</p></div>}
            {slug === "introduction" && section.id === "what-you-can-build" && <div className="mt-5 grid gap-3 sm:grid-cols-2">{articles.filter(item => ["database", "authentication", "storage", "realtime"].includes(item.slug)).map(item => <TopicCard key={item.slug} article={item} />)}</div>}
            {section.link && <Link href={section.link.href} className={`my-2 inline-flex items-center gap-2 text-xs font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 ${focus}`}>{section.link.label}<ArrowRight className="h-3.5 w-3.5" /></Link>}
          </section>)}

          <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-y border-black/5 py-5 dark:border-white/5"><div><p className="text-xs font-medium">Was this page helpful?</p><p role="status" className={`mt-1 text-[11px] ${muted}`}>{feedback ? feedback === "yes" ? "Thanks for your feedback!" : "Thanks — your feedback is noted for this session." : "Help us make these guides better."}</p></div><div className="flex gap-2">{(["yes", "no"] as const).map(value => <button key={value} type="button" aria-pressed={feedback === value} onClick={() => setFeedback(value)} className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-[11px] transition-colors ${focus} ${feedback === value ? "border-indigo-200 bg-indigo-50 text-indigo-600 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-400" : "border-black/10 text-gray-500 hover:bg-gray-50 dark:border-white/10 dark:text-slate-400 dark:hover:bg-white/5"}`}>{value === "yes" ? <ThumbsUp className="h-3.5 w-3.5" /> : <ThumbsDown className="h-3.5 w-3.5" />}{value === "yes" ? "Yes" : "Not yet"}</button>)}</div></div>
          <nav aria-label="Previous and next guides" className="my-6 grid gap-3 sm:grid-cols-2">{previous ? <Link href={docHref(previous.slug)} className={`rounded-xl border border-black/[0.07] p-4 transition-colors hover:border-indigo-200 dark:border-white/10 dark:hover:border-indigo-500/30 ${focus}`}><span className={`mb-2 flex items-center gap-1.5 text-[10px] ${muted}`}><ArrowLeft className="h-3 w-3" />Previous</span><span className="text-xs font-semibold">{previous.title}</span></Link> : <div className="hidden sm:block" />}{next && <Link href={docHref(next.slug)} className={`rounded-xl border border-black/[0.07] p-4 text-right transition-colors hover:border-indigo-200 dark:border-white/10 dark:hover:border-indigo-500/30 ${focus}`}><span className={`mb-2 flex items-center justify-end gap-1.5 text-[10px] ${muted}`}>Next<ArrowRight className="h-3 w-3" /></span><span className="text-xs font-semibold">{next.title}</span></Link>}</nav>
          <footer className={`flex items-center justify-between gap-4 py-5 text-[10px] ${muted}`}><span>MyBaaS documentation</span><Link href="/dashboard" className={`flex items-center gap-1.5 hover:text-indigo-500 ${focus}`}><LayoutDashboard className="h-3 w-3" />Back to workspace</Link></footer>
        </article>
      </main>

      <aside className="sticky top-16 hidden h-[calc(100dvh-4rem)] overflow-y-auto px-5 py-10 xl:block"><nav aria-label="On this page"><p className="mb-4 text-[11px] font-semibold">On this page</p><div className="space-y-3 border-l border-black/5 dark:border-white/10">{article.sections.map(section => <a key={section.id} href={`#${section.id}`} aria-current={activeSection === section.id ? "location" : undefined} onClick={() => setActiveSection(section.id)} className={`-ml-px block border-l-2 pl-3 text-[11px] leading-5 transition-colors ${focus} ${activeSection === section.id ? "border-indigo-500 font-medium text-indigo-600 dark:text-indigo-400" : `border-transparent hover:text-indigo-500 ${muted}`}`}>{section.title}</a>)}</div></nav><div className="mt-8 border-t border-black/5 pt-5 dark:border-white/5"><p className={`mb-3 text-[11px] ${muted}`}>Learn by doing</p><Link href="/dashboard" className={`inline-flex items-center gap-1.5 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 ${focus}`}>Open your workspace<ArrowRight className="h-3 w-3" /></Link></div></aside>
    </div>

    <Dialog open={menuOpen} onOpenChange={setMenuOpen}><DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-sm"><DialogHeader><DialogTitle>Documentation</DialogTitle><DialogDescription>Find your next guide.</DialogDescription></DialogHeader><nav aria-label="Mobile documentation navigation">{navigation}</nav></DialogContent></Dialog>

    <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
      <DialogContent className="gap-0 overflow-hidden !p-0 sm:max-w-xl" onOpenAutoFocus={event => { event.preventDefault(); searchRef.current?.focus(); }}>
        <DialogHeader className="sr-only"><DialogTitle>Search documentation</DialogTitle><DialogDescription>Search guides and sections by topic or keyword.</DialogDescription></DialogHeader>
        <div className="flex items-center gap-3 border-b border-black/5 px-5 py-4 pr-12 dark:border-white/10"><Search className="h-4 w-4 shrink-0 text-indigo-500" /><input ref={searchRef} aria-label="Search documentation" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search guides, features, and examples..." className="w-full bg-transparent text-sm outline-none placeholder:text-gray-400 dark:text-slate-100" onKeyDown={event => { if (event.key === "ArrowDown") { event.preventDefault(); document.querySelector<HTMLAnchorElement>("#docs-search-results a")?.focus(); } }} /></div>
        <div className="px-5 py-3"><p role="status" aria-live="polite" className={`text-[10px] font-medium uppercase tracking-wider ${muted}`}>{normalizedQuery ? `${results.length} matching ${results.length === 1 ? "result" : "results"}` : "Popular guides"}</p></div>
        <div id="docs-search-results" className="max-h-[55dvh] overflow-y-auto px-2 pb-3">{results.length ? results.map(result => {
          const Icon = icons[result.article.icon];
          return <Link key={result.href} href={result.href} onClick={() => setSearchOpen(false)} className={`flex items-start gap-3 rounded-lg px-3 py-3 transition-colors hover:bg-indigo-50 focus:bg-indigo-50 dark:hover:bg-indigo-500/10 dark:focus:bg-indigo-500/10 ${focus}`}><Icon className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" /><div className="min-w-0"><p className="text-xs font-semibold">{result.title}<span className={`ml-2 text-[10px] font-normal ${muted}`}>{result.article.group}</span></p><p className={`mt-1 truncate text-[11px] ${muted}`}>{result.description}</p></div><ChevronRight className="ml-auto mt-1 h-3 w-3 shrink-0 text-gray-400" /></Link>;
        }) : <div className="px-5 py-10 text-center"><Search className="mx-auto mb-3 h-7 w-7 text-indigo-200" /><p className="text-sm font-medium">No guides found</p><p className={`mt-2 text-xs ${muted}`}>Try “storage”, “settings”, or “events”.</p><button onClick={() => { setQuery(""); searchRef.current?.focus(); }} className={`mt-4 text-xs font-medium text-indigo-600 dark:text-indigo-400 ${focus}`}>Clear search</button></div>}</div>
        <div className={`border-t border-black/5 bg-gray-50 px-5 py-3 text-[10px] dark:border-white/10 dark:bg-white/[0.02] ${muted}`}>Tab to browse results · Enter to open · Esc to close</div>
      </DialogContent>
    </Dialog>
  </div>;
}
