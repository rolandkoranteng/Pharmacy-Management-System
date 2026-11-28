"use client";

import { useState } from "react";
import {
  Database, Plus, Search, Filter, ArrowUpDown, Columns,
  MoreHorizontal, ChevronLeft, ChevronRight, Key, Clock,
  Type, Hash, Calendar, Table as TableIcon, LayoutList
} from "lucide-react";

export default function DatabasePage() {
  const [activeTab, setActiveTab] = useState("Tables");

  const tables = [
    { name: "products", count: 124, active: true },
    { name: "orders", count: 542 },
    { name: "users", count: 892 },
    { name: "categories", count: 18 },
    { name: "order_items", count: 1420 },
    { name: "reviews", count: 326 },
    { name: "addresses", count: 892 },
    { name: "payments", count: 542 },
    { name: "inventory", count: 124 },
    { name: "coupons", count: 36 },
    { name: "wishlists", count: 218 },
    { name: "notifications", count: 412 },
  ];

  const productsData = [
    { id: "4a2f...9c1d", name: "Wireless Headphones", img: "🎧", price: "450.00", cat: "Electronics", stock: 25, date: "Oct 8, 2024" },
    { id: "7b3e...c2a1", name: "Smart Watch", img: "⌚", price: "320.00", cat: "Electronics", stock: 18, date: "Oct 7, 2024" },
    { id: "9d1c...f8e2", name: "Laptop Stand", img: "💻", price: "120.00", cat: "Accessories", stock: 50, date: "Oct 6, 2024" },
    { id: "2f9a...7b3c", name: "Mechanical Keyboard", img: "⌨️", price: "280.00", cat: "Accessories", stock: 32, date: "Oct 5, 2024" },
    { id: "8c2d...1e9f", name: "Wireless Mouse", img: "🖱️", price: "90.00", cat: "Accessories", stock: 45, date: "Oct 4, 2024" },
    { id: "6e4b...3d7a", name: "Monitor 27\"", img: "🖥️", price: "680.00", cat: "Electronics", stock: 12, date: "Oct 3, 2024" },
    { id: "1a7f...5c8e", name: "USB-C Charger", img: "🔌", price: "65.00", cat: "Accessories", stock: 60, date: "Oct 2, 2024" },
    { id: "5d6e...2b1f", name: "Phone Case", img: "📱", price: "35.00", cat: "Accessories", stock: 120, date: "Oct 1, 2024" },
  ];

  return (
    <div className="max-w-[1400px] mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-6">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-indigo-50 dark:bg-indigo-500/10 flex items-center justify-center shrink-0 border-[0.5px] border-indigo-200 dark:border-indigo-500/30">
            <Database className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-slate-100 leading-tight mb-1">Database</h1>
            <p className="text-sm text-gray-500 dark:text-slate-400">Manage your database tables, view and edit data, and run queries.</p>
          </div>
        </div>
        <button className="flex items-center gap-2 text-sm text-white bg-indigo-600 px-4 py-2 rounded-xl hover:bg-indigo-700 transition-colors font-medium shadow-sm shrink-0">
          <Plus className="h-4 w-4" /> Create table
        </button>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-6 border-b-[0.5px] border-black/5 dark:border-white/5 mb-6 overflow-x-auto hide-scrollbar">
        {["Tables", "Query Editor", "Schema", "Indexes", "SQL Logs", "Backups"].map((tab) => (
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

      {/* Main Content Area */}
      <div className="flex flex-col lg:flex-row gap-6 mb-6">
        
        {/* Left Sidebar - Tables List */}
        <div className="w-full lg:w-64 shrink-0 flex flex-col gap-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 dark:text-slate-500" />
            <input
              type="text"
              placeholder="Search tables..."
              className="w-full pl-9 pr-4 h-10 text-sm bg-white dark:bg-[#0f1117] dark:border-white/5 border-[0.5px] border-black/5 dark:border-white/5 rounded-xl focus:outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100/50 transition-all shadow-sm"
            />
          </div>
          
          <div className="bg-white dark:bg-[#0f1117] rounded-xl border-[0.5px] border-black/5 dark:border-white/5 p-2 shadow-none flex flex-col max-h-[600px] overflow-y-auto">
            {tables.map((table) => (
              <button
                key={table.name}
                className={`flex items-center justify-between px-3 py-2.5 rounded-lg text-sm transition-colors ${
                  table.active ? "bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 font-semibold" : "text-gray-600 dark:text-slate-400 hover:bg-gray-50 dark:bg-[#151b2b] hover:text-gray-900 dark:text-slate-100 font-medium"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <LayoutList className={`h-4 w-4 ${table.active ? "text-indigo-500" : "text-gray-400 dark:text-slate-500"}`} />
                  {table.name}
                </div>
                <span className={`text-[11px] ${table.active ? "text-indigo-500" : "text-gray-400 dark:text-slate-500"}`}>
                  {table.count}
                </span>
              </button>
            ))}
            <div className="mt-2 pt-2 border-t-[0.5px] border-black/5/50 dark:border-white/5 px-1">
              <button className="w-full flex items-center justify-center gap-2 text-indigo-600 dark:text-indigo-400 text-sm font-medium py-2 rounded-lg hover:bg-indigo-50 dark:bg-indigo-500/10 transition-colors">
                <Plus className="h-4 w-4" /> Create new table
              </button>
            </div>
          </div>
        </div>

        {/* Right Area - Data Grid */}
        <div className="flex-1 bg-white dark:bg-[#0f1117] rounded-xl border-[0.5px] border-black/5 dark:border-white/5 shadow-none flex flex-col min-w-0 overflow-hidden">
          
          {/* Grid Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 border-b-[0.5px] border-black/5/50 dark:border-white/5">
            <div>
              <h2 className="text-lg font-bold text-gray-900 dark:text-slate-100 flex items-center gap-2">
                products
              </h2>
              <p className="text-[11.5px] text-gray-500 dark:text-slate-400 mt-1">124 records • 6 columns • Updated 2 minutes ago</p>
            </div>
            
            <div className="flex items-center gap-2 overflow-x-auto hide-scrollbar">
              <button className="flex items-center gap-2 text-xs font-medium text-gray-600 dark:text-slate-400 bg-white dark:bg-[#0f1117] dark:border-white/5 border-[0.5px] border-black/5 dark:border-white/5 px-3 py-1.5 rounded-lg hover:bg-gray-50 dark:bg-[#151b2b] shadow-sm whitespace-nowrap">
                <Filter className="h-3.5 w-3.5" /> Filter
              </button>
              <button className="flex items-center gap-2 text-xs font-medium text-gray-600 dark:text-slate-400 bg-white dark:bg-[#0f1117] dark:border-white/5 border-[0.5px] border-black/5 dark:border-white/5 px-3 py-1.5 rounded-lg hover:bg-gray-50 dark:bg-[#151b2b] shadow-sm whitespace-nowrap">
                <ArrowUpDown className="h-3.5 w-3.5" /> Sort
              </button>
              <button className="flex items-center gap-2 text-xs font-medium text-gray-600 dark:text-slate-400 bg-white dark:bg-[#0f1117] dark:border-white/5 border-[0.5px] border-black/5 dark:border-white/5 px-3 py-1.5 rounded-lg hover:bg-gray-50 dark:bg-[#151b2b] shadow-sm whitespace-nowrap">
                <Columns className="h-3.5 w-3.5" /> Columns
              </button>
              <div className="w-px h-5 bg-gray-200 mx-1 hidden sm:block" />
              <button className="flex items-center gap-1.5 text-xs font-medium text-white bg-indigo-600 px-3 py-1.5 rounded-lg hover:bg-indigo-700 shadow-sm whitespace-nowrap">
                <Plus className="h-3.5 w-3.5" /> Add record
              </button>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse min-w-[800px]">
              <thead>
                <tr className="border-b-[0.5px] border-black/5/50 dark:border-white/5 bg-gray-50/50 dark:bg-[#0b1120]">
                  <th className="p-3 pl-5 w-10"><input type="checkbox" className="rounded text-indigo-600 dark:text-indigo-400 border-gray-300 focus:ring-indigo-500" /></th>
                  <th className="p-3 text-xs font-medium text-gray-500 dark:text-slate-400">
                    <div className="flex flex-col gap-0.5">
                      <span className="font-bold text-gray-900 dark:text-slate-100">id</span>
                      <span className="text-[10px] text-gray-400 dark:text-slate-500">uuid</span>
                    </div>
                  </th>
                  <th className="p-3 text-xs font-medium text-gray-500 dark:text-slate-400">
                    <div className="flex flex-col gap-0.5">
                      <span className="font-bold text-gray-900 dark:text-slate-100">name</span>
                      <span className="text-[10px] text-gray-400 dark:text-slate-500">text</span>
                    </div>
                  </th>
                  <th className="p-3 text-xs font-medium text-gray-500 dark:text-slate-400">
                    <div className="flex flex-col gap-0.5">
                      <span className="font-bold text-gray-900 dark:text-slate-100">price</span>
                      <span className="text-[10px] text-gray-400 dark:text-slate-500">numeric</span>
                    </div>
                  </th>
                  <th className="p-3 text-xs font-medium text-gray-500 dark:text-slate-400">
                    <div className="flex flex-col gap-0.5">
                      <span className="font-bold text-gray-900 dark:text-slate-100">category_id</span>
                      <span className="text-[10px] text-gray-400 dark:text-slate-500">uuid</span>
                    </div>
                  </th>
                  <th className="p-3 text-xs font-medium text-gray-500 dark:text-slate-400">
                    <div className="flex flex-col gap-0.5">
                      <span className="font-bold text-gray-900 dark:text-slate-100">stock</span>
                      <span className="text-[10px] text-gray-400 dark:text-slate-500">integer</span>
                    </div>
                  </th>
                  <th className="p-3 text-xs font-medium text-gray-500 dark:text-slate-400">
                    <div className="flex flex-col gap-0.5">
                      <span className="font-bold text-gray-900 dark:text-slate-100">created_at</span>
                      <span className="text-[10px] text-gray-400 dark:text-slate-500">timestamp</span>
                    </div>
                  </th>
                  <th className="p-3 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 text-sm">
                {productsData.map((row, i) => (
                  <tr key={i} className="hover:bg-gray-50 dark:hover:bg-slate-800/50/80 dark:bg-[#151b2b]/80 transition-colors group">
                    <td className="p-3 pl-5"><input type="checkbox" className="rounded text-indigo-600 dark:text-indigo-400 border-gray-300 focus:ring-indigo-500" /></td>
                    <td className="p-3 font-mono text-xs text-gray-500 dark:text-slate-400">{row.id}</td>
                    <td className="p-3">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-gray-100 dark:bg-[#1e293b] flex items-center justify-center text-lg">{row.img}</div>
                        <span className="font-medium text-gray-800 dark:text-slate-200">{row.name}</span>
                      </div>
                    </td>
                    <td className="p-3 text-gray-600 dark:text-slate-400">{row.price}</td>
                    <td className="p-3">
                      <span className={`px-2 py-1 rounded-md text-[11px] font-semibold ${
                        row.cat === "Electronics" ? "bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400" : "bg-emerald-50 text-emerald-600"
                      }`}>
                        {row.cat}
                      </span>
                    </td>
                    <td className="p-3 text-gray-600 dark:text-slate-400">{row.stock}</td>
                    <td className="p-3 text-gray-500 dark:text-slate-400 text-xs">{row.date}</td>
                    <td className="p-3 text-right pr-5">
                      <button className="text-gray-400 dark:text-slate-500 hover:text-gray-600 dark:text-slate-400 p-1 rounded hover:bg-gray-100 dark:bg-[#1e293b] opacity-0 group-hover:opacity-100 transition-all">
                        <MoreHorizontal className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-end gap-4 p-4 border-t-[0.5px] border-black/5/50 dark:border-white/5 bg-gray-50/30 dark:bg-[#151b2b]/30">
            <div className="flex items-center gap-1">
              <button className="w-8 h-8 flex items-center justify-center rounded-lg border-[0.5px] border-black/5 dark:border-white/5 text-gray-400 dark:text-slate-500 hover:bg-gray-50 dark:bg-[#151b2b] bg-white dark:bg-[#0f1117] dark:border-white/5" disabled>
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button className="w-8 h-8 flex items-center justify-center rounded-lg border-[0.5px] border-indigo-200 dark:border-indigo-500/30 bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-medium text-sm">1</button>
              <button className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-gray-100 dark:bg-[#1e293b] text-gray-600 dark:text-slate-400 text-sm font-medium">2</button>
              <button className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-gray-100 dark:bg-[#1e293b] text-gray-600 dark:text-slate-400 text-sm font-medium">3</button>
              <span className="text-gray-400 dark:text-slate-500 mx-1">...</span>
              <button className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-gray-100 dark:bg-[#1e293b] text-gray-600 dark:text-slate-400 text-sm font-medium">16</button>
              <button className="w-8 h-8 flex items-center justify-center rounded-lg border-[0.5px] border-black/5 dark:border-white/5 text-gray-600 dark:text-slate-400 hover:bg-gray-50 dark:bg-[#151b2b] bg-white dark:bg-[#0f1117] dark:border-white/5">
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Information Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Table Structure */}
        <div className="bg-white dark:bg-[#0f1117] rounded-xl border-[0.5px] border-black/5 dark:border-white/5 shadow-none p-4">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-gray-900 dark:text-slate-100">Table structure</h3>
              <p className="text-xs text-gray-500 dark:text-slate-400">6 columns</p>
            </div>
            <button className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 border-[0.5px] border-indigo-100 dark:border-indigo-500/20 bg-indigo-50 dark:bg-indigo-500/10 px-3 py-1.5 rounded-lg hover:bg-indigo-100 transition-colors">
              Edit schema
            </button>
          </div>
          <div className="flex flex-col text-sm">
            {[
              { icon: <Key className="h-3.5 w-3.5 text-amber-500" />, name: "id", type: "uuid", extra: "Primary key" },
              { icon: <Type className="h-3.5 w-3.5 text-gray-400 dark:text-slate-500" />, name: "name", type: "text" },
              { icon: <Hash className="h-3.5 w-3.5 text-gray-400 dark:text-slate-500" />, name: "price", type: "numeric" },
              { icon: <TableIcon className="h-3.5 w-3.5 text-gray-400 dark:text-slate-500" />, name: "category_id", type: "uuid" },
              { icon: <Hash className="h-3.5 w-3.5 text-gray-400 dark:text-slate-500" />, name: "stock", type: "integer" },
              { icon: <Calendar className="h-3.5 w-3.5 text-gray-400 dark:text-slate-500" />, name: "created_at", type: "timestamp" },
            ].map((col, i) => (
              <div key={i} className="flex items-center py-2.5 border-b-[0.5px] border-black/5 dark:border-white/5 last:border-0">
                <div className="w-6 flex shrink-0">{col.icon}</div>
                <div className="w-32 font-medium text-gray-800 dark:text-slate-200">{col.name}</div>
                <div className="flex-1 text-gray-500 dark:text-slate-400 text-xs">{col.type}</div>
                {col.extra && <div className="text-[11px] text-gray-400 dark:text-slate-500 font-medium">{col.extra}</div>}
              </div>
            ))}
          </div>
        </div>

        {/* Indexes */}
        <div className="bg-white dark:bg-[#0f1117] rounded-xl border-[0.5px] border-black/5 dark:border-white/5 shadow-none p-4">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-gray-900 dark:text-slate-100">Indexes</h3>
              <p className="text-xs text-gray-500 dark:text-slate-400">2 indexes</p>
            </div>
            <button className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 border-[0.5px] border-indigo-100 dark:border-indigo-500/20 bg-indigo-50 dark:bg-indigo-500/10 px-3 py-1.5 rounded-lg flex items-center gap-1 hover:bg-indigo-100 transition-colors">
              <Plus className="h-3 w-3" /> Add index
            </button>
          </div>
          <div className="flex flex-col gap-3">
            <div className="border-[0.5px] border-black/5/50 dark:border-white/5 rounded-xl p-3 flex items-start gap-3">
              <Key className="h-4 w-4 text-gray-400 dark:text-slate-500 mt-0.5" />
              <div className="flex-1">
                <div className="flex items-center justify-between mb-1">
                  <p className="font-semibold text-sm text-gray-800 dark:text-slate-200">products_pkey</p>
                  <span className="text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/10 px-2 py-0.5 rounded">Primary</span>
                </div>
                <p className="text-xs text-gray-500 dark:text-slate-400">PRIMARY KEY (id)</p>
              </div>
            </div>
            <div className="border-[0.5px] border-black/5/50 dark:border-white/5 rounded-xl p-3 flex items-start gap-3">
              <Key className="h-4 w-4 text-gray-400 dark:text-slate-500 mt-0.5" />
              <div className="flex-1">
                <div className="flex items-center justify-between mb-1">
                  <p className="font-semibold text-sm text-gray-800 dark:text-slate-200">idx_category_id</p>
                  <span className="text-[10px] font-medium text-gray-500 dark:text-slate-400 bg-gray-100 dark:bg-[#1e293b] px-2 py-0.5 rounded">Secondary</span>
                </div>
                <p className="text-xs text-gray-500 dark:text-slate-400">(category_id)</p>
              </div>
            </div>
          </div>
        </div>

        {/* Recent queries */}
        <div className="bg-white dark:bg-[#0f1117] rounded-xl border-[0.5px] border-black/5 dark:border-white/5 shadow-none p-4">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-gray-900 dark:text-slate-100">Recent queries</h3>
            <button className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:text-indigo-300">View all</button>
          </div>
          <div className="flex flex-col text-sm">
            {[
              { type: "SELECT", q: "* FROM products ...", time: "2s ago", color: "text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/10" },
              { type: "INSERT", q: "INTO orders ...", time: "5m ago", color: "text-emerald-600 bg-emerald-50" },
              { type: "UPDATE", q: "products SET stock = ...", time: "12m ago", color: "text-amber-600 bg-amber-50" },
              { type: "SELECT", q: "* FROM users ...", time: "23m ago", color: "text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/10" },
              { type: "DELETE", q: "FROM reviews WHERE ...", time: "1h ago", color: "text-red-600 bg-red-50" },
            ].map((q, i) => (
              <div key={i} className="flex items-center gap-3 py-3 border-b-[0.5px] border-black/5 dark:border-white/5 last:border-0">
                <span className={`text-[10px] font-bold px-2 py-1 rounded w-16 text-center shrink-0 ${q.color}`}>
                  {q.type}
                </span>
                <span className="font-mono text-xs text-gray-600 dark:text-slate-400 flex-1 truncate">{q.q}</span>
                <span className="text-[11px] text-gray-400 dark:text-slate-500 shrink-0">{q.time}</span>
              </div>
            ))}
          </div>
        </div>
        
      </div>
    </div>
  );
}
