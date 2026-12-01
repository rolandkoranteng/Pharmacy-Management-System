"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { User, KeyRound, ArrowRight, ArrowLeft } from "lucide-react";
import { AuthShell } from "@/components/pharma/auth-shell";
import { authClient } from "@/lib/auth-client";

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [recoveryKey, setRecoveryKey] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await authClient.requestPasswordReset({ username, recoveryKey });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      const params = new URLSearchParams({
        username: res.data.username,
        token: res.data.resetToken,
      });
      router.push(`/auth/reset-password?${params.toString()}`);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell
      title="Forgot Password"
      subtitle="Verify your username and offline recovery key to reset your password."
      footer={
        <Link href="/auth/login" className="inline-flex items-center gap-1.5 font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Sign In
        </Link>
      }
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
        {error && (
          <div className="text-xs text-red-600 bg-red-50 dark:bg-red-500/10 border border-red-200/60 dark:border-red-500/20 rounded-xl px-3 py-2">
            {error}
          </div>
        )}

        <div>
          <label htmlFor="reset-username" className="block text-[13px] font-medium text-gray-700 dark:text-slate-300 mb-1.5">
            Username
          </label>
          <div className="relative">
            <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
            <input
              id="reset-username"
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. admin"
              className="w-full h-[42px] pl-10 pr-3.5 border-[1.5px] border-gray-200 dark:border-white/10 rounded-[10px] text-sm text-gray-900 dark:text-slate-100 bg-white dark:bg-[#151b2b] outline-none focus:border-indigo-500 focus:ring-3 focus:ring-indigo-500/15 transition-all"
            />
          </div>
        </div>

        <div>
          <label htmlFor="recovery-key" className="block text-[13px] font-medium text-gray-700 dark:text-slate-300 mb-1.5">
            Offline Recovery Key
          </label>
          <div className="relative">
            <KeyRound className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
            <input
              id="recovery-key"
              type="text"
              required
              value={recoveryKey}
              onChange={(e) => setRecoveryKey(e.target.value.toUpperCase())}
              placeholder="PC-XXXX-XXXX-XXXX"
              className="w-full h-[42px] pl-10 pr-3.5 border-[1.5px] border-gray-200 dark:border-white/10 rounded-[10px] text-sm font-mono text-gray-900 dark:text-slate-100 bg-white dark:bg-[#151b2b] outline-none focus:border-indigo-500 focus:ring-3 focus:ring-indigo-500/15 transition-all"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full h-[44px] mt-1 rounded-[10px] text-[15px] font-semibold text-white flex items-center justify-center gap-2 transition-opacity hover:opacity-95 cursor-pointer disabled:opacity-60"
          style={{
            background: "linear-gradient(90deg, #5b54f0 0%, #4f46e5 100%)",
            boxShadow: "0 4px 18px rgba(79,70,229,0.30)",
          }}
        >
          {submitting ? "Verifying..." : "Verify Recovery Key"}
          <ArrowRight className="w-4 h-4" />
        </button>
      </form>
    </AuthShell>
  );
}
