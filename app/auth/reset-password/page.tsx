"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Lock, Eye, EyeOff, ArrowRight, ArrowLeft, CheckCircle2, User } from "lucide-react";
import { AuthShell } from "@/components/pharma/auth-shell";
import { authClient } from "@/lib/auth-client";

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [username, setUsername] = useState(searchParams.get("username") ?? "");
  const [token, setToken] = useState(searchParams.get("token") ?? "");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await authClient.resetPassword({
        username,
        token,
        newPassword: password,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setDone(true);
      setTimeout(() => router.push("/auth/login"), 1200);
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <div className="rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/20 p-4 text-center">
        <CheckCircle2 className="w-8 h-8 text-emerald-600 dark:text-emerald-400 mx-auto mb-2" />
        <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">Password updated!</p>
        <p className="text-xs text-gray-500 dark:text-slate-400 mt-1">Redirecting you to login...</p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
      {error && (
        <div className="text-xs text-red-600 bg-red-50 dark:bg-red-500/10 border border-red-200/60 dark:border-red-500/20 rounded-xl px-3 py-2">
          {error}
        </div>
      )}

      <div>
        <label htmlFor="reset-user" className="block text-[13px] font-medium text-gray-700 dark:text-slate-300 mb-1.5">
          Username
        </label>
        <div className="relative">
          <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
          <input
            id="reset-user"
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            className="w-full h-[42px] pl-10 pr-3.5 border-[1.5px] border-gray-200 dark:border-white/10 rounded-[10px] text-sm text-gray-900 dark:text-slate-100 bg-white dark:bg-[#151b2b] outline-none focus:border-indigo-500"
          />
        </div>
      </div>

      {!searchParams.get("token") && (
        <div>
          <label htmlFor="reset-token" className="block text-[13px] font-medium text-gray-700 dark:text-slate-300 mb-1.5">
            Reset Token
          </label>
          <input
            id="reset-token"
            type="text"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            required
            placeholder="Paste reset token"
            className="w-full h-[42px] px-3.5 border-[1.5px] border-gray-200 dark:border-white/10 rounded-[10px] text-sm font-mono text-gray-900 dark:text-slate-100 bg-white dark:bg-[#151b2b] outline-none focus:border-indigo-500"
          />
        </div>
      )}

      <div>
        <label htmlFor="new-password" className="block text-[13px] font-medium text-gray-700 dark:text-slate-300 mb-1.5">
          New Password
        </label>
        <div className="relative">
          <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
          <input
            id="new-password"
            type={show ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="At least 8 characters"
            required
            className="w-full h-[42px] pl-10 pr-11 border-[1.5px] border-gray-200 dark:border-white/10 rounded-[10px] text-sm text-gray-900 dark:text-slate-100 bg-white dark:bg-[#151b2b] outline-none focus:border-indigo-500 focus:ring-3 focus:ring-indigo-500/15 transition-all"
          />
          <button
            type="button"
            onClick={() => setShow(!show)}
            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400"
          >
            {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <div>
        <label htmlFor="confirm-password" className="block text-[13px] font-medium text-gray-700 dark:text-slate-300 mb-1.5">
          Confirm Password
        </label>
        <div className="relative">
          <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
          <input
            id="confirm-password"
            type={show ? "text" : "password"}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder="Re-enter new password"
            required
            className="w-full h-[42px] pl-10 pr-3.5 border-[1.5px] border-gray-200 dark:border-white/10 rounded-[10px] text-sm text-gray-900 dark:text-slate-100 bg-white dark:bg-[#151b2b] outline-none focus:border-indigo-500 focus:ring-3 focus:ring-indigo-500/15 transition-all"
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
        {submitting ? "Updating..." : "Update Password"}
        <ArrowRight className="w-4 h-4" />
      </button>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <AuthShell
      title="Reset Password"
      subtitle="Choose a strong new password for your PharmaCare account."
      footer={
        <Link href="/auth/login" className="inline-flex items-center gap-1.5 font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Sign In
        </Link>
      }
    >
      <Suspense fallback={<p className="text-center text-xs text-gray-400 py-6">Loading reset form...</p>}>
        <ResetPasswordForm />
      </Suspense>
    </AuthShell>
  );
}
