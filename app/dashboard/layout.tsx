"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard, Layers, Database, Shield, Folder, Key, Radio,
  Settings, BookOpen, HelpCircle, Search, Bell, ChevronDown, ArrowRight
} from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";

// ─── Sidebar nav item ────────────────────────────────────────────────────────
function NavItem({ icon, label, active = false, href = "#" }: { icon: React.ReactNode; label: string; active?: boolean; href?: string }) {
  return (
    <Link
      href={href}
      className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
        active
          ? "bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-semibold"
          : "text-gray-500 dark:text-slate-400 hover:bg-gray-100 dark:bg-[#1e293b] hover:text-gray-800 dark:text-slate-200"
      }`}
    >
      <span className={active ? "text-indigo-500" : "text-gray-400 dark:text-slate-500"}>{icon}</span>
      {label}
    </Link>
  );
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const pathname = usePathname();

  const sidebarContent = (
    <aside className="w-[240px] flex-shrink-0 flex flex-col bg-white dark:bg-[#0f1117] dark:border-white/5 border-r-[0.5px] border-black/5/50 dark:border-white/5 h-screen sticky top-0">
      {/* Logo */}
      <div className="px-5 py-5 border-b-[0.5px] border-black/5/50 dark:border-white/5 shrink-0">
        <Link href="/" className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-400 via-indigo-500 to-indigo-700 flex items-center justify-center shadow-md">
            <Layers className="h-4 w-4 text-white" />
          </div>
          <span className="font-bold text-gray-900 dark:text-slate-100 text-base tracking-tight">MyBaaS</span>
        </Link>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-4 py-6 flex flex-col gap-1.5 overflow-y-auto">
        <NavItem icon={<LayoutDashboard className="h-4 w-4" />} label="Dashboard" active={pathname === "/dashboard"} href="/dashboard" />
        <NavItem icon={<Layers className="h-4 w-4" />} label="Projects" active={pathname?.startsWith("/dashboard/projects")} href="/dashboard/projects" />
        <NavItem icon={<Database className="h-4 w-4" />} label="Database" active={pathname?.startsWith("/dashboard/database")} href="/dashboard/database" />
        <NavItem icon={<Shield className="h-4 w-4" />} label="Authentication" active={pathname?.startsWith("/dashboard/auth")} href="/dashboard/auth" />
        <NavItem icon={<Folder className="h-4 w-4" />} label="Storage" active={pathname?.startsWith("/dashboard/storage")} href="/dashboard/storage" />
        <NavItem icon={<Key className="h-4 w-4" />} label="API Keys" active={pathname?.startsWith("/dashboard/api-keys")} href="/dashboard/api-keys" />
        <NavItem icon={<Radio className="h-4 w-4" />} label="Real-time" active={pathname?.startsWith("/dashboard/realtime")} href="/dashboard/realtime" />
        <NavItem icon={<Settings className="h-4 w-4" />} label="Settings" active={pathname?.startsWith("/dashboard/settings")} href="/dashboard/settings" />
      </nav>

      {/* Bottom */}
      <div className="px-4 pb-6 pt-4 flex flex-col gap-1 shrink-0 border-t-[0.5px] border-black/5 dark:border-white/5">
        <NavItem icon={<BookOpen className="h-4 w-4" />} label="Documentation" href="/docs" />
        <NavItem icon={<HelpCircle className="h-4 w-4" />} label="Support" href="/support" />

        {/* Plan banner */}
        <div className="mt-4 px-4 py-3.5 bg-indigo-50 dark:bg-indigo-500/10 rounded-xl border-[0.5px] border-indigo-100 dark:border-indigo-500/20">
          <p className="text-xs font-semibold text-gray-800 dark:text-slate-200 mb-1.5">Free Plan</p>
          <div className="w-full h-1.5 bg-indigo-100 rounded-full mb-2">
            <div className="h-full w-1/2 bg-indigo-600 rounded-full" />
          </div>
          <p className="text-[11px] text-gray-500 dark:text-slate-400 mb-3">500 MB of 1 GB used</p>
          <Link href="/pricing" className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 flex items-center gap-1 hover:gap-2 transition-all">
            Upgrade plan <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </div>
    </aside>
  );

  return (
    <div className="flex min-h-screen bg-gray-50 dark:bg-[#151b2b] font-sans">
      {/* Sidebar – desktop */}
      <div className="hidden md:flex relative z-20 shadow-sm">{sidebarContent}</div>

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setSidebarOpen(false)} />
          <div className="relative z-10 w-[240px] shadow-2xl h-full flex flex-col bg-white dark:bg-[#0f1117] dark:border-white/5">
             {sidebarContent}
             <button 
               onClick={() => setSidebarOpen(false)}
               className="absolute top-4 right-4 text-gray-400 dark:text-slate-500 hover:text-gray-600 dark:text-slate-400"
             >
               <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>
             </button>
          </div>
        </div>
      )}

      {/* Main Container */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">

        {/* Top bar */}
        <header className="bg-white dark:bg-[#0f1117] dark:border-white/5 border-b-[0.5px] border-black/5/50 dark:border-white/5 px-4 md:px-8 h-16 flex items-center gap-4 sticky top-0 z-30 shrink-0">
          {/* Mobile hamburger */}
          <button
            className="md:hidden text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:text-slate-300 mr-1 p-2 -ml-2 rounded-lg hover:bg-gray-100 dark:bg-[#1e293b] transition-colors"
            onClick={() => setSidebarOpen(true)}
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>

          {/* Search */}
          <div className="flex-1 max-w-xl relative hidden sm:block">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 dark:text-slate-500 pointer-events-none" />
            <input
              type="text"
              placeholder="Search projects, collections, or documentation..."
              className="w-full pl-10 pr-16 h-10 text-sm bg-gray-50 dark:bg-[#151b2b] border-[0.5px] border-black/5 dark:border-white/5 rounded-xl text-gray-700 dark:text-slate-300 placeholder-gray-400 focus:outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100/50 transition-all"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-gray-400 dark:text-slate-500 bg-white dark:bg-[#0f1117] dark:border-white/5 border-[0.5px] border-black/5 dark:border-white/5 shadow-sm px-1.5 py-0.5 rounded-md font-mono">Ctrl K</span>
          </div>
          <div className="flex-1 sm:hidden flex justify-end">
             <button className="w-10 h-10 flex items-center justify-center rounded-xl hover:bg-gray-100 dark:bg-[#1e293b] text-gray-500 dark:text-slate-400 transition-colors">
               <Search className="h-5 w-5" />
             </button>
          </div>

          <div className="flex items-center gap-3 ml-auto">
            {/* Theme Toggle */}
            <ThemeToggle />
            {/* Bell */}
            <button className="relative w-10 h-10 flex items-center justify-center rounded-xl hover:bg-gray-100 dark:bg-[#1e293b] text-gray-500 dark:text-slate-400 transition-colors">
              <Bell className="h-5 w-5" />
              <span className="absolute top-2.5 right-2.5 w-2 h-2 bg-red-500 border-2 border-white rounded-full" />
            </button>
            <div className="w-px h-6 bg-gray-200 hidden sm:block mx-1"></div>
            {/* User */}
            <button className="flex items-center gap-2.5 hover:bg-gray-50 dark:bg-[#151b2b] rounded-xl px-2 py-1.5 transition-colors">
              <div className="w-8 h-8 rounded-full bg-indigo-600 flex items-center justify-center text-white text-xs font-bold shadow-sm ring-2 ring-white">R</div>
              <div className="hidden sm:block text-left">
                <p className="text-xs font-semibold text-gray-800 dark:text-slate-200 leading-tight">Roland Koranteng</p>
                <p className="text-[10px] text-gray-500 dark:text-slate-400">Developer</p>
              </div>
              <ChevronDown className="h-4 w-4 text-gray-400 dark:text-slate-500 hidden sm:block ml-1" />
            </button>
          </div>
        </header>

        {/* Scrollable Page content */}
        <main className="flex-1 overflow-y-auto px-4 md:px-8 py-6 md:py-8 relative bg-gray-50/50 dark:bg-[#0b1120]">
          {children}
        </main>
      </div>
    </div>
  );
}
