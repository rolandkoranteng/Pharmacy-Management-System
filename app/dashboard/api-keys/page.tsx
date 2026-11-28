"use client";

import { useState } from "react";
import {
  Key, Plus, Shield, ShieldOff, Activity, Search, Filter, ChevronDown,
  Eye, Copy, MoreHorizontal, AlertTriangle, Lock, Code, RefreshCw,
  EyeOff, Monitor, BookOpen, ArrowRight, TrendingUp, Minus
} from "lucide-react";

// ─── Stat card ───────────────────────────────────────────────────────────────
function StatCard({ icon, label, value, change, sub, iconBg, trend = "up" }: {
  icon: React.ReactNode; label: string; value: string;
  change: string; sub: string; iconBg: string; trend?: "up" | "down" | "neutral";
}) {
  return (
    <div className="bg-white dark:bg-[#0f1117] rounded-xl border-[0.5px] border-black/5 dark:border-white/5 p-4 shadow-none hover:shadow-none transition-colors">
      <div className="flex items-center gap-3 mb-3">
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${iconBg}`}>
          {icon}
        </div>
        <span className="text-sm text-gray-500 dark:text-slate-400 font-medium">{label}</span>
      </div>
      <div className="text-2xl font-bold text-gray-900 dark:text-slate-100 mb-1">{value}</div>
      <div className="flex items-center gap-1.5 text-xs">
        <span className={`font-semibold flex items-center gap-0.5 ${
          trend === "up" ? "text-emerald-600" : trend === "down" ? "text-red-500" : "text-gray-500 dark:text-slate-400"
        }`}>
          {trend === "up" && <TrendingUp className="h-3 w-3" />}
          {trend === "down" && <TrendingUp className="h-3 w-3 rotate-180" />}
          {trend === "neutral" && <Minus className="h-3 w-3" />}
          {change}
        </span>
        <span className="text-gray-400 dark:text-slate-500">{sub}</span>
      </div>
    </div>
  );
}

// ─── Main Page ───────────────────────────────────────────────────────────────
export default function ApiKeysPage() {
  const [activeTab, setActiveTab] = useState("Next.js");
  const [showKey, setShowKey] = useState<string | null>(null);

  const apiKeys = [
    {
      id: "1", name: "Production Key", desc: "Main production API key",
      key: "pk_live_", type: "Server", env: "Production",
      lastUsed: "2 minutes ago", requests: "52,341", status: "Active"
    },
    {
      id: "2", name: "Development Key", desc: "For local development",
      key: "pk_test_", type: "Server", env: "Development",
      lastUsed: "1 hour ago", requests: "12,843", status: "Active"
    },
    {
      id: "3", name: "Read-only Key", desc: "Client-side public data",
      key: "pk_public_", type: "Client", env: "Production",
      lastUsed: "3 days ago", requests: "33,248", status: "Revoked"
    }
  ];

  const getTypeBadge = (type: string) => {
    return type === "Server" ? "bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400" : "bg-blue-50 text-blue-600";
  };

  const getEnvBadge = (env: string) => {
    return env === "Production" ? "bg-emerald-50 text-emerald-600" : "bg-blue-50 text-blue-600";
  };

  return (
    <div className="max-w-[1400px] mx-auto pb-10">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-8">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-indigo-50 dark:bg-indigo-500/10 flex items-center justify-center shrink-0 border-[0.5px] border-indigo-200 dark:border-indigo-500/30">
            <Key className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
          </div>
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-gray-900 dark:text-slate-100 leading-tight mb-1">API Keys</h1>
            <p className="text-sm text-gray-500 dark:text-slate-400">Manage API keys for your project. Use these keys to integrate with your application.</p>
          </div>
        </div>
        <button className="flex items-center gap-2 text-sm text-white bg-indigo-600 px-4 py-2.5 rounded-xl hover:bg-indigo-700 transition-colors font-medium shadow-sm shrink-0">
          <Plus className="h-4 w-4" /> Create API key
        </button>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 mb-8">
        <StatCard
          icon={<Key className="h-5 w-5 text-blue-500" />}
          iconBg="bg-blue-50"
          label="Total Keys"
          value="3"
          change="50%"
          sub="+1 from last month"
          trend="up"
        />
        <StatCard
          icon={<Shield className="h-5 w-5 text-indigo-500" />}
          iconBg="bg-indigo-50 dark:bg-indigo-500/10"
          label="Active Keys"
          value="2"
          change="0%"
          sub="No change"
          trend="neutral"
        />
        <StatCard
          icon={<ShieldOff className="h-5 w-5 text-amber-500" />}
          iconBg="bg-amber-50"
          label="Revoked Keys"
          value="1"
          change="0%"
          sub="No change"
          trend="neutral"
        />
        <StatCard
          icon={<Activity className="h-5 w-5 text-emerald-500" />}
          iconBg="bg-emerald-50"
          label="Total Requests"
          value="98,432"
          change="24%"
          sub="+19,200 from last month"
          trend="up"
        />
      </div>

      {/* API Keys Table Area */}
      <div className="bg-white dark:bg-[#0f1117] rounded-xl border-[0.5px] border-black/5 dark:border-white/5 shadow-none overflow-hidden mb-6 flex flex-col">
        
        <div className="p-5 border-b-[0.5px] border-black/5/50 dark:border-white/5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-gray-900 dark:text-slate-100">API Keys</h2>
            <p className="text-xs text-gray-500 dark:text-slate-400 mt-1">Create, view and manage API keys for different environments and use cases.</p>
          </div>
          
          <div className="flex items-center gap-3">
            <button className="flex items-center justify-between gap-3 text-sm text-gray-600 dark:text-slate-400 bg-white dark:bg-[#0f1117] dark:border-white/5 border-[0.5px] border-black/5 dark:border-white/5 h-10 px-4 rounded-xl hover:bg-gray-50 dark:bg-[#151b2b] shadow-sm font-medium w-36">
              All keys <ChevronDown className="h-3.5 w-3.5 text-gray-400 dark:text-slate-500" />
            </button>
            <div className="relative w-48 sm:w-56">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 dark:text-slate-500" />
              <input
                type="text"
                placeholder="Search keys..."
                className="w-full pl-9 pr-4 h-10 text-sm bg-white dark:bg-[#0f1117] dark:border-white/5 border-[0.5px] border-black/5 dark:border-white/5 rounded-xl focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 transition-all shadow-sm"
              />
            </div>
            <button className="w-10 h-10 flex items-center justify-center bg-white dark:bg-[#0f1117] dark:border-white/5 border-[0.5px] border-black/5 dark:border-white/5 rounded-xl hover:bg-gray-50 dark:bg-[#151b2b] shadow-sm shrink-0 text-gray-500 dark:text-slate-400">
              <Filter className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[1000px]">
            <thead>
              <tr className="border-b-[0.5px] border-black/5/50 dark:border-white/5 bg-gray-50/50 dark:bg-[#0b1120]">
                <th className="p-4 pl-6 text-xs font-bold text-gray-500 dark:text-slate-400">Name</th>
                <th className="p-4 text-xs font-bold text-gray-500 dark:text-slate-400">Key</th>
                <th className="p-4 text-xs font-bold text-gray-500 dark:text-slate-400">Type</th>
                <th className="p-4 text-xs font-bold text-gray-500 dark:text-slate-400">Environment</th>
                <th className="p-4 text-xs font-bold text-gray-500 dark:text-slate-400">Last used</th>
                <th className="p-4 text-xs font-bold text-gray-500 dark:text-slate-400">Requests</th>
                <th className="p-4 text-xs font-bold text-gray-500 dark:text-slate-400">Status</th>
                <th className="p-4 pr-6 text-xs font-bold text-gray-500 dark:text-slate-400 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 text-sm">
              {apiKeys.map((k) => (
                <tr key={k.id} className="hover:bg-gray-50 dark:hover:bg-slate-800/50/80 dark:bg-[#151b2b]/80 transition-colors">
                  <td className="p-4 pl-6">
                    <p className="font-bold text-gray-900 dark:text-slate-100 text-sm">{k.name}</p>
                    <p className="text-[11px] text-gray-500 dark:text-slate-400 mt-0.5">{k.desc}</p>
                  </td>
                  <td className="p-4">
                    <div className="flex items-center gap-2">
                      <code className="bg-gray-50 dark:bg-[#151b2b] text-gray-600 dark:text-slate-400 px-2 py-1 rounded text-xs font-mono tracking-tight border-[0.5px] border-black/5 dark:border-white/5/60">
                        {showKey === k.id ? `${k.key}8f72h49f82h4f928h4f2` : `${k.key}*******************`}
                      </code>
                      <button 
                        onClick={() => setShowKey(showKey === k.id ? null : k.id)}
                        className="text-gray-400 dark:text-slate-500 hover:text-gray-600 dark:text-slate-400 p-1 rounded hover:bg-gray-100 dark:bg-[#1e293b] transition-colors"
                      >
                        {showKey === k.id ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                      <button className="text-gray-400 dark:text-slate-500 hover:text-gray-600 dark:text-slate-400 p-1 rounded hover:bg-gray-100 dark:bg-[#1e293b] transition-colors">
                        <Copy className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                  <td className="p-4">
                    <span className={`px-2.5 py-1 rounded-md text-[11px] font-bold ${getTypeBadge(k.type)}`}>
                      {k.type}
                    </span>
                  </td>
                  <td className="p-4">
                    <span className={`px-2.5 py-1 rounded-md text-[11px] font-bold ${getEnvBadge(k.env)}`}>
                      {k.env}
                    </span>
                  </td>
                  <td className="p-4 text-gray-500 dark:text-slate-400 text-xs">{k.lastUsed}</td>
                  <td className="p-4 text-gray-600 dark:text-slate-400 font-medium">{k.requests}</td>
                  <td className="p-4">
                    <span className={`flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-md w-max ${k.status === 'Active' ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${k.status === 'Active' ? 'bg-emerald-500' : 'bg-red-500'}`}></span>
                      {k.status}
                    </span>
                  </td>
                  <td className="p-4 pr-6 text-center">
                    <button className="text-gray-400 dark:text-slate-500 hover:text-gray-600 dark:text-slate-400 p-1.5 rounded-lg hover:bg-gray-100 dark:bg-[#1e293b] transition-colors">
                      <MoreHorizontal className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bottom Layout - 3 Columns */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Create new API key Form */}
        <div className="bg-white dark:bg-[#0f1117] rounded-xl border-[0.5px] border-black/5 dark:border-white/5 shadow-none p-4">
          <h2 className="text-lg font-bold text-gray-900 dark:text-slate-100">Create new API key</h2>
          <p className="text-xs text-gray-500 dark:text-slate-400 mt-1 mb-6">Generate a new API key for your project.</p>

          <form className="flex flex-col gap-5">
            <div>
              <label className="text-xs font-bold text-gray-900 dark:text-slate-100 mb-1.5 block">Name</label>
              <input type="text" defaultValue="Staging Key" className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0f1117] dark:border-white/5 border-[0.5px] border-black/5 dark:border-white/5 rounded-xl focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 transition-all shadow-sm" />
            </div>
            
            <div className="flex gap-4">
              <div className="flex-1">
                <label className="text-xs font-bold text-gray-900 dark:text-slate-100 mb-1.5 block">Type</label>
                <div className="relative">
                  <select className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0f1117] dark:border-white/5 border-[0.5px] border-black/5 dark:border-white/5 rounded-xl focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 transition-all shadow-sm appearance-none pr-8">
                    <option>Server (Full access)</option>
                    <option>Client (Read-only)</option>
                  </select>
                  <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 dark:text-slate-500 pointer-events-none" />
                </div>
              </div>
              <div className="flex-1">
                <label className="text-xs font-bold text-gray-900 dark:text-slate-100 mb-1.5 block">Environment</label>
                <div className="relative">
                  <select className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0f1117] dark:border-white/5 border-[0.5px] border-black/5 dark:border-white/5 rounded-xl focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 transition-all shadow-sm appearance-none pr-8">
                    <option>Staging</option>
                    <option>Production</option>
                    <option>Development</option>
                  </select>
                  <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 dark:text-slate-500 pointer-events-none" />
                </div>
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-gray-900 dark:text-slate-100 mb-1.5 block">Description (optional)</label>
              <textarea 
                rows={3}
                placeholder="e.g. Used for staging environment"
                className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0f1117] dark:border-white/5 border-[0.5px] border-black/5 dark:border-white/5 rounded-xl focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 transition-all shadow-sm resize-none"
              />
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button type="button" className="flex-1 py-2.5 text-sm font-semibold text-gray-700 dark:text-slate-300 bg-white dark:bg-[#0f1117] dark:border-white/5 border-[0.5px] border-black/5 dark:border-white/5 rounded-xl hover:bg-gray-50 dark:bg-[#151b2b] transition-colors shadow-sm">
                Cancel
              </button>
              <button type="button" className="flex-1 py-2.5 text-sm font-semibold text-white bg-indigo-600 rounded-xl hover:bg-indigo-700 transition-colors shadow-sm">
                Create API key
              </button>
            </div>
          </form>
        </div>

        {/* Quick Integration */}
        <div className="bg-white dark:bg-[#0f1117] rounded-xl border-[0.5px] border-black/5 dark:border-white/5 shadow-none p-4 flex flex-col">
          <h2 className="text-lg font-bold text-gray-900 dark:text-slate-100">Quick integration</h2>
          <p className="text-xs text-gray-500 dark:text-slate-400 mt-1 mb-5">Use your API key in your application.</p>
          
          {/* Tabs */}
          <div className="flex items-center gap-6 border-b-[0.5px] border-black/5/50 dark:border-white/5 mb-5 overflow-x-auto hide-scrollbar">
            {["Next.js", "React", "cURL", "Python", "Flutter"].map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`pb-2.5 text-xs font-bold whitespace-nowrap transition-colors relative ${
                  activeTab === tab ? "text-indigo-600 dark:text-indigo-400" : "text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:text-slate-300"
                }`}
              >
                {tab}
                {activeTab === tab && (
                  <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-600 rounded-t-full" />
                )}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-4 flex-1">
            {/* .env Snippet */}
            <div className="flex flex-col">
              <div className="flex items-center justify-between bg-[#1e293b] px-4 py-2 rounded-t-xl border-b-[0.5px] border-slate-700/50">
                <span className="text-[11px] font-mono text-gray-400 dark:text-slate-500">.env.local</span>
                <button className="flex items-center gap-1.5 text-[10px] text-gray-400 dark:text-slate-500 hover:text-white transition-colors bg-white dark:bg-[#0f1117] dark:border-white/5/10 px-2 py-1 rounded">
                  <Copy className="h-3 w-3" /> Copy
                </button>
              </div>
              <div className="bg-[#0f172a] p-4 rounded-b-xl overflow-x-auto text-[11px] font-mono leading-relaxed">
                <span className="text-gray-600 dark:text-slate-400"># MyBaaS API Configuration</span><br/>
                <span className="text-emerald-400">NEXT_PUBLIC_API_URL</span><span className="text-gray-400 dark:text-slate-500">=</span><span className="text-sky-300">https://api.mybaas.com/v1</span><br/>
                <span className="text-emerald-400">NEXT_PUBLIC_PROJECT_ID</span><span className="text-gray-400 dark:text-slate-500">=</span><span className="text-sky-300">your_project_id</span><br/>
                <span className="text-emerald-400">NEXT_PUBLIC_API_KEY</span><span className="text-gray-400 dark:text-slate-500">=</span><span className="text-sky-300">pk_test_your_key_here</span>
              </div>
            </div>

            {/* Fetch Snippet */}
            <div className="flex flex-col">
              <div className="flex items-center justify-between bg-[#1e293b] px-4 py-2 rounded-t-xl border-b-[0.5px] border-slate-700/50">
                <span className="text-[11px] font-mono text-gray-400 dark:text-slate-500">Usage in Next.js</span>
                <button className="flex items-center gap-1.5 text-[10px] text-gray-400 dark:text-slate-500 hover:text-white transition-colors bg-white dark:bg-[#0f1117] dark:border-white/5/10 px-2 py-1 rounded">
                  <Copy className="h-3 w-3" /> Copy
                </button>
              </div>
              <div className="bg-[#0f172a] p-4 rounded-b-xl overflow-x-auto text-[11px] font-mono leading-relaxed">
                <span className="text-purple-400">const</span> <span className="text-gray-400 dark:text-slate-500">response = </span><span className="text-purple-400">await</span> <span className="text-blue-400">fetch</span><span className="text-gray-400 dark:text-slate-500">(</span><span className="text-amber-300">`$&#123;process.env.NEXT_PUBLIC_API_URL&#125;/data`</span><span className="text-gray-400 dark:text-slate-500">, &#123;</span><br/>
                <span className="text-gray-400 dark:text-slate-500">  headers: &#123;</span><br/>
                <span className="text-gray-400 dark:text-slate-500">    </span><span className="text-amber-300">'Authorization'</span><span className="text-gray-400 dark:text-slate-500">: </span><span className="text-amber-300">`Bearer $&#123;process.env.NEXT_PUBLIC_API_KEY&#125;`</span><span className="text-gray-400 dark:text-slate-500">,</span><br/>
                <span className="text-gray-400 dark:text-slate-500">    </span><span className="text-amber-300">'Content-Type'</span><span className="text-gray-400 dark:text-slate-500">: </span><span className="text-amber-300">'application/json'</span><br/>
                <span className="text-gray-400 dark:text-slate-500">  &#125;</span><br/>
                <span className="text-gray-400 dark:text-slate-500">&#125;);</span>
              </div>
            </div>
          </div>
        </div>

        {/* Security best practices */}
        <div className="bg-white dark:bg-[#0f1117] rounded-xl border-[0.5px] border-black/5 dark:border-white/5 shadow-none p-4 flex flex-col">
          
          <div className="flex flex-col gap-5 flex-1">
            {[
              { icon: <Shield className="h-4 w-4 text-amber-500" />, iconBg: "bg-amber-50 border-amber-100", title: "Security best practices", desc: "Keep your API keys secure." },
              { icon: <Lock className="h-4 w-4 text-indigo-500" />, iconBg: "bg-indigo-50 dark:bg-indigo-500/10 border-indigo-100 dark:border-indigo-500/20", title: "Never expose server keys", desc: "Keep server keys on your backend only." },
              { icon: <Code className="h-4 w-4 text-purple-500" />, iconBg: "bg-purple-50 border-purple-100", title: "Use environment variables", desc: "Store keys in .env files, not in code." },
              { icon: <RefreshCw className="h-4 w-4 text-blue-500" />, iconBg: "bg-blue-50 border-blue-100", title: "Rotate keys regularly", desc: "Generate new keys periodically." },
              { icon: <Shield className="h-4 w-4 text-emerald-500" />, iconBg: "bg-emerald-50 border-emerald-100", title: "Use least privilege", desc: "Create keys with minimum required access." },
              { icon: <Monitor className="h-4 w-4 text-sky-500" />, iconBg: "bg-sky-50 border-sky-100", title: "Monitor usage", desc: "Watch for unusual activity." }
            ].map((item, i) => (
              <div key={i} className="flex items-start gap-3">
                <div className={`mt-0.5 shrink-0 w-8 h-8 rounded-lg flex items-center justify-center border-[0.5px] ${item.iconBg}`}>
                  {item.icon}
                </div>
                <div>
                  <h4 className={`text-sm font-bold ${i === 0 ? "text-gray-900 dark:text-slate-100" : "text-gray-800 dark:text-slate-200"}`}>{item.title}</h4>
                  <p className={`text-xs ${i === 0 ? "text-gray-500 dark:text-slate-400" : "text-gray-500 dark:text-slate-400"}`}>{item.desc}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-6 bg-indigo-50 dark:bg-indigo-500/10 border-[0.5px] border-indigo-100 dark:border-indigo-500/20 rounded-xl p-4 flex items-center gap-3 cursor-pointer hover:bg-indigo-100/50 transition-colors group">
            <div className="w-10 h-10 bg-indigo-100 text-indigo-600 dark:text-indigo-400 rounded-lg flex items-center justify-center shrink-0">
              <BookOpen className="h-5 w-5" />
            </div>
            <div className="flex-1">
              <h4 className="text-sm font-bold text-gray-900 dark:text-slate-100">Read the API documentation</h4>
              <p className="text-[11px] text-gray-500 dark:text-slate-400 leading-snug">Learn more about using API keys securely.</p>
            </div>
            <ArrowRight className="h-4 w-4 text-indigo-400 group-hover:text-indigo-600 dark:text-indigo-400 transition-colors group-hover:translate-x-0.5" />
          </div>

        </div>

      </div>
    </div>
  );
}
