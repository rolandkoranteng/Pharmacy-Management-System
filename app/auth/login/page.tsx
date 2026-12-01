"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Lock, Eye, EyeOff, ArrowRight, ShieldCheck, User, Building, Copy, Check, KeyRound } from "lucide-react";
import { AuthShell } from "@/components/pharma/auth-shell";
import { usePharma } from "@/components/pharma/pharma-provider";
import { authClient } from "@/lib/auth-client";

export default function LoginPage() {
  const router = useRouter();
  const { refreshFromBackend } = usePharma();

  const [needsSetup, setNeedsSetup] = useState(false);
  const [checkingSetup, setCheckingSetup] = useState(true);
  const [showPassword, setShowPassword] = useState(false);

  const [fullName, setFullName] = useState("");
  const [pharmacyName, setPharmacyName] = useState("PharmaCare Pharmacy");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [createdRecoveryKey, setCreatedRecoveryKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const me = await authClient.getCurrentUser();
        if (active && me.ok && me.data) {
          await refreshFromBackend();
          router.replace("/dashboard");
          return;
        }
        const status = await authClient.getSetupStatus();
        if (active) {
          if (!status.ok) {
            setError(status.error || "Unable to verify local database status.");
          } else if (status.data.needsSetup) {
            setNeedsSetup(true);
          }
        }
      } finally {
        if (active) setCheckingSetup(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [refreshFromBackend, router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      if (needsSetup) {
        const res = await authClient.setupInitialAdmin({
          fullName,
          username,
          password,
          pharmacyName,
          rememberMe,
        });
        if (!res.ok) {
          setError(res.error);
          return;
        }
        await refreshFromBackend();
        setCreatedRecoveryKey(res.data.recoveryKey);
        return;
      }

      const res = await authClient.login({ username, password, rememberMe });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      await refreshFromBackend();
      router.push("/dashboard");
    } finally {
      setSubmitting(false);
    }
  }

  function handleCopyKey() {
    if (!createdRecoveryKey) return;
    navigator.clipboard?.writeText(createdRecoveryKey).catch(() => {});
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 2000);
  }

  return (
    <AuthShell
      title={
        createdRecoveryKey
          ? "Save Your Offline Recovery Key"
          : needsSetup
            ? "Create Administrator Account"
            : "Sign In to PharmaCare"
      }
      subtitle={
        createdRecoveryKey
          ? "Store this key safely—it is needed to reset your password offline."
          : needsSetup
            ? "First-time offline setup — configure your pharmacy owner account."
            : "Welcome back! Manage counter sales, stock & prescriptions offline."
      }
      footer={
        <span className="inline-flex items-center gap-1.5 text-xs text-gray-400 dark:text-slate-500">
          <ShieldCheck className="w-3.5 h-3.5 text-indigo-500" />
          100% Offline Desktop Security · SQLite + Argon2id
        </span>
      }
    >
      {checkingSetup ? (
        <p className="text-center text-xs text-gray-400 py-8">Checking local pharmacy database...</p>
      ) : createdRecoveryKey ? (
        <div className="flex flex-col gap-4">
          <div className="rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200/70 dark:border-amber-500/20 p-4">
            <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300 text-xs font-semibold mb-2">
              <KeyRound className="w-4 h-4" />
              Administrator Offline Recovery Key (shown once)
            </div>
            <div className="flex items-center justify-between gap-2 bg-white dark:bg-[#0f1117] border border-black/10 dark:border-white/10 rounded-lg px-3 py-2.5">
              <code className="font-mono text-sm font-bold tracking-wider text-gray-900 dark:text-slate-100">
                {createdRecoveryKey}
              </code>
              <button
                type="button"
                onClick={handleCopyKey}
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                {copiedKey ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedKey ? "Copied" : "Copy"}
              </button>
            </div>
            <p className="text-[11.5px] text-amber-700/90 dark:text-amber-200/80 mt-2">
              Because PharmaCare runs 100% offline without email servers, use this recovery key on the Forgot Password screen if you ever forget your password.
            </p>
          </div>
          <button
            type="button"
            onClick={() => router.push("/dashboard")}
            className="w-full h-[44px] rounded-[10px] text-[15px] font-semibold text-white flex items-center justify-center gap-2 transition-opacity hover:opacity-95 cursor-pointer"
            style={{
              background: "linear-gradient(90deg, #5b54f0 0%, #4f46e5 100%)",
              boxShadow: "0 4px 18px rgba(79,70,229,0.30)",
            }}
          >
            Continue to Dashboard
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
          {error && (
            <div className="text-xs text-red-600 bg-red-50 dark:bg-red-500/10 border border-red-200/60 dark:border-red-500/20 rounded-xl px-3 py-2">
              {error}
            </div>
          )}

          {needsSetup && (
            <>
              <div>
                <label htmlFor="pharmacyName" className="block text-[13px] font-medium text-gray-700 dark:text-slate-300 mb-1.5">
                  Pharmacy Name
                </label>
                <div className="relative">
                  <Building className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                  <input
                    id="pharmacyName"
                    type="text"
                    value={pharmacyName}
                    onChange={(e) => setPharmacyName(e.target.value)}
                    required
                    className="w-full h-[42px] pl-10 pr-3.5 border-[1.5px] border-gray-200 dark:border-white/10 rounded-[10px] text-sm text-gray-900 dark:text-slate-100 bg-white dark:bg-[#151b2b] outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="fullName" className="block text-[13px] font-medium text-gray-700 dark:text-slate-300 mb-1.5">
                  Owner Full Name
                </label>
                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                  <input
                    id="fullName"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Roland Koranteng"
                    required
                    className="w-full h-[42px] pl-10 pr-3.5 border-[1.5px] border-gray-200 dark:border-white/10 rounded-[10px] text-sm text-gray-900 dark:text-slate-100 bg-white dark:bg-[#151b2b] outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label htmlFor="username" className="block text-[13px] font-medium text-gray-700 dark:text-slate-300 mb-1.5">
              Username
            </label>
            <div className="relative">
              <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
              <input
                id="username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. admin"
                required
                className="w-full h-[42px] pl-10 pr-3.5 border-[1.5px] border-gray-200 dark:border-white/10 rounded-[10px] text-sm text-gray-900 dark:text-slate-100 bg-white dark:bg-[#151b2b] outline-none focus:border-indigo-500 focus:ring-3 focus:ring-indigo-500/15 transition-all"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="password" className="text-[13px] font-medium text-gray-700 dark:text-slate-300">
                Password
              </label>
              {!needsSetup && (
                <Link
                  href="/auth/forgot-password"
                  className="text-[12.5px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  Forgot password?
                </Link>
              )}
            </div>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={needsSetup ? "Minimum 8 characters" : "Enter your password"}
                required
                className="w-full h-[42px] pl-10 pr-11 border-[1.5px] border-gray-200 dark:border-white/10 rounded-[10px] text-sm text-gray-900 dark:text-slate-100 bg-white dark:bg-[#151b2b] outline-none focus:border-indigo-500 focus:ring-3 focus:ring-indigo-500/15 transition-all"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-slate-300"
                aria-label="Toggle password visibility"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="w-4 h-4 accent-indigo-600 rounded"
              />
              <span className="text-[13px] text-gray-500 dark:text-slate-400">Keep session active</span>
            </label>
            <span className="text-[12.5px] text-gray-400 dark:text-slate-500 hidden sm:inline">Offline Desktop</span>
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
            {submitting
              ? "Working..."
              : needsSetup
                ? "Create Admin & Launch PharmaCare"
                : "Sign in to PharmaCare"}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      )}
    </AuthShell>
  );
}
