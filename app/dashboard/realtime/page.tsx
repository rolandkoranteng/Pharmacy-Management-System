"use client";

import { useEffect, useRef, useState } from "react";
import {
  Activity, ArrowDown, ArrowUp, Check, ChevronRight, Clock3, Code2,
  Copy, Database, Pause, Play, Radio, Search, Send, Table2, Trash2, Users, Zap,
} from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type Source = "Database Changes" | "Authentication Events" | "Custom Events" | "Presence";
type EventType = "INSERT" | "UPDATE" | "DELETE" | "SIGNED_IN" | "SIGNED_OUT" | "BROADCAST" | "JOIN" | "LEAVE";
type RealtimeEvent = {
  id: string;
  source: Source;
  type: EventType;
  channel: string;
  time: string;
  payload: Record<string, string | number | boolean>;
};

const sources: Source[] = ["Database Changes", "Authentication Events", "Custom Events", "Presence"];
const tables = ["products", "orders", "users", "categories", "order_items", "reviews", "payments", "addresses", "wishlist", "notifications"];
const eventTypes: Record<Source, EventType[]> = {
  "Database Changes": ["INSERT", "UPDATE", "DELETE"],
  "Authentication Events": ["SIGNED_IN", "SIGNED_OUT"],
  "Custom Events": ["BROADCAST"],
  Presence: ["JOIN", "LEAVE"],
};
const initialEvents: RealtimeEvent[] = [
  { id: "evt-8", source: "Database Changes", type: "INSERT", channel: "products", time: "10:24:31", payload: { id: "a1b2", name: "Wireless Headphones", price: 89 } },
  { id: "evt-7", source: "Database Changes", type: "UPDATE", channel: "orders", time: "10:24:28", payload: { id: "o9k1", status: "paid", total: 320 } },
  { id: "evt-6", source: "Database Changes", type: "DELETE", channel: "order_items", time: "10:24:15", payload: { id: "c3d4", order_id: "o9k1" } },
  { id: "evt-5", source: "Database Changes", type: "INSERT", channel: "users", time: "10:24:10", payload: { id: "u7p8", email: "user@example.com" } },
  { id: "evt-4", source: "Database Changes", type: "UPDATE", channel: "products", time: "10:24:02", payload: { id: "a1b2", stock: 24 } },
  { id: "evt-3", source: "Database Changes", type: "INSERT", channel: "orders", time: "10:23:58", payload: { id: "o9k2", total: 120, status: "pending" } },
  { id: "evt-2", source: "Database Changes", type: "UPDATE", channel: "users", time: "10:23:45", payload: { id: "u7p8", name: "John Doe" } },
  { id: "evt-1", source: "Database Changes", type: "INSERT", channel: "reviews", time: "10:23:32", payload: { id: "r6t5", rating: 5, comment: "Great!" } },
];

const panel = "rounded-xl border-[0.5px] border-black/5 bg-white dark:border-white/5 dark:bg-[#0f1117]";
const muted = "text-gray-500 dark:text-slate-400";
const secondaryButton = "inline-flex items-center justify-center gap-2 rounded-lg border border-black/10 px-3 py-2 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-indigo-500 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5";
const selectStyle = "rounded-lg border border-black/10 bg-white px-3 py-2 text-xs text-gray-700 focus:outline-indigo-500 dark:border-white/10 dark:bg-[#151b2b] dark:text-slate-300";

function eventColor(type: EventType) {
  if (["INSERT", "SIGNED_IN", "JOIN"].includes(type)) return "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400";
  if (["DELETE", "SIGNED_OUT", "LEAVE"].includes(type)) return "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400";
  return "bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400";
}

function makeEvent(source: Source, table: string, sequence: number): RealtimeEvent {
  const types = eventTypes[source];
  const type = types[sequence % types.length];
  const channel = source === "Database Changes" ? table : source === "Authentication Events" ? "auth" : source === "Custom Events" ? "app:notifications" : "app:online";
  const id = `demo-${sequence}`;
  const payload: RealtimeEvent["payload"] = source === "Database Changes"
    ? { id, table, action: type.toLowerCase(), demo: true }
    : source === "Authentication Events"
      ? { user_id: `user-${sequence % 42 + 1}`, provider: "email", demo: true }
      : source === "Custom Events"
        ? { event: "notification", message: "Your order has been updated", demo: true }
        : { user_id: `user-${sequence % 42 + 1}`, online: type === "JOIN", demo: true };
  return { id, source, type, channel, time: new Date().toLocaleTimeString("en-GB", { timeZone: "Africa/Accra", hour12: false }), payload };
}

export default function RealtimePage() {
  const [source, setSource] = useState<Source>("Database Changes");
  const [table, setTable] = useState("all");
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [events, setEvents] = useState(initialEvents);
  const [paused, setPaused] = useState(false);
  const [connected, setConnected] = useState(true);
  const [selected, setSelected] = useState<RealtimeEvent | null>(null);
  const [language, setLanguage] = useState<"JavaScript" | "Python">("JavaScript");
  const [copied, setCopied] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const sequence = useRef(8);

  useEffect(() => {
    if (paused || !connected) return;
    const timer = window.setInterval(() => {
      sequence.current += 1;
      const next = makeEvent(source, table === "all" ? tables[sequence.current % tables.length] : table, sequence.current);
      setEvents(previous => [next, ...previous].slice(0, 50));
    }, 4000);
    return () => window.clearInterval(timer);
  }, [paused, connected, source, table]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(null), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function copy(value: string, key: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
    } catch {
      setNotice("Copy is unavailable. Select and copy the text manually.");
    }
  }

  function publishTestEvent() {
    sequence.current += 1;
    setEvents(previous => [makeEvent(source, table === "all" ? "products" : table, sequence.current), ...previous].slice(0, 50));
    setNotice("Test event added to the demo feed.");
  }

  function changeSource(next: Source) {
    setSource(next);
    setTypeFilter("all");
    setTable("all");
  }

  const visibleEvents = events.filter(event => event.source === source && (source !== "Database Changes" || table === "all" || event.channel === table) && (typeFilter === "all" || event.type === typeFilter));
  const selectedTable = table === "all" ? "products" : table;
  const code = language === "JavaScript"
    ? `// Native WebSocket example. Replace with your backend URL.\nconst socket = new WebSocket('wss://YOUR_BACKEND/realtime');\n\nsocket.addEventListener('open', () => {\n  socket.send(JSON.stringify({\n    action: 'subscribe',\n    channel: '${source === "Database Changes" ? `public:${selectedTable}` : source === "Authentication Events" ? "auth" : source === "Custom Events" ? "app:notifications" : "app:online"}'\n  }));\n});\n\nsocket.addEventListener('message', ({ data }) => {\n  console.log(JSON.parse(data));\n});\n\n// When finished: socket.close();`
    : `# Requires the websockets package. Replace with your backend URL.\nimport asyncio\nimport json\nimport websockets\n\nasync def listen():\n    async with websockets.connect('wss://YOUR_BACKEND/realtime') as ws:\n        await ws.send(json.dumps({\n            'action': 'subscribe',\n            'channel': '${source === "Database Changes" ? `public:${selectedTable}` : source === "Authentication Events" ? "auth" : source === "Custom Events" ? "app:notifications" : "app:online"}'\n        }))\n        async for message in ws:\n            print(json.loads(message))\n\nasyncio.run(listen())`;

  const metrics = [
    { label: "Active connections", value: connected ? "42" : "0", change: "+24%", sub: "+8 from last hour", icon: Zap, color: "bg-emerald-50 text-emerald-500 dark:bg-emerald-500/10" },
    { label: "Events per minute", value: connected ? "128" : "0", change: "+18%", sub: "+20 from last hour", icon: Database, color: "bg-indigo-50 text-indigo-500 dark:bg-indigo-500/10" },
    { label: "Active channels", value: connected ? "12" : "0", change: "+33%", sub: "+3 from last hour", icon: Users, color: "bg-blue-50 text-blue-500 dark:bg-blue-500/10" },
    { label: "Average latency", value: connected ? "45 ms" : "—", change: "−12%", sub: "−6 ms from last hour", icon: Clock3, color: "bg-amber-50 text-amber-500 dark:bg-amber-500/10" },
  ];

  return (
    <div className="mx-auto max-w-[1400px] pb-10 text-gray-900 dark:text-slate-100">
      <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-[0.5px] border-indigo-200 bg-indigo-50 text-indigo-600 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-400"><Radio className="h-6 w-6" /></div>
          <div>
            <div className="mb-1 flex flex-wrap items-center gap-3"><h1 className="text-2xl font-bold leading-tight md:text-3xl">Real-time</h1><span className="rounded-full bg-indigo-50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400">Demo workspace</span></div>
            <p className={`max-w-2xl text-sm ${muted}`}>Listen to database changes, authentication events, and custom broadcasts as they happen.</p>
          </div>
        </div>
        <button onClick={() => document.getElementById("realtime-code")?.scrollIntoView({ behavior: "smooth", block: "center" })} className={secondaryButton}><Code2 className="h-4 w-4" /> Integration guide</button>
      </div>

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map(({ label, value, change, sub, icon: Icon, color }) => (
          <div key={label} className={`${panel} p-4`}>
            <div className="mb-3 flex items-center gap-3"><div className={`flex h-10 w-10 items-center justify-center rounded-xl ${color}`}><Icon className="h-5 w-5" /></div><span className={`text-sm font-medium ${muted}`}>{label}</span></div>
            <p className="mb-1 text-2xl font-bold tabular-nums">{value}</p>
            <div className="flex flex-wrap items-center gap-1.5 text-xs"><span className="flex items-center gap-0.5 font-semibold text-emerald-600 dark:text-emerald-400">{label === "Average latency" ? <ArrowDown className="h-3 w-3" /> : <ArrowUp className="h-3 w-3" />}{change}</span><span className={muted}>{sub}</span></div>
          </div>
        ))}
      </div>

      <div className="mb-5 flex gap-5 overflow-x-auto border-b border-black/5 dark:border-white/5" role="tablist" aria-label="Event source">
        {sources.map(item => <button key={item} id={`tab-${item.replaceAll(" ", "-")}`} role="tab" aria-selected={source === item} aria-controls="event-panel" onClick={() => changeSource(item)} className={`shrink-0 border-b-2 px-1 py-3 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-indigo-500 sm:text-sm ${source === item ? "border-indigo-600 text-indigo-600 dark:text-indigo-400" : `border-transparent hover:text-indigo-500 ${muted}`}`}>{item}</button>)}
      </div>

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[190px_minmax(0,1fr)_250px]">
        <aside className={`${panel} p-4 xl:min-h-[675px]`}>
          <h2 className="mb-3 text-sm font-semibold">{source === "Database Changes" ? "Tables" : "Channels"}</h2>
          {source === "Database Changes" ? <>
            <div className="relative mb-3"><Search className={`pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 ${muted}`} /><input aria-label="Search tables" placeholder="Search tables..." value={search} onChange={event => setSearch(event.target.value)} className="w-full rounded-lg border border-black/10 bg-transparent py-2 pl-8 pr-2 text-xs outline-none focus:border-indigo-400 dark:border-white/10" /></div>
            <div className="flex gap-1 overflow-x-auto xl:flex-col">
              <button onClick={() => setTable("all")} aria-pressed={table === "all"} className={`flex shrink-0 items-center gap-2 rounded-lg px-2.5 py-2.5 text-xs ${table === "all" ? "bg-indigo-50 font-medium text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400" : muted}`}><Database className="h-3.5 w-3.5" />All tables</button>
              {tables.filter(item => item.includes(search.toLowerCase())).map(item => <button key={item} onClick={() => setTable(item)} aria-pressed={table === item} className={`flex shrink-0 items-center gap-2 rounded-lg px-2.5 py-2.5 text-left text-xs transition-colors ${table === item ? "bg-indigo-50 font-medium text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400" : `hover:bg-gray-50 dark:hover:bg-white/5 ${muted}`}`}><Table2 className="h-3.5 w-3.5" /><span className="flex-1">{item}</span><span className={`ml-2 h-1.5 w-1.5 rounded-full ${connected ? "bg-emerald-500" : "bg-gray-300"}`} /></button>)}
            </div>
            {!tables.some(item => item.includes(search.toLowerCase())) && <p className={`mt-3 text-xs ${muted}`}>No tables match your search.</p>}
          </> : <div className="rounded-lg bg-indigo-50 p-3 text-xs font-medium text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400"><Radio className="mb-2 h-4 w-4" />{source === "Authentication Events" ? "auth" : source === "Custom Events" ? "app:notifications" : "app:online"}<p className={`mt-2 font-normal leading-relaxed ${muted}`}>{source === "Presence" ? "Track users joining and leaving your application." : "Events for this channel appear in the feed."}</p></div>}
          <div className={`mt-5 border-t border-black/5 pt-4 text-[11px] leading-relaxed dark:border-white/5 ${muted}`}><span className="font-medium text-gray-700 dark:text-slate-300">Preview your event flow</span><p className="mt-1">Sample events arrive every 4 seconds. Changes stay in this session.</p></div>
        </aside>

        <div className="min-w-0 space-y-4">
          <section id="event-panel" role="tabpanel" aria-labelledby={`tab-${source.replaceAll(" ", "-")}`} className={`${panel} overflow-hidden`}>
            <div className="flex flex-wrap items-start justify-between gap-3 p-4">
              <div><div className="mb-1 flex items-center gap-2"><h2 className="text-base font-semibold">Live events</h2><span className={`flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-medium ${!connected ? "bg-gray-100 text-gray-500 dark:bg-white/5" : paused ? "bg-amber-50 text-amber-600 dark:bg-amber-500/10" : "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400"}`}><span className="h-1.5 w-1.5 rounded-full bg-current" />{!connected ? "Disconnected" : paused ? "Paused" : "Streaming"}</span></div><p className={`text-xs ${muted}`}>Demo events · latest 50 retained · times in UTC</p></div>
              <div className="flex flex-wrap items-center gap-2"><button className={secondaryButton} onClick={() => setPaused(value => !value)} disabled={!connected}>{paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}{paused ? "Resume" : "Pause"}</button><button className={secondaryButton} onClick={() => { setEvents([]); setNotice("Event history cleared."); }}><Trash2 className="h-3 w-3" />Clear</button></div>
            </div>
            <div className="flex items-center justify-between gap-3 border-y border-black/5 bg-gray-50/60 px-4 py-2 dark:border-white/5 dark:bg-white/[0.02]"><span className={`text-[11px] ${muted}`}>{visibleEvents.length} events{table !== "all" && source === "Database Changes" ? ` · ${table}` : ""}</span><label className="sr-only" htmlFor="event-type">Filter event type</label><select id="event-type" className={`${selectStyle} !py-1.5`} value={typeFilter} onChange={event => setTypeFilter(event.target.value)}><option value="all">All events</option>{eventTypes[source].map(type => <option key={type} value={type}>{type}</option>)}</select></div>
            <div className="h-[320px] overflow-auto">
              {visibleEvents.length ? <table className="w-full text-left text-xs"><thead className="sr-only"><tr><th>Type</th><th>Channel</th><th>Payload</th><th>Time</th></tr></thead><tbody>{visibleEvents.map(event => <tr key={event.id} className="border-b border-black/[0.03] hover:bg-gray-50 dark:border-white/[0.03] dark:hover:bg-white/[0.03]"><td className="py-3 pl-4 pr-2"><button aria-label={`Inspect ${event.type} event ${event.id}`} onClick={() => setSelected(event)} className={`rounded px-2 py-1 text-[10px] font-semibold focus-visible:outline-2 focus-visible:outline-indigo-500 ${eventColor(event.type)}`}>{event.type}</button></td><td className="px-2 py-3 font-medium">{event.channel}</td><td className="w-full max-w-[190px] px-2 py-3"><button onClick={() => setSelected(event)} className="block w-full truncate text-left font-mono text-[10px] text-indigo-500 hover:underline dark:text-indigo-300" aria-label={`View payload for ${event.id}`}>{JSON.stringify(event.payload)}</button></td><td className={`whitespace-nowrap py-3 pl-2 pr-4 text-[10px] tabular-nums ${muted}`}>{event.time}</td></tr>)}</tbody></table> : <div className={`flex h-full flex-col items-center justify-center px-6 text-center ${muted}`}><Activity className="mb-3 h-8 w-8 text-indigo-300" /><p className="text-sm font-medium text-gray-700 dark:text-slate-300">Waiting for events</p><p className="mt-1 max-w-xs text-xs leading-relaxed">{!connected ? "Connect the demo stream to receive events." : paused ? "Resume the stream or send a test event to continue." : "Matching events will appear here. You can also send a test event."}</p></div>}
            </div>
            <div className={`flex items-center justify-between border-t border-black/5 px-4 py-2.5 text-[10px] dark:border-white/5 ${muted}`}><span>Click an event to inspect its payload</span><span className="flex items-center gap-1"><Clock3 className="h-3 w-3" />4s interval</span></div>
          </section>

          <section id="realtime-code" className={`${panel} overflow-hidden scroll-m-6`}>
            <div className="flex items-center justify-between px-4 pt-4"><h2 className="text-sm font-semibold">Code example</h2><Code2 className={`h-4 w-4 ${muted}`} /></div>
            <div className="flex gap-5 px-4 pt-2">{(["JavaScript", "Python"] as const).map(item => <button key={item} onClick={() => setLanguage(item)} aria-pressed={language === item} className={`border-b-2 py-2 text-xs ${language === item ? "border-indigo-500 font-medium text-indigo-600 dark:text-indigo-400" : `border-transparent ${muted}`}`}>{item}</button>)}</div>
            <div className="relative m-3 mt-0 rounded-lg bg-[#0b1220] p-4"><button onClick={() => copy(code, "code")} className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-md bg-white/10 px-2 py-1.5 text-[10px] text-slate-200 hover:bg-white/20">{copied === "code" ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}{copied === "code" ? "Copied" : "Copy"}</button><pre className="max-h-[230px] overflow-auto pt-7 text-[11px] leading-5 text-indigo-200"><code>{code}</code></pre></div>
            <p className={`px-4 pb-4 text-[11px] leading-relaxed ${muted}`}>Illustrative subscription format. Configure your backend endpoint, authentication, and message protocol before connecting.</p>
          </section>
        </div>

        <aside className="space-y-4">
          <section className={`${panel} p-4`}>
            <h2 className="mb-3 text-sm font-semibold">Connection status</h2>
            <div className={`mb-4 flex items-start gap-2.5 rounded-lg p-3 ${connected ? "bg-emerald-50 dark:bg-emerald-500/10" : "bg-gray-50 dark:bg-white/5"}`}><span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${connected ? "bg-emerald-500" : "bg-gray-400"}`} /><div><p className={`text-xs font-semibold ${connected ? "text-emerald-600 dark:text-emerald-400" : muted}`}>{connected ? "Connected to demo" : "Disconnected"}</p><p className={`mt-1 text-[10px] ${muted}`}>{connected ? "Simulated event stream" : "Event delivery is stopped"}</p></div></div>
            <dl className="space-y-4 text-xs"><div><dt className="mb-1.5 font-medium">Environment</dt><dd className={`rounded-md bg-gray-50 px-2.5 py-2 dark:bg-white/5 ${muted}`}>E-commerce App · Demo</dd></div><div><dt className="mb-1.5 font-medium">Transport</dt><dd className={muted}>Local simulation</dd></div><div><dt className="mb-1.5 font-medium">Backend connection</dt><dd className="text-amber-600 dark:text-amber-400">Not configured</dd></div></dl>
            <button className={`${secondaryButton} mt-4 w-full`} onClick={() => { setConnected(value => !value); setNotice(connected ? "Demo stream disconnected." : "Demo stream connected."); }}>{connected ? "Disconnect" : "Connect demo"}<ChevronRight className="ml-auto h-3 w-3" /></button>
          </section>
          <section className={`${panel} p-4`}>
            <h2 className="mb-3 text-sm font-semibold">Quick actions</h2>
            <button onClick={publishTestEvent} disabled={!connected} className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-3 py-2.5 text-xs font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40"><Send className="h-3.5 w-3.5" />Send test event</button>
            <button onClick={() => changeSource("Presence")} className={`${secondaryButton} mt-2 w-full`}><Users className="h-3.5 w-3.5" />View presence</button>
          </section>
          <section className={`${panel} p-4`}>
            <h2 className="mb-1 text-sm font-semibold">Event filters</h2><p className={`mb-4 text-[11px] leading-relaxed ${muted}`}>Choose which events appear in your feed. Filters apply immediately.</p>
            {source === "Database Changes" && <label className="mb-3 block text-xs font-medium">Table<select value={table} onChange={event => setTable(event.target.value)} className={`${selectStyle} mt-1.5 w-full`}><option value="all">All tables</option>{tables.map(item => <option key={item}>{item}</option>)}</select></label>}
            <label className="block text-xs font-medium">Event type<select value={typeFilter} onChange={event => setTypeFilter(event.target.value)} className={`${selectStyle} mt-1.5 w-full`}><option value="all">All events</option>{eventTypes[source].map(type => <option key={type} value={type}>{type}</option>)}</select></label>
            <button className={`${secondaryButton} mt-4 w-full`} onClick={() => { setTable("all"); setTypeFilter("all"); setSearch(""); }}>Reset filters</button>
          </section>
        </aside>
      </div>

      <div role="status" aria-live="polite" className={notice ? "fixed bottom-6 left-1/2 z-50 w-max max-w-[calc(100%-2rem)] -translate-x-1/2 rounded-xl bg-gray-900 px-5 py-3 text-center text-xs text-white shadow-lg dark:bg-slate-100 dark:text-gray-900" : "sr-only"}>{notice}</div>
      <Dialog open={selected !== null} onOpenChange={open => { if (!open) setSelected(null); }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader><DialogTitle>Event payload</DialogTitle><DialogDescription>{selected?.type} · {selected?.channel} · {selected?.time} UTC</DialogDescription></DialogHeader>
          <pre className="max-h-[50vh] overflow-auto rounded-lg bg-[#0b1220] p-4 text-xs leading-6 text-indigo-200"><code>{selected ? JSON.stringify(selected.payload, null, 2) : ""}</code></pre>
          <button onClick={() => selected && copy(JSON.stringify(selected.payload, null, 2), "payload")} className={secondaryButton}>{copied === "payload" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}{copied === "payload" ? "Copied" : "Copy payload"}</button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
