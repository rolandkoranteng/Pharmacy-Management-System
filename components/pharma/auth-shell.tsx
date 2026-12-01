"use client";

import React from "react";
import { PharmaCareLogo } from "@/components/pharma/pharmacare-logo";

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div
      className="min-h-screen flex items-center justify-center font-sans relative overflow-hidden bg-[#f8f9ff] dark:bg-[#0b1120]"
    >
      {/* Subtle lavender blob top-right */}
      <div
        className="absolute pointer-events-none"
        style={{
          top: -80,
          right: -80,
          width: 360,
          height: 360,
          borderRadius: "50%",
          background: "radial-gradient(circle, rgba(196,198,255,0.50) 0%, transparent 70%)",
          filter: "blur(30px)",
        }}
      />
      {/* Soft blob bottom-left */}
      <div
        className="absolute pointer-events-none"
        style={{
          bottom: -70,
          left: -70,
          width: 280,
          height: 280,
          borderRadius: "50%",
          background: "radial-gradient(circle, rgba(216,180,254,0.22) 0%, transparent 70%)",
          filter: "blur(30px)",
        }}
      />

      {/* Card */}
      <div
        className="relative z-10 w-full max-w-[820px] mx-4 my-6 flex bg-white dark:bg-[#0f1117] rounded-2xl overflow-hidden border-[0.5px] border-black/5 dark:border-white/5"
        style={{
          boxShadow: "0 6px 32px rgba(99,102,241,0.08), 0 1px 8px rgba(0,0,0,0.04)",
        }}
      >
        <div
          className="hidden md:block w-[42%] shrink-0 bg-cover bg-center relative"
          aria-hidden="true"
          style={{ backgroundImage: "url('/login-illustration.png')" }}
        >
          <div className="absolute inset-0 bg-gradient-to-t from-indigo-950/80 via-indigo-900/30 to-transparent flex flex-col justify-end p-6 text-white">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-indigo-200 mb-1.5">
              Single-Branch Suite
            </span>
            <p className="text-sm font-semibold leading-snug">
              Fast counter POS, batch expiry tracking, and clear financial control.
            </p>
          </div>
        </div>

        <div className="flex-1 min-w-0 p-6 sm:p-8">
          <div className="flex flex-col items-center mb-6">
            <div className="mb-3">
              <PharmaCareLogo size="md" />
            </div>
            <h1 className="font-extrabold text-xl text-gray-900 dark:text-slate-100 text-center tracking-tight mb-1.5">
              {title}
            </h1>
            <p className="text-[13.5px] text-indigo-600 dark:text-indigo-400 font-medium text-center">
              {subtitle}
            </p>
          </div>

          {children}

          {footer && <div className="mt-5 text-center text-[13px] text-gray-500 dark:text-slate-400">{footer}</div>}
        </div>
      </div>
    </div>
  );
}
