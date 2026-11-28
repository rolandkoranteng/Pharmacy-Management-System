"use client";

import Link from "next/link";
import {
  Layers, Database, Folder, Users, Search, Plus, MoreHorizontal,
  ShoppingBag, GraduationCap, BarChart3, Heart, Home,
  TrendingUp, Filter, ArrowDownUp, LayoutGrid, List, ArrowRight, ChevronDown
} from "lucide-react";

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
function ProjectCard({ name, desc, status, icon, iconBg, records, users, storage, created, updated }: {
  name: string; desc: string; status: "Active" | "Development" | "Paused";
  icon: React.ReactNode; iconBg: string;
  records: string; users: string; storage: string; created: string; updated: string;
}) {
  const statusColor = status === "Active"
    ? "bg-emerald-50 text-emerald-600"
    : status === "Development"
      ? "bg-amber-50 text-amber-600"
      : "bg-gray-100 dark:bg-[#1e293b] text-gray-600 dark:text-slate-400";

  return (
    <div className="bg-white dark:bg-[#0f1117] rounded-xl border-[0.5px] border-black/5 dark:border-white/5 p-4 shadow-none hover:shadow-none transition-all group flex flex-col h-full">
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
        <button className="text-gray-400 dark:text-slate-500 hover:text-gray-600 dark:text-slate-400 transition-colors p-1 rounded-md hover:bg-gray-50 dark:bg-[#151b2b]">
          <MoreHorizontal className="h-4 w-4" />
        </button>
      </div>
      
      <p className="text-xs text-gray-500 dark:text-slate-400 mb-4 leading-relaxed flex-grow">{desc}</p>
      
      <div className="grid grid-cols-3 gap-2 mb-4 py-3 border-t-[0.5px] border-b-[0.5px] border-black/5 dark:border-white/5 shrink-0">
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
      
      <div className="flex items-center justify-between shrink-0 mt-auto">
        <p className="text-[11px] text-gray-400 dark:text-slate-500">Created {created} • Updated {updated}</p>
        <button className="w-7 h-7 flex items-center justify-center bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 rounded-lg hover:bg-indigo-100 transition-colors">
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

// ─── Main Projects Page ───────────────────────────────────────────────────────
export default function ProjectsPage() {
  return (
    <>
      {/* Page heading */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-gray-900 dark:text-slate-100">
            Projects
          </h1>
          <p className="text-sm text-gray-500 dark:text-slate-400 mt-1">Create and manage your backend projects. Each project has its own database, authentication, storage and API keys.</p>
        </div>
        <button className="flex items-center gap-2 text-sm text-white bg-indigo-600 px-4 py-2.5 rounded-xl hover:bg-indigo-700 transition-colors font-medium self-start sm:self-auto shadow-sm shrink-0">
          <Plus className="h-4 w-4" />
          Create new project
        </button>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 mb-8">
        <StatCard
          icon={<Layers className="h-5 w-5 text-indigo-500" />}
          iconBg="bg-indigo-50 dark:bg-indigo-500/10"
          label="Total Projects"
          value="3"
          change="50%"
          sub="+1 from last month"
        />
        <StatCard
          icon={<Database className="h-5 w-5 text-blue-500" />}
          iconBg="bg-blue-50"
          label="Total Records"
          value="22,759"
          change="24%"
          sub="+4,328 from last month"
        />
        <StatCard
          icon={<Users className="h-5 w-5 text-emerald-500" />}
          iconBg="bg-emerald-50"
          label="Total Active Users"
          value="1,934"
          change="18%"
          sub="+296 from last month"
        />
        <StatCard
          icon={<Folder className="h-5 w-5 text-violet-500" />}
          iconBg="bg-violet-50"
          label="Total Storage"
          value="4.1 GB"
          change="12%"
          sub="+520 MB from last month"
        />
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col md:flex-row gap-4 mb-6 justify-between">
        <div className="relative w-full md:max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 dark:text-slate-500 pointer-events-none" />
          <input
            type="text"
            placeholder="Search projects..."
            className="w-full pl-10 pr-4 h-10 text-sm bg-white dark:bg-[#0f1117] dark:border-white/5 border-[0.5px] border-black/5 dark:border-white/5 rounded-xl text-gray-700 dark:text-slate-300 placeholder-gray-400 focus:outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100/50 transition-all shadow-sm"
          />
        </div>
        <div className="flex items-center gap-3 w-full md:w-auto">
          <button className="flex-1 md:flex-none flex items-center justify-between gap-3 text-sm text-gray-600 dark:text-slate-400 bg-white dark:bg-[#0f1117] dark:border-white/5 border-[0.5px] border-black/5 dark:border-white/5 h-10 px-4 rounded-xl hover:bg-gray-50 dark:bg-[#151b2b] transition-colors shadow-sm font-medium">
            <span className="flex items-center gap-2"><Filter className="h-4 w-4 text-gray-400 dark:text-slate-500" /> All projects</span>
            <ChevronDown className="h-3.5 w-3.5 text-gray-400 dark:text-slate-500" />
          </button>
          <button className="flex-1 md:flex-none flex items-center justify-between gap-3 text-sm text-gray-600 dark:text-slate-400 bg-white dark:bg-[#0f1117] dark:border-white/5 border-[0.5px] border-black/5 dark:border-white/5 h-10 px-4 rounded-xl hover:bg-gray-50 dark:bg-[#151b2b] transition-colors shadow-sm font-medium">
            <span className="flex items-center gap-2"><ArrowDownUp className="h-4 w-4 text-gray-400 dark:text-slate-500" /> Last updated</span>
            <ChevronDown className="h-3.5 w-3.5 text-gray-400 dark:text-slate-500" />
          </button>
          <div className="flex items-center bg-white dark:bg-[#0f1117] dark:border-white/5 border-[0.5px] border-black/5 dark:border-white/5 rounded-xl p-0.5 shadow-sm">
            <button className="p-2 bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 rounded-lg">
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button className="p-2 text-gray-400 dark:text-slate-500 hover:text-gray-600 dark:text-slate-400 rounded-lg">
              <List className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Projects Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 gap-5 pb-8">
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
          updated="2 hours ago"
        />
        <ProjectCard
          name="School Portal"
          desc="Student management system for schools and universities."
          status="Active"
          icon={<GraduationCap className="h-5 w-5 text-blue-500" />}
          iconBg="bg-blue-50"
          records="8,210"
          users="342"
          storage="1.1 GB"
          created="12 Apr 2024"
          updated="1 day ago"
        />
        <ProjectCard
          name="Finance Tracker"
          desc="Personal finance management application."
          status="Development"
          icon={<BarChart3 className="h-5 w-5 text-emerald-500" />}
          iconBg="bg-emerald-50"
          records="2,341"
          users="120"
          storage="512 MB"
          created="1 Mar 2024"
          updated="3 days ago"
        />
        <ProjectCard
          name="HealthConnect"
          desc="Healthcare appointment and patient management."
          status="Paused"
          icon={<Heart className="h-5 w-5 text-pink-500" />}
          iconBg="bg-pink-50"
          records="4,320"
          users="210"
          storage="1.8 GB"
          created="18 Feb 2024"
          updated="1 week ago"
        />
        <ProjectCard
          name="Real Estate Hub"
          desc="Property listings and real estate management platform."
          status="Active"
          icon={<Home className="h-5 w-5 text-amber-500" />}
          iconBg="bg-amber-50"
          records="6,784"
          users="412"
          storage="1.5 GB"
          created="10 Jan 2024"
          updated="2 days ago"
        />
        
        {/* Create new project card */}
        <button className="flex flex-col items-center justify-center bg-transparent border-2 border-dashed border-indigo-200 dark:border-indigo-500/30 rounded-2xl p-6 h-full min-h-[220px] text-center hover:bg-indigo-50 dark:bg-indigo-500/10/50 hover:border-indigo-300 transition-colors group">
          <div className="w-12 h-12 bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 rounded-full flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
            <Plus className="h-6 w-6" />
          </div>
          <h4 className="font-bold text-gray-900 dark:text-slate-100 mb-2">Create a new project</h4>
          <p className="text-xs text-gray-500 dark:text-slate-400 mb-6 max-w-[200px] leading-relaxed">
            Set up a new project and start building with our powerful backend services.
          </p>
          <div className="flex items-center gap-2 bg-indigo-600 text-white text-sm font-semibold px-5 py-2.5 rounded-xl group-hover:bg-indigo-700 transition-colors shadow-sm">
            <Plus className="h-4 w-4" /> Create project
          </div>
        </button>
      </div>
    </>
  );
}
