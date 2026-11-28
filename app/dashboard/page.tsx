"use client";

import Link from "next/link";
import {
  Layers, Database, Folder, Key, Radio,
  TrendingUp, Users, Search, ChevronDown, Plus, ArrowRight, MoreHorizontal, ShoppingBag,
  GraduationCap, BarChart3, Package, ShoppingCart, FileText, Crown, BookOpen
} from "lucide-react";

// ─── Tiny sparkline SVG ───────────────────────────────────────────────────────
function Sparkline() {
  return (
    <svg viewBox="0 0 200 60" className="w-full h-full" preserveAspectRatio="none">
      <defs>
        <linearGradient id="sparkGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#6366f1" stopOpacity="0.25" />
          <stop offset="100%" stopColor="#6366f1" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path
        d="M0 55 C20 50, 35 35, 55 42 S85 20, 100 28 S130 10, 155 22 S175 8, 200 12"
        stroke="#6366f1" strokeWidth="2" fill="none" strokeLinecap="round"
      />
      <path
        d="M0 55 C20 50, 35 35, 55 42 S85 20, 100 28 S130 10, 155 22 S175 8, 200 12 V60 H0Z"
        fill="url(#sparkGrad)"
      />
    </svg>
  );
}

// ─── Stat card ───────────────────────────────────────────────────────────────
function StatCard({ icon, label, value, change, sub, iconBg }: {
  icon: React.ReactNode; label: string; value: string;
  change: string; sub: string; iconBg: string;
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
        <span className="text-emerald-600 font-semibold flex items-center gap-0.5">
          <TrendingUp className="h-3 w-3" /> {change}
        </span>
        <span className="text-gray-400 dark:text-slate-500">{sub}</span>
      </div>
    </div>
  );
}

// ─── Project card ────────────────────────────────────────────────────────────
function ProjectCard({ name, desc, status, icon, iconBg, records, users, storage, created }: {
  name: string; desc: string; status: "Active" | "Development";
  icon: React.ReactNode; iconBg: string;
  records: string; users: string; storage: string; created: string;
}) {
  const statusColor = status === "Active"
    ? "bg-emerald-50 text-emerald-600"
    : "bg-amber-50 text-amber-600";

  return (
    <div className="bg-white dark:bg-[#0f1117] rounded-xl border-[0.5px] border-black/5 dark:border-white/5 p-4 shadow-none hover:shadow-none transition-all">
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${iconBg}`}>
            {icon}
          </div>
          <div>
            <h4 className="font-semibold text-gray-900 dark:text-slate-100 text-sm">{name}</h4>
            <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${statusColor}`}>
              ● {status}
            </span>
          </div>
        </div>
        <button className="text-gray-400 dark:text-slate-500 hover:text-gray-600 dark:text-slate-400 transition-colors p-1">
          <MoreHorizontal className="h-4 w-4" />
        </button>
      </div>
      <p className="text-xs text-gray-500 dark:text-slate-400 mb-4 leading-relaxed">{desc}</p>
      <div className="grid grid-cols-3 gap-2 mb-4 py-3 border-t-[0.5px] border-b-[0.5px] border-black/5 dark:border-white/5">
        {[
          { icon: <Database className="h-3 w-3 text-gray-400 dark:text-slate-500" />, val: records, label: "Records" },
          { icon: <Users className="h-3 w-3 text-gray-400 dark:text-slate-500" />, val: users, label: "Users" },
          { icon: <Folder className="h-3 w-3 text-gray-400 dark:text-slate-500" />, val: storage, label: "Storage" },
        ].map((s, i) => (
          <div key={i} className="flex flex-col items-center gap-1">
            <div className="flex items-center gap-1">{s.icon}<span className="text-xs font-semibold text-gray-700 dark:text-slate-300">{s.val}</span></div>
            <span className="text-[10px] text-gray-400 dark:text-slate-500">{s.label}</span>
          </div>
        ))}
      </div>
      <p className="text-[11px] text-gray-400 dark:text-slate-500">Created {created}</p>
    </div>
  );
}

// ─── Activity item ────────────────────────────────────────────────────────────
function ActivityItem({ icon, iconBg, title, time }: {
  icon: React.ReactNode; iconBg: string; title: string; time: string;
}) {
  return (
    <div className="flex items-center gap-3 py-3 border-b-[0.5px] border-black/5 dark:border-white/5 last:border-0">
      <div className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 ${iconBg}`}>
        {icon}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-gray-800 dark:text-slate-200 truncate">{title}</p>
        <p className="text-xs text-gray-400 dark:text-slate-500">{time}</p>
      </div>
    </div>
  );
}

// ─── Main dashboard content ───────────────────────────────────────────────────
export default function DashboardPage() {
  return (
    <>
      {/* Page heading */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-gray-900 dark:text-slate-100">
            Good morning, Roland 👋
          </h1>
          <p className="text-sm text-gray-500 dark:text-slate-400 mt-1">Here&apos;s what&apos;s happening with your projects today.</p>
        </div>
        <button className="flex items-center gap-2 text-sm text-gray-600 dark:text-slate-400 bg-white dark:bg-[#0f1117] dark:border-white/5 border-[0.5px] border-black/5 dark:border-white/5 px-4 py-2 rounded-xl hover:bg-gray-50 dark:bg-[#151b2b] transition-colors font-medium self-start sm:self-auto shadow-sm">
          <svg className="h-4 w-4 text-gray-400 dark:text-slate-500" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5" />
          </svg>
          Last 7 days
          <ChevronDown className="h-3.5 w-3.5 text-gray-400 dark:text-slate-500" />
        </button>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 mb-6">
        <StatCard
          icon={<Layers className="h-5 w-5 text-indigo-500" />}
          iconBg="bg-indigo-50 dark:bg-indigo-500/10"
          label="Total Projects"
          value="3"
          change="50%"
          sub="+1 from last week"
        />
        <StatCard
          icon={<Database className="h-5 w-5 text-blue-500" />}
          iconBg="bg-blue-50"
          label="Database Records"
          value="12,548"
          change="24%"
          sub="+2,438 from last week"
        />
        <StatCard
          icon={<Users className="h-5 w-5 text-emerald-500" />}
          iconBg="bg-emerald-50"
          label="Active Users"
          value="892"
          change="18%"
          sub="+136 from last week"
        />
        <StatCard
          icon={<Folder className="h-5 w-5 text-violet-500" />}
          iconBg="bg-violet-50"
          label="Storage Used"
          value="2.4 GB"
          change="12%"
          sub="+256 MB from last week"
        />
      </div>

      {/* Chart + Activity + Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">

        {/* API Requests chart */}
        <div className="lg:col-span-1 xl:col-span-1 bg-white dark:bg-[#0f1117] rounded-xl border-[0.5px] border-black/5 dark:border-white/5 p-4 shadow-none lg:col-span-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-6 gap-2">
            <h2 className="font-bold text-gray-900 dark:text-slate-100 text-lg">API Requests</h2>
            <div className="flex items-center gap-3 text-sm">
              <span className="text-gray-500 dark:text-slate-400 font-medium">12,548 total requests</span>
              <span className="flex items-center gap-1 text-emerald-600 font-semibold bg-emerald-50 px-2 py-0.5 rounded-full text-xs">
                <TrendingUp className="h-3 w-3" /> 24%
              </span>
            </div>
          </div>
          {/* Chart area */}
          <div className="relative h-48 sm:h-56">
            <Sparkline />
            {/* Y-axis labels */}
            <div className="absolute left-0 top-0 bottom-6 flex flex-col justify-between text-[10px] text-gray-400 dark:text-slate-500 pointer-events-none">
              {["4K", "3K", "2K", "1K", "0"].map(l => <span key={l}>{l}</span>)}
            </div>
            {/* Tooltip mock */}
            <div className="absolute left-[34%] top-[30%] bg-gray-900 text-white text-xs px-3 py-2 rounded-xl shadow-xl pointer-events-none">
              <p className="text-gray-400 dark:text-slate-500 text-[10px] mb-0.5">Oct 4, 2024</p>
              <p className="font-bold">2,842 requests</p>
            </div>
          </div>
          {/* X-axis */}
          <div className="flex justify-between text-[10px] text-gray-400 dark:text-slate-500 mt-2 pl-6">
            {["Oct 1","Oct 2","Oct 3","Oct 4","Oct 5","Oct 6","Oct 7"].map(d => <span key={d}>{d}</span>)}
          </div>
        </div>

        {/* Recent Activity */}
        <div className="bg-white dark:bg-[#0f1117] rounded-xl border-[0.5px] border-black/5 dark:border-white/5 p-4 shadow-none">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-bold text-gray-900 dark:text-slate-100">Recent Activity</h2>
            <Link href="#" className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold flex items-center gap-1 hover:gap-1.5 transition-all">
              View all <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <div className="flex flex-col">
            <ActivityItem
              icon={<Users className="h-4 w-4 text-emerald-600" />}
              iconBg="bg-emerald-50"
              title="New user registered"
              time="2 minutes ago"
            />
            <ActivityItem
              icon={<Package className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />}
              iconBg="bg-indigo-50 dark:bg-indigo-500/10"
              title="Product created"
              time="12 minutes ago"
            />
            <ActivityItem
              icon={<FileText className="h-4 w-4 text-blue-600" />}
              iconBg="bg-blue-50"
              title="File uploaded"
              time="1 hour ago"
            />
            <ActivityItem
              icon={<ShoppingCart className="h-4 w-4 text-amber-600" />}
              iconBg="bg-amber-50"
              title="Order created"
              time="2 hours ago"
            />
            <ActivityItem
              icon={<Database className="h-4 w-4 text-red-500" />}
              iconBg="bg-red-50"
              title="Database record updated"
              time="3 hours ago"
            />
          </div>
        </div>
      </div>

      {/* Quick Actions — full width below on medium, right column on xl */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 mb-6">
        <div className="xl:col-span-2 order-2 xl:order-1">
          {/* Quick Actions compact on non-xl */}
          <div className="bg-white dark:bg-[#0f1117] rounded-xl border-[0.5px] border-black/5 dark:border-white/5 p-4 shadow-none xl:hidden mb-4">
            <h2 className="font-bold text-gray-900 dark:text-slate-100 mb-4">Quick Actions</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { icon: <Plus className="h-4 w-4" />, label: "New project", primary: true },
                { icon: <Key className="h-4 w-4" />, label: "Get API keys" },
                { icon: <Database className="h-4 w-4" />, label: "Create collection" },
                { icon: <Folder className="h-4 w-4" />, label: "Upload file" },
              ].map((a, i) => (
                <button key={i} className={`flex flex-col items-center justify-center gap-2 p-3 rounded-xl text-xs font-medium transition-all ${
                  a.primary
                    ? "bg-indigo-600 text-white hover:bg-indigo-700"
                    : "bg-gray-50 dark:bg-[#151b2b] text-gray-700 dark:text-slate-300 hover:bg-gray-100 dark:bg-[#1e293b] border-[0.5px] border-black/5/50 dark:border-white/5"
                }`}>
                  {a.icon} {a.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Quick Actions sidebar panel — xl only */}
        <div className="order-1 xl:order-2">
          <div className="bg-white dark:bg-[#0f1117] rounded-xl border-[0.5px] border-black/5 dark:border-white/5 p-4 shadow-none">
            <h2 className="font-bold text-gray-900 dark:text-slate-100 mb-4">Quick Actions</h2>
            <div className="flex flex-col gap-2">
              <button className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold h-10 rounded-xl transition-colors">
                <Plus className="h-4 w-4" /> Create new project
              </button>
              {[
                { icon: <Key className="h-4 w-4 text-gray-400 dark:text-slate-500" />, label: "Get API keys" },
                { icon: <Database className="h-4 w-4 text-gray-400 dark:text-slate-500" />, label: "Create collection" },
                { icon: <Folder className="h-4 w-4 text-gray-400 dark:text-slate-500" />, label: "Upload file" },
                { icon: <BookOpen className="h-4 w-4 text-gray-400 dark:text-slate-500" />, label: "View documentation" },
              ].map((a, i) => (
                <button key={i} className="w-full flex items-center gap-3 text-sm text-gray-700 dark:text-slate-300 h-10 px-3 rounded-xl hover:bg-gray-50 dark:bg-[#151b2b] transition-colors border-[0.5px] border-black/5/50 dark:border-white/5">
                  {a.icon} {a.label}
                </button>
              ))}
            </div>

            {/* Upgrade banner */}
            <div className="mt-5 relative overflow-hidden bg-gradient-to-br from-indigo-50 to-purple-50 rounded-xl p-4 border-[0.5px] border-indigo-100 dark:border-indigo-500/20">
              <div className="absolute top-0 right-0 w-20 h-20 bg-indigo-200/40 rounded-full -translate-y-4 translate-x-4" />
              <Crown className="h-5 w-5 text-amber-500 mb-2" />
              <p className="font-bold text-gray-900 dark:text-slate-100 text-sm mb-1">Upgrade to Pro</p>
              <p className="text-xs text-gray-500 dark:text-slate-400 mb-3">Get more storage, higher limits and advanced features.</p>
              <button className="w-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold h-8 rounded-lg transition-colors flex items-center justify-center gap-1.5">
                Upgrade plan <ArrowRight className="h-3 w-3" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Your Projects */}
      <div className="bg-white dark:bg-[#0f1117] rounded-xl border-[0.5px] border-black/5 dark:border-white/5 p-4 shadow-none mb-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="font-bold text-gray-900 dark:text-slate-100 text-lg">Your Projects</h2>
            <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">Manage your projects and create new ones.</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400 dark:text-slate-500 pointer-events-none" />
              <input
                type="text"
                placeholder="Search projects..."
                className="pl-8 pr-4 h-8 text-xs bg-gray-50 dark:bg-[#151b2b] border-[0.5px] border-black/5 dark:border-white/5 rounded-lg focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 transition-all w-44"
              />
            </div>
            <Link href="#" className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold flex items-center gap-1 hover:gap-1.5 transition-all whitespace-nowrap">
              View all <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          <ProjectCard
            name="E-commerce App"
            desc="Online store with products, orders and customers."
            status="Active"
            icon={<ShoppingBag className="h-5 w-5 text-indigo-500" />}
            iconBg="bg-indigo-50 dark:bg-indigo-500/10"
            records="12,548"
            users="892"
            storage="2.4 GB"
            created="5 May 2024"
          />
          <ProjectCard
            name="School Portal"
            desc="Student management system."
            status="Active"
            icon={<GraduationCap className="h-5 w-5 text-emerald-500" />}
            iconBg="bg-emerald-50"
            records="8,210"
            users="342"
            storage="1.1 GB"
            created="12 Apr 2024"
          />
          <ProjectCard
            name="Finance Tracker"
            desc="Personal finance management app."
            status="Development"
            icon={<BarChart3 className="h-5 w-5 text-amber-500" />}
            iconBg="bg-amber-50"
            records="2,341"
            users="120"
            storage="512 MB"
            created="1 Mar 2024"
          />
        </div>
      </div>
    </>
  );
}
