"use client";

import { useState } from "react";
import Link from "next/link";
import {
  LayoutDashboard, Layers, Database, Shield, Folder, Key, Radio,
  Settings, BookOpen, HelpCircle, TrendingUp, Users, Search,
  Bell, ChevronDown, Plus, ArrowRight, MoreHorizontal, ShoppingBag,
  GraduationCap, BarChart3, Package, ShoppingCart, FileText, Crown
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

// ─── Sidebar nav item ────────────────────────────────────────────────────────
function NavItem({ icon, label, active = false, href = "#" }: { icon: React.ReactNode; label: string; active?: boolean; href?: string }) {
  return (
    <Link
      href={href}
      className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
        active
          ? "bg-indigo-50 text-indigo-600 font-semibold"
          : "text-gray-500 hover:bg-gray-100 hover:text-gray-800"
      }`}
    >
      <span className={active ? "text-indigo-500" : "text-gray-400"}>{icon}</span>
      {label}
    </Link>
  );
}

// ─── Stat card ───────────────────────────────────────────────────────────────
function StatCard({ icon, label, value, change, sub, iconBg }: {
  icon: React.ReactNode; label: string; value: string;
  change: string; sub: string; iconBg: string;
}) {
  return (
    <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm hover:shadow-md transition-shadow">
      <div className="flex items-center gap-3 mb-3">
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${iconBg}`}>
          {icon}
        </div>
        <span className="text-sm text-gray-500 font-medium">{label}</span>
      </div>
      <div className="text-2xl font-bold text-gray-900 mb-1">{value}</div>
      <div className="flex items-center gap-1.5 text-xs">
        <span className="text-emerald-600 font-semibold flex items-center gap-0.5">
          <TrendingUp className="h-3 w-3" /> {change}
        </span>
        <span className="text-gray-400">{sub}</span>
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
    <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm hover:shadow-md transition-all hover:-translate-y-0.5">
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${iconBg}`}>
            {icon}
          </div>
          <div>
            <h4 className="font-semibold text-gray-900 text-sm">{name}</h4>
            <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${statusColor}`}>
              ● {status}
            </span>
          </div>
        </div>
        <button className="text-gray-400 hover:text-gray-600 transition-colors p-1">
          <MoreHorizontal className="h-4 w-4" />
        </button>
      </div>
      <p className="text-xs text-gray-500 mb-4 leading-relaxed">{desc}</p>
      <div className="grid grid-cols-3 gap-2 mb-4 py-3 border-t border-b border-gray-50">
        {[
          { icon: <Database className="h-3 w-3 text-gray-400" />, val: records, label: "Records" },
          { icon: <Users className="h-3 w-3 text-gray-400" />, val: users, label: "Users" },
          { icon: <Folder className="h-3 w-3 text-gray-400" />, val: storage, label: "Storage" },
        ].map((s, i) => (
          <div key={i} className="flex flex-col items-center gap-1">
            <div className="flex items-center gap-1">{s.icon}<span className="text-xs font-semibold text-gray-700">{s.val}</span></div>
            <span className="text-[10px] text-gray-400">{s.label}</span>
          </div>
        ))}
      </div>
      <p className="text-[11px] text-gray-400">Created {created}</p>
    </div>
  );
}

// ─── Activity item ────────────────────────────────────────────────────────────
function ActivityItem({ icon, iconBg, title, time }: {
  icon: React.ReactNode; iconBg: string; title: string; time: string;
}) {
  return (
    <div className="flex items-center gap-3 py-3 border-b border-gray-50 last:border-0">
      <div className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 ${iconBg}`}>
        {icon}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-gray-800 truncate">{title}</p>
        <p className="text-xs text-gray-400">{time}</p>
      </div>
    </div>
  );
}

// ─── Main dashboard ───────────────────────────────────────────────────────────
export default function DashboardPage() {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const sidebarContent = (
    <aside className="w-[200px] flex-shrink-0 flex flex-col bg-white border-r border-gray-100 min-h-screen">
      {/* Logo */}
      <div className="px-4 py-5 border-b border-gray-100">
        <Link href="/" className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-400 via-indigo-500 to-indigo-700 flex items-center justify-center shadow-md">
            <Layers className="h-4 w-4 text-white" />
          </div>
          <span className="font-bold text-gray-900 text-base tracking-tight">MyBaaS</span>
        </Link>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-4 flex flex-col gap-1 overflow-y-auto">
        <NavItem icon={<LayoutDashboard className="h-4 w-4" />} label="Dashboard" active href="/dashboard" />
        <NavItem icon={<Layers className="h-4 w-4" />} label="Projects" href="/dashboard/projects" />
        <NavItem icon={<Database className="h-4 w-4" />} label="Database" href="/dashboard/database" />
        <NavItem icon={<Shield className="h-4 w-4" />} label="Authentication" href="/dashboard/auth" />
        <NavItem icon={<Folder className="h-4 w-4" />} label="Storage" href="/dashboard/storage" />
        <NavItem icon={<Key className="h-4 w-4" />} label="API Keys" href="/dashboard/api-keys" />
        <NavItem icon={<Radio className="h-4 w-4" />} label="Real-time" href="/dashboard/realtime" />
        <NavItem icon={<Settings className="h-4 w-4" />} label="Settings" href="/dashboard/settings" />
      </nav>

      {/* Bottom */}
      <div className="px-3 pb-4 flex flex-col gap-1">
        <NavItem icon={<BookOpen className="h-4 w-4" />} label="Documentation" href="/docs" />
        <NavItem icon={<HelpCircle className="h-4 w-4" />} label="Support" href="/support" />

        {/* Plan banner */}
        <div className="mt-3 px-3 py-3 bg-indigo-50 rounded-xl border border-indigo-100">
          <p className="text-xs font-semibold text-gray-800 mb-1">Free Plan</p>
          <div className="w-full h-1.5 bg-indigo-100 rounded-full mb-1.5">
            <div className="h-full w-1/2 bg-indigo-500 rounded-full" />
          </div>
          <p className="text-[11px] text-gray-500 mb-2">500 MB of 1 GB used</p>
          <Link href="/pricing" className="text-[11px] font-semibold text-indigo-600 flex items-center gap-1 hover:gap-2 transition-all">
            Upgrade plan <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </div>
    </aside>
  );

  return (
    <div className="flex min-h-screen bg-gray-50 font-sans">
      {/* Sidebar – desktop */}
      <div className="hidden md:flex">{sidebarContent}</div>

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setSidebarOpen(false)} />
          <div className="relative z-10">{sidebarContent}</div>
        </div>
      )}

      {/* Main */}
      <div className="flex-1 flex flex-col overflow-hidden">

        {/* Top bar */}
        <header className="bg-white border-b border-gray-100 px-4 md:px-8 h-14 flex items-center gap-4 sticky top-0 z-40">
          {/* Mobile hamburger */}
          <button
            className="md:hidden text-gray-500 hover:text-gray-700 mr-1"
            onClick={() => setSidebarOpen(true)}
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>

          {/* Search */}
          <div className="flex-1 max-w-xl relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 pointer-events-none" />
            <input
              type="text"
              placeholder="Search projects, collections, or documentation..."
              className="w-full pl-9 pr-16 h-9 text-sm bg-gray-50 border border-gray-200 rounded-lg text-gray-700 placeholder-gray-400 focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 transition-all"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-gray-400 bg-gray-200 px-1.5 py-0.5 rounded font-mono">Ctrl K</span>
          </div>

          <div className="flex items-center gap-3 ml-auto">
            {/* Bell */}
            <button className="relative w-8 h-8 flex items-center justify-center rounded-lg hover:bg-gray-100 text-gray-500 transition-colors">
              <Bell className="h-4 w-4" />
              <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 bg-red-500 rounded-full" />
            </button>
            {/* User */}
            <button className="flex items-center gap-2 hover:bg-gray-50 rounded-lg px-2 py-1.5 transition-colors">
              <div className="w-7 h-7 rounded-full bg-indigo-500 flex items-center justify-center text-white text-xs font-bold">R</div>
              <div className="hidden sm:block text-left">
                <p className="text-xs font-semibold text-gray-800 leading-tight">Roland Koranteng</p>
                <p className="text-[10px] text-gray-400">Developer</p>
              </div>
              <ChevronDown className="h-3.5 w-3.5 text-gray-400 hidden sm:block" />
            </button>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto px-4 md:px-8 py-6 md:py-8">

          {/* Page heading */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
            <div>
              <h1 className="text-2xl md:text-3xl font-bold text-gray-900">
                Good morning, Roland 👋
              </h1>
              <p className="text-sm text-gray-500 mt-1">Here&apos;s what&apos;s happening with your projects today.</p>
            </div>
            <button className="flex items-center gap-2 text-sm text-gray-600 bg-white border border-gray-200 px-4 py-2 rounded-xl hover:bg-gray-50 transition-colors font-medium self-start sm:self-auto">
              <svg className="h-4 w-4 text-gray-400" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5" />
              </svg>
              Last 7 days
              <ChevronDown className="h-3.5 w-3.5 text-gray-400" />
            </button>
          </div>

          {/* Stat cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 mb-6">
            <StatCard
              icon={<Layers className="h-5 w-5 text-indigo-500" />}
              iconBg="bg-indigo-50"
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
            <div className="lg:col-span-1 xl:col-span-1 bg-white rounded-2xl border border-gray-100 p-5 shadow-sm lg:col-span-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-6 gap-2">
                <h2 className="font-bold text-gray-900 text-lg">API Requests</h2>
                <div className="flex items-center gap-3 text-sm">
                  <span className="text-gray-500 font-medium">12,548 total requests</span>
                  <span className="flex items-center gap-1 text-emerald-600 font-semibold bg-emerald-50 px-2 py-0.5 rounded-full text-xs">
                    <TrendingUp className="h-3 w-3" /> 24%
                  </span>
                </div>
              </div>
              {/* Chart area */}
              <div className="relative h-48 sm:h-56">
                <Sparkline />
                {/* Y-axis labels */}
                <div className="absolute left-0 top-0 bottom-6 flex flex-col justify-between text-[10px] text-gray-400 pointer-events-none">
                  {["4K", "3K", "2K", "1K", "0"].map(l => <span key={l}>{l}</span>)}
                </div>
                {/* Tooltip mock */}
                <div className="absolute left-[34%] top-[30%] bg-gray-900 text-white text-xs px-3 py-2 rounded-xl shadow-xl pointer-events-none">
                  <p className="text-gray-400 text-[10px] mb-0.5">Oct 4, 2024</p>
                  <p className="font-bold">2,842 requests</p>
                </div>
              </div>
              {/* X-axis */}
              <div className="flex justify-between text-[10px] text-gray-400 mt-2 pl-6">
                {["Oct 1","Oct 2","Oct 3","Oct 4","Oct 5","Oct 6","Oct 7"].map(d => <span key={d}>{d}</span>)}
              </div>
            </div>

            {/* Recent Activity */}
            <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-bold text-gray-900">Recent Activity</h2>
                <Link href="#" className="text-xs text-indigo-600 font-semibold flex items-center gap-1 hover:gap-1.5 transition-all">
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
                  icon={<Package className="h-4 w-4 text-indigo-600" />}
                  iconBg="bg-indigo-50"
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
              <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm xl:hidden mb-4">
                <h2 className="font-bold text-gray-900 mb-4">Quick Actions</h2>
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
                        : "bg-gray-50 text-gray-700 hover:bg-gray-100 border border-gray-100"
                    }`}>
                      {a.icon} {a.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Quick Actions sidebar panel — xl only */}
            <div className="order-1 xl:order-2">
              <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
                <h2 className="font-bold text-gray-900 mb-4">Quick Actions</h2>
                <div className="flex flex-col gap-2">
                  <button className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold h-10 rounded-xl transition-colors">
                    <Plus className="h-4 w-4" /> Create new project
                  </button>
                  {[
                    { icon: <Key className="h-4 w-4 text-gray-400" />, label: "Get API keys" },
                    { icon: <Database className="h-4 w-4 text-gray-400" />, label: "Create collection" },
                    { icon: <Folder className="h-4 w-4 text-gray-400" />, label: "Upload file" },
                    { icon: <BookOpen className="h-4 w-4 text-gray-400" />, label: "View documentation" },
                  ].map((a, i) => (
                    <button key={i} className="w-full flex items-center gap-3 text-sm text-gray-700 h-10 px-3 rounded-xl hover:bg-gray-50 transition-colors border border-gray-100">
                      {a.icon} {a.label}
                    </button>
                  ))}
                </div>

                {/* Upgrade banner */}
                <div className="mt-5 relative overflow-hidden bg-gradient-to-br from-indigo-50 to-purple-50 rounded-xl p-4 border border-indigo-100">
                  <div className="absolute top-0 right-0 w-20 h-20 bg-indigo-200/40 rounded-full -translate-y-4 translate-x-4" />
                  <Crown className="h-5 w-5 text-amber-500 mb-2" />
                  <p className="font-bold text-gray-900 text-sm mb-1">Upgrade to Pro</p>
                  <p className="text-xs text-gray-500 mb-3">Get more storage, higher limits and advanced features.</p>
                  <button className="w-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold h-8 rounded-lg transition-colors flex items-center justify-center gap-1.5">
                    Upgrade plan <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Your Projects */}
          <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm mb-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <div>
                <h2 className="font-bold text-gray-900 text-lg">Your Projects</h2>
                <p className="text-xs text-gray-500 mt-0.5">Manage your projects and create new ones.</p>
              </div>
              <div className="flex items-center gap-3">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Search projects..."
                    className="pl-8 pr-4 h-8 text-xs bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 transition-all w-44"
                  />
                </div>
                <Link href="#" className="text-xs text-indigo-600 font-semibold flex items-center gap-1 hover:gap-1.5 transition-all whitespace-nowrap">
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
                iconBg="bg-indigo-50"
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

        </main>
      </div>
    </div>
  );
}
