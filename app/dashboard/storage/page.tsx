"use client";

import {
  Folder, UploadCloud, Code, Search, ChevronDown, LayoutGrid, List, FolderPlus,
  MoreVertical, FileText, Image as ImageIcon, Copy, Download, Link as LinkIcon, Trash2,
  TrendingUp, HardDrive, FileBadge, ArrowRight, ChevronLeft, ChevronRight, Check, Plus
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

// ─── File & Folder Cards ──────────────────────────────────────────────────────
function FolderCard({ name, files }: { name: string; files: string }) {
  return (
    <div className="bg-white dark:bg-[#0f1117] border-[0.5px] border-black/5 dark:border-white/5 rounded-xl p-4 shadow-none hover:shadow-none hover:border-indigo-100 dark:border-indigo-500/20 transition-all group cursor-pointer flex flex-col h-[140px]">
      <div className="flex items-start justify-between mb-auto">
        <div className="w-12 h-10 bg-indigo-50 dark:bg-indigo-500/10 rounded-xl flex items-center justify-center">
          <Folder className="h-6 w-6 text-indigo-500" fill="currentColor" strokeWidth={1} />
        </div>
        <button className="text-gray-400 dark:text-slate-500 hover:text-gray-700 dark:text-slate-300 p-1 rounded-md opacity-0 group-hover:opacity-100 transition-opacity">
          <MoreVertical className="h-4 w-4" />
        </button>
      </div>
      <div>
        <h4 className="font-semibold text-gray-900 dark:text-slate-100 text-sm truncate">{name}</h4>
        <p className="text-[11px] text-gray-500 dark:text-slate-400 mt-0.5">{files} files</p>
      </div>
    </div>
  );
}

function FileCard({ name, size, date, type = "image", color = "bg-gray-100 dark:bg-[#1e293b]" }: { name: string; size: string; date: string; type?: "image" | "pdf" | "doc" | "svg"; color?: string }) {
  return (
    <div className="bg-white dark:bg-[#0f1117] border-[0.5px] border-black/5 dark:border-white/5 rounded-xl p-2 shadow-none hover:shadow-none hover:border-indigo-100 dark:border-indigo-500/20 transition-all group cursor-pointer flex flex-col h-[180px]">
      <div className={`relative w-full h-28 ${color} rounded-xl mb-2 flex items-center justify-center overflow-hidden`}>
        {type === "image" && <ImageIcon className="h-8 w-8 text-white/50" />}
        {type === "pdf" && <div className="bg-red-500 text-white font-bold text-xs px-2 py-1.5 rounded-lg shadow-sm">PDF</div>}
        {type === "doc" && <div className="bg-blue-600 text-white font-bold text-xs px-2 py-1.5 rounded-lg shadow-sm">DOCX</div>}
        {type === "svg" && <div className="w-8 h-8 bg-indigo-600 rounded-lg rotate-45 flex items-center justify-center shadow-sm"><div className="w-4 h-4 bg-white dark:bg-[#0f1117] dark:border-white/5/20 rounded-sm -rotate-45" /></div>}
        
        <button className="absolute top-2 right-2 text-white bg-black/20 hover:bg-black/40 backdrop-blur-sm p-1 rounded-md opacity-0 group-hover:opacity-100 transition-opacity">
          <MoreVertical className="h-4 w-4" />
        </button>
      </div>
      <div className="px-2 pb-1">
        <h4 className="font-semibold text-gray-900 dark:text-slate-100 text-xs truncate mb-0.5">{name}</h4>
        <div className="flex items-center gap-1.5 text-[10px] text-gray-500 dark:text-slate-400">
          <span>{size}</span>
          <span className="w-1 h-1 bg-gray-300 rounded-full" />
          <span>{date}</span>
        </div>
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

// ─── Main Page ───────────────────────────────────────────────────────────────
export default function StoragePage() {
  return (
    <div className="max-w-[1400px] mx-auto pb-10">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-8">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-indigo-50 dark:bg-indigo-500/10 flex items-center justify-center shrink-0 border-[0.5px] border-indigo-200 dark:border-indigo-500/30">
            <Folder className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
          </div>
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-gray-900 dark:text-slate-100 leading-tight mb-1">Storage</h1>
            <p className="text-sm text-gray-500 dark:text-slate-400">Store and manage files for your application. Use these files in your app with secure URLs.</p>
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button className="flex items-center gap-2 text-sm text-indigo-600 dark:text-indigo-400 bg-white dark:bg-[#0f1117] dark:border-white/5 border-[0.5px] border-indigo-200 dark:border-indigo-500/30 px-4 py-2.5 rounded-xl hover:bg-indigo-50 dark:bg-indigo-500/10 transition-colors font-medium shadow-sm">
            <Code className="h-4 w-4" /> Connect via SDK
          </button>
          <button className="flex items-center gap-2 text-sm text-white bg-indigo-600 px-4 py-2.5 rounded-xl hover:bg-indigo-700 transition-colors font-medium shadow-sm">
            <UploadCloud className="h-4 w-4" /> Upload file
          </button>
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 mb-8">
        <StatCard
          icon={<Folder className="h-5 w-5 text-indigo-500" />}
          iconBg="bg-indigo-50 dark:bg-indigo-500/10"
          label="Total Files"
          value="1,248"
          change="24%"
          sub="+238 from last month"
        />
        <StatCard
          icon={<HardDrive className="h-5 w-5 text-blue-500" />}
          iconBg="bg-blue-50"
          label="Total Storage Used"
          value="2.4 GB"
          change="12%"
          sub="+250 MB from last month"
        />
        <StatCard
          icon={<ImageIcon className="h-5 w-5 text-amber-500" />}
          iconBg="bg-amber-50"
          label="Images"
          value="842 files"
          change="18%"
          sub="+128 from last month"
        />
        <StatCard
          icon={<FileText className="h-5 w-5 text-emerald-500" />}
          iconBg="bg-emerald-50"
          label="Documents"
          value="326 files"
          change="6%"
          sub="+18 from last month"
        />
      </div>

      {/* Main Grid Layout */}
      <div className="flex flex-col xl:flex-row gap-6">
        
        {/* Left Column (File Browser) */}
        <div className="flex-1 flex flex-col min-w-0 bg-white dark:bg-[#0f1117] rounded-xl border-[0.5px] border-black/5 dark:border-white/5 shadow-none overflow-hidden p-1">
          
          {/* Controls Bar */}
          <div className="p-4 flex flex-col md:flex-row gap-4 justify-between border-b-[0.5px] border-black/5/50 dark:border-white/5">
            <div className="relative w-full md:max-w-[280px]">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 dark:text-slate-500 pointer-events-none" />
              <input
                type="text"
                placeholder="Search files and folders..."
                className="w-full pl-10 pr-4 h-9 text-xs bg-white dark:bg-[#0f1117] dark:border-white/5 border-[0.5px] border-black/5 dark:border-white/5 rounded-lg text-gray-700 dark:text-slate-300 placeholder-gray-400 focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100/50 transition-all shadow-sm"
              />
            </div>
            
            <div className="flex items-center gap-2 overflow-x-auto hide-scrollbar">
              <button className="flex items-center gap-2 text-xs font-medium text-gray-600 dark:text-slate-400 bg-white dark:bg-[#0f1117] dark:border-white/5 border-[0.5px] border-black/5 dark:border-white/5 h-9 px-3 rounded-lg hover:bg-gray-50 dark:bg-[#151b2b] shadow-sm whitespace-nowrap">
                All types <ChevronDown className="h-3 w-3" />
              </button>
              <button className="flex items-center gap-2 text-xs font-medium text-gray-600 dark:text-slate-400 bg-white dark:bg-[#0f1117] dark:border-white/5 border-[0.5px] border-black/5 dark:border-white/5 h-9 px-3 rounded-lg hover:bg-gray-50 dark:bg-[#151b2b] shadow-sm whitespace-nowrap">
                Last modified <ChevronDown className="h-3 w-3" />
              </button>
              
              <div className="flex items-center bg-gray-100 dark:bg-[#1e293b] rounded-lg p-0.5 mx-1">
                <button className="p-1.5 bg-white dark:bg-[#0f1117] dark:border-white/5 text-indigo-600 dark:text-indigo-400 rounded-md shadow-sm">
                  <LayoutGrid className="h-4 w-4" />
                </button>
                <button className="p-1.5 text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:text-slate-300 rounded-md">
                  <List className="h-4 w-4" />
                </button>
              </div>
              
              <button className="flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 bg-white dark:bg-[#0f1117] dark:border-white/5 border-[0.5px] border-indigo-200 dark:border-indigo-500/30 h-9 px-3 rounded-lg hover:bg-indigo-50 dark:bg-indigo-500/10 shadow-sm whitespace-nowrap shrink-0">
                <FolderPlus className="h-3.5 w-3.5" /> New folder
              </button>
            </div>
          </div>

          <div className="p-5 flex-1">
            <h3 className="text-lg font-bold text-gray-900 dark:text-slate-100 mb-4">/</h3>
            
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              <FolderCard name="products" files="342" />
              <FolderCard name="avatars" files="128" />
              <FolderCard name="banners" files="24" />
              <FolderCard name="documents" files="86" />
              <FolderCard name="temp" files="12" />
              
              <button className="flex flex-col items-center justify-center bg-transparent border-2 border-dashed border-indigo-200 dark:border-indigo-500/30 rounded-2xl p-4 h-[140px] text-center hover:bg-indigo-50 dark:bg-indigo-500/10/50 hover:border-indigo-300 transition-colors group">
                <div className="w-10 h-10 bg-indigo-600 text-white rounded-xl flex items-center justify-center mb-2 shadow-sm group-hover:scale-105 transition-transform">
                  <Plus className="h-5 w-5" />
                </div>
                <span className="font-semibold text-indigo-600 dark:text-indigo-400 text-xs">Upload file</span>
              </button>

              <FileCard name="headphones.png" size="2.3 MB" date="Oct 8, 2024" color="bg-zinc-800" />
              <FileCard name="watch.jpg" size="1.8 MB" date="Oct 7, 2024" color="bg-amber-100/50" />
              <FileCard name="laptop.jpg" size="3.2 MB" date="Oct 6, 2024" color="bg-blue-100/50" />
              <FileCard name="shoes.png" size="1.1 MB" date="Oct 5, 2024" color="bg-gray-100 dark:bg-[#1e293b]" />
              <FileCard name="phone.jpg" size="2.7 MB" date="Oct 5, 2024" color="bg-purple-900/10" />
              
              <FileCard name="banner-1.jpg" size="4.1 MB" date="Oct 4, 2024" color="bg-gray-900" />
              <FileCard name="banner-2.jpg" size="3.8 MB" date="Oct 4, 2024" color="bg-rose-100" />
              
              <FileCard name="manual.pdf" size="1.2 MB" date="Oct 3, 2024" type="pdf" color="bg-red-50/50 border-[0.5px] border-red-100" />
              <FileCard name="invoice-template.docx" size="320 KB" date="Oct 2, 2024" type="doc" color="bg-blue-50/50 border-[0.5px] border-blue-100" />
              <FileCard name="logo.svg" size="48 KB" date="Oct 1, 2024" type="svg" color="bg-indigo-50 dark:bg-indigo-500/10/50 border-[0.5px] border-indigo-100 dark:border-indigo-500/20" />
            </div>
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
              <button className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-gray-100 dark:bg-[#1e293b] text-gray-600 dark:text-slate-400 text-sm font-medium">25</button>
              <button className="w-8 h-8 flex items-center justify-center rounded-lg border-[0.5px] border-black/5 dark:border-white/5 text-gray-600 dark:text-slate-400 hover:bg-gray-50 dark:bg-[#151b2b] bg-white dark:bg-[#0f1117] dark:border-white/5"><ChevronRight className="h-4 w-4" /></button>
            </div>
            <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-slate-400">
              Items per page
              <button className="flex items-center gap-2 bg-white dark:bg-[#0f1117] dark:border-white/5 border-[0.5px] border-black/5 dark:border-white/5 px-2 py-1 rounded-md hover:bg-gray-50 dark:bg-[#151b2b]">
                12 <ChevronDown className="h-3 w-3" />
              </button>
            </div>
          </div>
        </div>

        {/* Right Column (Usage & Details) */}
        <div className="w-full xl:w-80 flex flex-col gap-6 shrink-0">
          
          {/* Storage usage */}
          <div className="bg-white dark:bg-[#0f1117] rounded-xl border-[0.5px] border-black/5 dark:border-white/5 shadow-none p-4">
            <h3 className="font-bold text-gray-900 dark:text-slate-100 mb-6">Storage usage</h3>
            
            <div className="flex items-center justify-between mb-6">
              {/* Donut Chart */}
              <div className="relative w-28 h-28 shrink-0">
                <svg viewBox="0 0 36 36" className="w-full h-full transform -rotate-90">
                  {/* Background track */}
                  <path d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="#f3f4f6" strokeWidth="4" />
                  
                  {/* Images (Blue) */}
                  <path d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="#3b82f6" strokeWidth="4" strokeDasharray="30, 100" />
                  
                  {/* Documents (Purple) */}
                  <path d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="#8b5cf6" strokeWidth="4" strokeDasharray="10, 100" strokeDashoffset="-30" />
                  
                  {/* Videos (Emerald) */}
                  <path d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="#10b981" strokeWidth="4" strokeDasharray="4, 100" strokeDashoffset="-40" />
                  
                  {/* Other (Gray) */}
                  <path d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="#9ca3af" strokeWidth="4" strokeDasharray="3, 100" strokeDashoffset="-44" />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-[15px] font-bold text-gray-900 dark:text-slate-100 leading-none mb-0.5">2.4 GB</span>
                  <span className="text-[9px] text-gray-400 dark:text-slate-500">of 50 GB</span>
                </div>
              </div>
              
              {/* Legend */}
              <div className="flex flex-col gap-2.5 flex-1 pl-4">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="flex items-center gap-1.5 font-medium text-gray-700 dark:text-slate-300"><div className="w-2 h-2 rounded-full bg-blue-500"/> Images</span>
                  <span className="font-bold text-gray-900 dark:text-slate-100">1.6 GB</span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="flex items-center gap-1.5 font-medium text-gray-700 dark:text-slate-300"><div className="w-2 h-2 rounded-full bg-purple-500"/> Documents</span>
                  <span className="font-bold text-gray-900 dark:text-slate-100">512 MB</span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="flex items-center gap-1.5 font-medium text-gray-700 dark:text-slate-300"><div className="w-2 h-2 rounded-full bg-emerald-500"/> Videos</span>
                  <span className="font-bold text-gray-900 dark:text-slate-100">180 MB</span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="flex items-center gap-1.5 font-medium text-gray-700 dark:text-slate-300"><div className="w-2 h-2 rounded-full bg-gray-400"/> Other</span>
                  <span className="font-bold text-gray-900 dark:text-slate-100">120 MB</span>
                </div>
              </div>
            </div>

            <button className="w-full flex items-center justify-center gap-2 bg-indigo-600 text-white text-sm font-semibold py-2.5 rounded-xl hover:bg-indigo-700 transition-colors shadow-sm">
              <ArrowRight className="h-4 w-4 -rotate-90" /> Upgrade storage
            </button>
          </div>

          {/* File details */}
          <div className="bg-white dark:bg-[#0f1117] rounded-xl border-[0.5px] border-black/5 dark:border-white/5 shadow-none p-4 flex flex-col min-h-[460px]">
            <h3 className="font-bold text-gray-900 dark:text-slate-100 mb-4">File details</h3>
            
            <div className="flex items-center gap-3 mb-6">
              <div className="w-14 h-14 bg-zinc-800 rounded-xl flex items-center justify-center text-white/50 shrink-0">
                <ImageIcon className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-gray-900 dark:text-slate-100 truncate">headphones.png</p>
                <p className="text-[11px] text-gray-500 dark:text-slate-400 mt-0.5">2.3 MB • Oct 8, 2024, 10:24 AM</p>
              </div>
            </div>

            <div className="flex flex-col gap-4 mb-6">
              <div>
                <label className="text-[11px] font-bold text-gray-700 dark:text-slate-300 mb-1.5 block">File URL</label>
                <div className="flex items-center gap-2">
                  <div className="flex-1 px-3 py-2 bg-gray-50 dark:bg-[#151b2b] border-[0.5px] border-black/5 dark:border-white/5 rounded-lg text-[11px] text-gray-600 dark:text-slate-400 font-mono truncate">
                    https://storage.mybaas.com/prod...
                  </div>
                  <button className="w-8 h-8 flex items-center justify-center border-[0.5px] border-black/5 dark:border-white/5 rounded-lg hover:bg-gray-50 dark:bg-[#151b2b] text-gray-500 dark:text-slate-400 shrink-0 bg-white dark:bg-[#0f1117] dark:border-white/5">
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              
              <div>
                <label className="text-[11px] font-bold text-gray-700 dark:text-slate-300 mb-1.5 block">Path</label>
                <div className="flex items-center gap-2">
                  <div className="flex-1 px-3 py-2 bg-gray-50 dark:bg-[#151b2b] border-[0.5px] border-black/5 dark:border-white/5 rounded-lg text-[11px] text-gray-600 dark:text-slate-400 font-mono truncate">
                    /products/headphones.png
                  </div>
                  <button className="w-8 h-8 flex items-center justify-center border-[0.5px] border-black/5 dark:border-white/5 rounded-lg hover:bg-gray-50 dark:bg-[#151b2b] text-gray-500 dark:text-slate-400 shrink-0 bg-white dark:bg-[#0f1117] dark:border-white/5">
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2.5 mb-6">
              <div className="flex justify-between text-[11px]">
                <span className="font-bold text-gray-900 dark:text-slate-100">File type</span>
                <span className="text-gray-500 dark:text-slate-400">image/png</span>
              </div>
              <div className="flex justify-between text-[11px]">
                <span className="font-bold text-gray-900 dark:text-slate-100">Size</span>
                <span className="text-gray-500 dark:text-slate-400">2.3 MB</span>
              </div>
              <div className="flex justify-between text-[11px]">
                <span className="font-bold text-gray-900 dark:text-slate-100">Uploaded by</span>
                <span className="text-indigo-600 dark:text-indigo-400">roland.koranteng@gmail.com</span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-4 border-t-[0.5px] border-black/5/50 dark:border-white/5 mb-auto">
              <div>
                <p className="text-[11px] font-bold text-gray-900 dark:text-slate-100 mb-0.5">Public URL</p>
                <p className="text-[9px] text-gray-500 dark:text-slate-400">Anyone with the link can view this file.</p>
              </div>
              <Toggle active={true} />
            </div>

            <div className="grid grid-cols-3 gap-2 mt-6">
              <button className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-gray-700 dark:text-slate-300 bg-white dark:bg-[#0f1117] dark:border-white/5 border-[0.5px] border-black/5 dark:border-white/5 py-2 rounded-lg hover:bg-gray-50 dark:bg-[#151b2b] shadow-sm">
                <Download className="h-3.5 w-3.5" /> Download
              </button>
              <button className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-gray-700 dark:text-slate-300 bg-white dark:bg-[#0f1117] dark:border-white/5 border-[0.5px] border-black/5 dark:border-white/5 py-2 rounded-lg hover:bg-gray-50 dark:bg-[#151b2b] shadow-sm">
                <LinkIcon className="h-3.5 w-3.5" /> Copy URL
              </button>
              <button className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-red-600 bg-white dark:bg-[#0f1117] dark:border-white/5 border-[0.5px] border-red-200 py-2 rounded-lg hover:bg-red-50 shadow-sm">
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </button>
            </div>
          </div>
          
        </div>
      </div>
    </div>
  );
}
