"use client";

import { useState } from "react";
import {
  Users, UserCheck, UserPlus, ShieldAlert, BookOpen, Search, Filter, Plus,
  MoreHorizontal, Settings, ChevronLeft, ChevronRight, Mail, Smartphone,
  CheckCircle2, AlertCircle, RefreshCw, Lock, Clock, ChevronDown, ArrowRight,
  TrendingUp, TrendingDown
} from "lucide-react";

// ─── Stat card ───────────────────────────────────────────────────────────────
function StatCard({ icon, label, value, change, sub, iconBg, trend = "up" }: {
  icon: React.ReactNode; label: string; value: string;
  change: string; sub: string; iconBg: string; trend?: "up" | "down";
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
        <span className={`font-semibold flex items-center gap-0.5 ${trend === "up" ? "text-emerald-600" : "text-red-500"}`}>
          {trend === "up" ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />} {change}
        </span>
        <span className="text-gray-400 dark:text-slate-500">{sub}</span>
      </div>
    </div>
  );
}

// ─── Toggle Switch ────────────────────────────────────────────────────────────
function Toggle({ active }: { active: boolean }) {
  return (
    <div className={`w-9 h-5 rounded-full flex items-center p-0.5 transition-colors cursor-pointer shrink-0 ${active ? "bg-indigo-600" : "bg-gray-200"}`}>
      <div className={`w-4 h-4 bg-white dark:bg-[#0f1117] dark:border-white/5 rounded-full shadow-sm transition-transform ${active ? "translate-x-4" : "translate-x-0"}`} />
    </div>
  );
}

// ─── Charts ───────────────────────────────────────────────────────────────────
function AuthAnalyticsChart() {
  return (
    <div className="relative h-40 w-full mt-4">
      {/* Background grid lines */}
      <div className="absolute inset-0 flex flex-col justify-between border-b-[0.5px] border-black/5/50 dark:border-white/5 pb-5">
        {[200, 150, 100, 50, 0].map(val => (
          <div key={val} className="flex items-center gap-2">
            <span className="text-[9px] text-gray-400 dark:text-slate-500 w-6 text-right">{val}</span>
            <div className="flex-1 h-px bg-gray-50 dark:bg-[#151b2b]" />
          </div>
        ))}
      </div>
      
      {/* SVG Lines */}
      <svg className="absolute inset-0 w-full h-full pb-5 pl-10 pr-2 pt-2" preserveAspectRatio="none" viewBox="0 0 100 100">
        {/* Sign-ins line (Blue) */}
        <path d="M0,70 L10,65 L20,45 L30,55 L40,40 L50,60 L60,50 L70,30 L80,55 L90,35 L100,60" fill="none" stroke="#3b82f6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        {/* Points for Sign-ins */}
        <circle cx="20" cy="45" r="2" fill="#3b82f6" />
        <circle cx="40" cy="40" r="2" fill="#3b82f6" />
        <circle cx="70" cy="30" r="2" fill="#3b82f6" />
        
        {/* Signups line (Purple) */}
        <path d="M0,90 L10,85 L20,95 L30,80 L40,90 L50,75 L60,85 L70,70 L80,85 L90,75 L100,80" fill="none" stroke="#8b5cf6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        {/* Points for Signups */}
        <circle cx="30" cy="80" r="2" fill="#8b5cf6" />
        <circle cx="50" cy="75" r="2" fill="#8b5cf6" />
        <circle cx="70" cy="70" r="2" fill="#8b5cf6" />
      </svg>
      
      {/* X Axis labels */}
      <div className="absolute bottom-0 left-10 right-2 flex justify-between text-[9px] text-gray-400 dark:text-slate-500">
        <span>Sep 10</span><span>Sep 15</span><span>Sep 20</span><span>Sep 25</span><span>Sep 30</span><span>Oct 5</span><span>Oct 9</span>
      </div>
    </div>
  );
}

function DonutChart() {
  return (
    <div className="relative w-32 h-32 shrink-0">
      <svg viewBox="0 0 36 36" className="w-full h-full transform -rotate-90">
        {/* Customers (79.8%) - Indigo */}
        <path
          d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
          fill="none" stroke="#6366f1" strokeWidth="4"
          strokeDasharray="80, 100"
        />
        {/* Admins (7.6%) - Blue */}
        <path
          d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
          fill="none" stroke="#3b82f6" strokeWidth="4"
          strokeDasharray="7.6, 100" strokeDashoffset="-80"
        />
        {/* Moderators (6.3%) - Sky */}
        <path
          d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
          fill="none" stroke="#0ea5e9" strokeWidth="4"
          strokeDasharray="6.3, 100" strokeDashoffset="-87.6"
        />
        {/* Others (6.3%) - Gray */}
        <path
          d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
          fill="none" stroke="#9ca3af" strokeWidth="4"
          strokeDasharray="6.1, 100" strokeDashoffset="-93.9"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-xl font-bold text-gray-900 dark:text-slate-100">892</span>
        <span className="text-[9px] text-gray-500 dark:text-slate-400">Total users</span>
      </div>
    </div>
  );
}

// ─── Main Page Component ──────────────────────────────────────────────────────
export default function AuthPage() {
  const [activeTab, setActiveTab] = useState("Users");

  const usersData = [
    { name: "John Doe", email: "john@example.com", role: "Customer", status: "Active", lastSign: "Oct 9, 2024, 10:24 AM", color: "bg-purple-100 text-purple-700" },
    { name: "Sarah Mensah", email: "sarah@gmail.com", role: "Customer", status: "Active", lastSign: "Oct 8, 2024, 8:12 PM", color: "bg-blue-100 text-blue-700" },
    { name: "Kwame Asante", email: "kwame@mail.com", role: "Admin", status: "Active", lastSign: "Oct 8, 2024, 6:45 PM", color: "bg-indigo-100 text-indigo-700 dark:text-indigo-300" },
    { name: "Ama Boateng", email: "ama@gmail.com", role: "Customer", status: "Inactive", lastSign: "Oct 6, 2024, 4:12 PM", color: "bg-emerald-100 text-emerald-700" },
    { name: "Eric Opoku", email: "eric@mail.com", role: "Customer", status: "Active", lastSign: "Oct 6, 2024, 1:20 PM", color: "bg-blue-100 text-blue-700" },
    { name: "Akosua Serwaa", email: "akosua@gmail.com", role: "Moderator", status: "Active", lastSign: "Oct 5, 2024, 11:08 AM", color: "bg-purple-100 text-purple-700" },
    { name: "Daniel Mensah", email: "daniel@mail.com", role: "Customer", status: "Active", lastSign: "Oct 4, 2024, 9:33 PM", color: "bg-indigo-100 text-indigo-700 dark:text-indigo-300" },
    { name: "Linda Adjei", email: "linda@gmail.com", role: "Customer", status: "Inactive", lastSign: "Oct 3, 2024, 5:21 PM", color: "bg-red-100 text-red-700" },
  ];

  const getRoleBadge = (role: string) => {
    switch (role) {
      case "Admin": return "bg-purple-50 text-purple-600";
      case "Moderator": return "bg-emerald-50 text-emerald-600";
      default: return "bg-blue-50 text-blue-600";
    }
  };

  return (
    <div className="max-w-[1400px] mx-auto pb-10">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-8">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-indigo-50 dark:bg-indigo-500/10 flex items-center justify-center shrink-0 border-[0.5px] border-indigo-200 dark:border-indigo-500/30">
            <Users className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
          </div>
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-gray-900 dark:text-slate-100 leading-tight mb-1">Authentication</h1>
            <p className="text-sm text-gray-500 dark:text-slate-400">Manage how your users sign up, sign in, and access your application.</p>
          </div>
        </div>
        <button className="flex items-center gap-2 text-sm text-indigo-600 dark:text-indigo-400 bg-white dark:bg-[#0f1117] dark:border-white/5 border-[0.5px] border-indigo-200 dark:border-indigo-500/30 px-4 py-2.5 rounded-xl hover:bg-indigo-50 dark:bg-indigo-500/10 transition-colors font-medium shadow-sm shrink-0">
          <BookOpen className="h-4 w-4" /> View documentation
        </button>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 mb-8">
        <StatCard
          icon={<Users className="h-5 w-5 text-indigo-500" />}
          iconBg="bg-indigo-50 dark:bg-indigo-500/10"
          label="Total Users"
          value="892"
          change="12%"
          sub="+96 from last month"
        />
        <StatCard
          icon={<UserCheck className="h-5 w-5 text-emerald-500" />}
          iconBg="bg-emerald-50"
          label="Active Users"
          value="764"
          change="18%"
          sub="+116 from last month"
        />
        <StatCard
          icon={<UserPlus className="h-5 w-5 text-rose-500" />}
          iconBg="bg-rose-50"
          label="New Signups (30 days)"
          value="128"
          change="24%"
          sub="+25 from last month"
        />
        <StatCard
          icon={<ShieldAlert className="h-5 w-5 text-violet-500" />}
          iconBg="bg-violet-50"
          label="Failed Logins (30 days)"
          value="36"
          change="18%"
          sub="-8 from last month"
          trend="down"
        />
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-6 border-b-[0.5px] border-black/5 dark:border-white/5 mb-6 overflow-x-auto hide-scrollbar">
        {["Users", "Providers", "Email Templates", "Security", "Sessions", "User Roles", "MFA", "Settings"].map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`pb-3 text-sm font-medium whitespace-nowrap transition-colors relative ${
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

      {/* Main Grid Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left Column (Users Table & Charts) */}
        <div className="lg:col-span-2 flex flex-col gap-6">
          
          {/* Users Table */}
          <div className="bg-white dark:bg-[#0f1117] rounded-xl border-[0.5px] border-black/5 dark:border-white/5 shadow-none overflow-hidden flex flex-col">
            <div className="p-5 border-b-[0.5px] border-black/5/50 dark:border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-gray-900 dark:text-slate-100">Users</h2>
                <p className="text-xs text-gray-500 dark:text-slate-400 mt-1">Manage your application users, view their details and auth status.</p>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400 dark:text-slate-500" />
                  <input
                    type="text"
                    placeholder="Search users..."
                    className="w-40 sm:w-48 pl-8 pr-4 h-9 text-xs bg-white dark:bg-[#0f1117] dark:border-white/5 border-[0.5px] border-black/5 dark:border-white/5 rounded-lg focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 transition-all shadow-sm"
                  />
                </div>
                <button className="flex items-center gap-2 text-xs font-medium text-gray-600 dark:text-slate-400 bg-white dark:bg-[#0f1117] dark:border-white/5 border-[0.5px] border-black/5 dark:border-white/5 h-9 px-3 rounded-lg hover:bg-gray-50 dark:bg-[#151b2b] shadow-sm shrink-0">
                  <Filter className="h-3.5 w-3.5" /> Filter
                </button>
                <button className="flex items-center gap-1.5 text-xs font-medium text-white bg-indigo-600 h-9 px-3 rounded-lg hover:bg-indigo-700 shadow-sm shrink-0">
                  <Plus className="h-3.5 w-3.5" /> Add user
                </button>
              </div>
            </div>
            
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[700px]">
                <thead>
                  <tr className="border-b-[0.5px] border-black/5/50 dark:border-white/5 bg-gray-50/50 dark:bg-[#0b1120]">
                    <th className="p-3 pl-5 w-10"><input type="checkbox" className="rounded text-indigo-600 dark:text-indigo-400 border-gray-300 focus:ring-indigo-500" /></th>
                    <th className="p-3 text-xs font-bold text-gray-500 dark:text-slate-400">User</th>
                    <th className="p-3 text-xs font-bold text-gray-500 dark:text-slate-400">Email</th>
                    <th className="p-3 text-xs font-bold text-gray-500 dark:text-slate-400">Role</th>
                    <th className="p-3 text-xs font-bold text-gray-500 dark:text-slate-400">Status</th>
                    <th className="p-3 text-xs font-bold text-gray-500 dark:text-slate-400">Last sign in</th>
                    <th className="p-3 text-xs font-bold text-gray-500 dark:text-slate-400 text-center w-16">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50 text-sm">
                  {usersData.map((user, i) => (
                    <tr key={i} className="hover:bg-gray-50 dark:hover:bg-slate-800/50/80 dark:bg-[#151b2b]/80 transition-colors">
                      <td className="p-3 pl-5"><input type="checkbox" className="rounded text-indigo-600 dark:text-indigo-400 border-gray-300 focus:ring-indigo-500" /></td>
                      <td className="p-3">
                        <div className="flex items-center gap-3">
                          <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${user.color}`}>
                            {user.name.charAt(0)}
                          </div>
                          <span className="font-semibold text-gray-800 dark:text-slate-200 text-[13px]">{user.name}</span>
                        </div>
                      </td>
                      <td className="p-3 text-gray-500 dark:text-slate-400 text-[13px]">{user.email}</td>
                      <td className="p-3">
                        <span className={`px-2.5 py-1 rounded-md text-[10px] font-bold ${getRoleBadge(user.role)}`}>
                          {user.role}
                        </span>
                      </td>
                      <td className="p-3">
                        <span className={`flex items-center gap-1.5 text-[11px] font-semibold ${user.status === 'Active' ? 'text-emerald-600' : 'text-red-500'}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${user.status === 'Active' ? 'bg-emerald-500' : 'bg-red-500'}`}></span>
                          {user.status}
                        </span>
                      </td>
                      <td className="p-3 text-gray-500 dark:text-slate-400 text-xs">{user.lastSign}</td>
                      <td className="p-3 text-center">
                        <button className="text-gray-400 dark:text-slate-500 hover:text-gray-600 dark:text-slate-400 p-1 rounded hover:bg-gray-100 dark:bg-[#1e293b] transition-all">
                          <MoreHorizontal className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between p-4 border-t-[0.5px] border-black/5/50 dark:border-white/5 bg-gray-50/30 dark:bg-[#151b2b]/30">
              <div className="flex items-center gap-1">
                <button className="w-8 h-8 flex items-center justify-center rounded-lg border-[0.5px] border-black/5 dark:border-white/5 text-gray-400 dark:text-slate-500 hover:bg-gray-50 dark:bg-[#151b2b] bg-white dark:bg-[#0f1117] dark:border-white/5" disabled><ChevronLeft className="h-4 w-4" /></button>
                <button className="w-8 h-8 flex items-center justify-center rounded-lg border-[0.5px] border-indigo-200 dark:border-indigo-500/30 bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-medium text-sm">1</button>
                <button className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-gray-100 dark:bg-[#1e293b] text-gray-600 dark:text-slate-400 text-sm font-medium">2</button>
                <button className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-gray-100 dark:bg-[#1e293b] text-gray-600 dark:text-slate-400 text-sm font-medium">3</button>
                <button className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-gray-100 dark:bg-[#1e293b] text-gray-600 dark:text-slate-400 text-sm font-medium">4</button>
                <button className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-gray-100 dark:bg-[#1e293b] text-gray-600 dark:text-slate-400 text-sm font-medium">5</button>
                <span className="text-gray-400 dark:text-slate-500 mx-1">...</span>
                <button className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-gray-100 dark:bg-[#1e293b] text-gray-600 dark:text-slate-400 text-sm font-medium">45</button>
                <button className="w-8 h-8 flex items-center justify-center rounded-lg border-[0.5px] border-black/5 dark:border-white/5 text-gray-600 dark:text-slate-400 hover:bg-gray-50 dark:bg-[#151b2b] bg-white dark:bg-[#0f1117] dark:border-white/5"><ChevronRight className="h-4 w-4" /></button>
              </div>
              <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-slate-400">
                Rows per page
                <button className="flex items-center gap-2 bg-white dark:bg-[#0f1117] dark:border-white/5 border-[0.5px] border-black/5 dark:border-white/5 px-2 py-1 rounded-md hover:bg-gray-50 dark:bg-[#151b2b]">
                  8 <ChevronDown className="h-3 w-3" />
                </button>
              </div>
            </div>
          </div>
          
          {/* Analytics Row */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-[#0f1117] rounded-xl border-[0.5px] border-black/5 dark:border-white/5 shadow-none p-4">
              <div className="flex items-start justify-between mb-2">
                <div>
                  <h3 className="font-bold text-gray-900 dark:text-slate-100">Authentication analytics</h3>
                  <p className="text-xs text-gray-500 dark:text-slate-400 mt-1">User signups and sign-ins over the last 30 days.</p>
                </div>
                <div className="flex items-center gap-3 text-[10px] font-semibold">
                  <span className="flex items-center gap-1.5 text-gray-600 dark:text-slate-400"><div className="w-2 h-2 rounded-full bg-purple-500"/> Signups</span>
                  <span className="flex items-center gap-1.5 text-gray-600 dark:text-slate-400"><div className="w-2 h-2 rounded-full bg-blue-500"/> Sign-ins</span>
                </div>
              </div>
              <AuthAnalyticsChart />
            </div>
            
            <div className="bg-white dark:bg-[#0f1117] rounded-xl border-[0.5px] border-black/5 dark:border-white/5 shadow-none p-4">
              <h3 className="font-bold text-gray-900 dark:text-slate-100">User breakdown</h3>
              <p className="text-xs text-gray-500 dark:text-slate-400 mt-1 mb-4">Total users by role.</p>
              
              <div className="flex items-center justify-center gap-8">
                <DonutChart />
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-6 text-[11px]">
                    <span className="flex items-center gap-2 font-medium text-gray-700 dark:text-slate-300"><div className="w-2 h-2 rounded-full bg-indigo-600"/> Customers</span>
                    <span className="font-bold text-gray-900 dark:text-slate-100">712 <span className="text-gray-400 dark:text-slate-500 font-normal">(79.8%)</span></span>
                  </div>
                  <div className="flex items-center justify-between gap-6 text-[11px]">
                    <span className="flex items-center gap-2 font-medium text-gray-700 dark:text-slate-300"><div className="w-2 h-2 rounded-full bg-blue-500"/> Admins</span>
                    <span className="font-bold text-gray-900 dark:text-slate-100">68 <span className="text-gray-400 dark:text-slate-500 font-normal">(7.6%)</span></span>
                  </div>
                  <div className="flex items-center justify-between gap-6 text-[11px]">
                    <span className="flex items-center gap-2 font-medium text-gray-700 dark:text-slate-300"><div className="w-2 h-2 rounded-full bg-sky-500"/> Moderators</span>
                    <span className="font-bold text-gray-900 dark:text-slate-100">56 <span className="text-gray-400 dark:text-slate-500 font-normal">(6.3%)</span></span>
                  </div>
                  <div className="flex items-center justify-between gap-6 text-[11px]">
                    <span className="flex items-center gap-2 font-medium text-gray-700 dark:text-slate-300"><div className="w-2 h-2 rounded-full bg-gray-400"/> Others</span>
                    <span className="font-bold text-gray-900 dark:text-slate-100">56 <span className="text-gray-400 dark:text-slate-500 font-normal">(6.3%)</span></span>
                  </div>
                </div>
              </div>
            </div>
          </div>
          
        </div>

        {/* Right Column (Providers & Settings) */}
        <div className="lg:col-span-1 flex flex-col gap-6">
          
          {/* Auth Providers */}
          <div className="bg-white dark:bg-[#0f1117] rounded-xl border-[0.5px] border-black/5 dark:border-white/5 shadow-none p-4">
            <h2 className="text-lg font-bold text-gray-900 dark:text-slate-100">Auth Providers</h2>
            <p className="text-xs text-gray-500 dark:text-slate-400 mt-1 mb-5">Enable and configure sign-in methods for your application.</p>
            
            <div className="flex flex-col gap-1">
              {[
                { name: "Email/Password", desc: "Allow users to sign up and sign in with email.", icon: <Mail className="h-4 w-4 text-white" />, iconBg: "bg-blue-500", active: true },
                { name: "Google", desc: "Sign in with Google accounts.", icon: <span className="font-bold text-white text-xs">G</span>, iconBg: "bg-red-500", active: true },
                { name: "GitHub", desc: "Sign in with GitHub accounts.", icon: <span className="font-bold text-white text-xs">gh</span>, iconBg: "bg-gray-900", active: false },
                { name: "Phone", desc: "Sign in with phone number (OTP).", icon: <Smartphone className="h-4 w-4 text-white" />, iconBg: "bg-indigo-600", active: true },
                { name: "Facebook", desc: "Sign in with Facebook accounts.", icon: <span className="font-bold text-white text-xs">f</span>, iconBg: "bg-blue-600", active: false },
                { name: "Apple", desc: "Sign in with Apple accounts.", icon: <span className="font-bold text-white text-xs"></span>, iconBg: "bg-black", active: false },
              ].map((p, i) => (
                <div key={i} className="flex items-center justify-between py-3 border-b-[0.5px] border-black/5 dark:border-white/5 last:border-0">
                  <div className="flex items-center gap-3">
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 shadow-sm ${p.iconBg}`}>
                      {p.icon}
                    </div>
                    <div>
                      <p className="text-sm font-bold text-gray-900 dark:text-slate-100 leading-tight">{p.name}</p>
                      <p className="text-[10px] text-gray-500 dark:text-slate-400 mt-0.5">{p.desc}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 ml-4">
                    <Toggle active={p.active} />
                    <button className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 border-[0.5px] border-indigo-200 dark:border-indigo-500/30 bg-white dark:bg-[#0f1117] dark:border-white/5 px-3 py-1.5 rounded-lg hover:bg-indigo-50 dark:bg-indigo-500/10 transition-colors">
                      Configure
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
          
          {/* Quick Settings */}
          <div className="bg-white dark:bg-[#0f1117] rounded-xl border-[0.5px] border-black/5 dark:border-white/5 shadow-none p-4">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-bold text-gray-900 dark:text-slate-100 flex items-center gap-2">
                <Settings className="h-5 w-5" /> Quick settings
              </h2>
              <button className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 flex items-center gap-1 hover:text-indigo-700 dark:text-indigo-300 transition-colors">
                View all settings <ArrowRight className="h-3 w-3" />
              </button>
            </div>
            
            <div className="flex flex-col gap-5">
              {[
                { name: "Email confirmation", desc: "Require users to confirm their email address.", icon: <Mail className="h-4 w-4 text-indigo-500" />, active: true },
                { name: "Password reset", desc: "Allow users to reset their password.", icon: <RefreshCw className="h-4 w-4 text-blue-500" />, active: true },
                { name: "User signup", desc: "Allow new users to sign up.", icon: <UserPlus className="h-4 w-4 text-sky-500" />, active: true },
                { name: "Enable MFA", desc: "Add an extra layer of security.", icon: <ShieldAlert className="h-4 w-4 text-gray-600 dark:text-slate-400" />, active: false },
              ].map((s, i) => (
                <div key={i} className="flex items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 shrink-0 bg-gray-50 dark:bg-[#151b2b] p-1.5 rounded-md border-[0.5px] border-black/5/50 dark:border-white/5">{s.icon}</div>
                    <div>
                      <p className="text-xs font-bold text-gray-900 dark:text-slate-100">{s.name}</p>
                      <p className="text-[10px] text-gray-500 dark:text-slate-400">{s.desc}</p>
                    </div>
                  </div>
                  <Toggle active={s.active} />
                </div>
              ))}
              
              <div className="flex items-center justify-between gap-4 pt-4 border-t-[0.5px] border-black/5/50 dark:border-white/5">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 shrink-0 bg-gray-50 dark:bg-[#151b2b] p-1.5 rounded-md border-[0.5px] border-black/5/50 dark:border-white/5">
                    <Clock className="h-4 w-4 text-gray-500 dark:text-slate-400" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-gray-900 dark:text-slate-100">Session duration</p>
                    <p className="text-[10px] text-gray-500 dark:text-slate-400">Set how long users stay signed in.</p>
                  </div>
                </div>
                <button className="flex items-center gap-2 text-xs font-semibold text-gray-700 dark:text-slate-300 bg-white dark:bg-[#0f1117] dark:border-white/5 border-[0.5px] border-black/5 dark:border-white/5 px-3 py-1.5 rounded-lg hover:bg-gray-50 dark:bg-[#151b2b] shadow-sm shrink-0">
                  7 days <ChevronDown className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
          
        </div>
      </div>
    </div>
  );
}
