"use client";

import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";

/** Shown in the desktop app once a new version has been downloaded. Never blocks the screen. */
export function UpdateNotice() {
  const [version, setVersion] = useState<string | null>(null);
  const [installing, setInstalling] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const updates = window.pharmaAPI?.updates;
    if (!updates) return;
    let active = true;
    const unsubscribe = updates.onReady((status) => setVersion(status.readyVersion));
    updates
      .getStatus()
      .then((res) => {
        if (active && res.ok && res.data.readyVersion) setVersion(res.data.readyVersion);
      })
      .catch(() => undefined);
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  if (!version) return null;

  const install = async () => {
    setInstalling(true);
    setError("");
    const res = await window.pharmaAPI?.updates.install().catch(() => null);
    if (!res?.ok) {
      setInstalling(false);
      setError("The update could not start. Close and reopen PharmaCare to install it.");
    }
  };

  return (
    <div
      role="status"
      className="fixed bottom-4 right-4 z-40 w-80 rounded-xl border-[0.5px] border-black/10 bg-white p-4 text-sm shadow-lg dark:border-white/10 dark:bg-[#0f1117]"
    >
      <div className="flex items-start gap-3">
        <Download className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
        <div className="flex-1">
          <p className="font-semibold text-gray-900 dark:text-slate-100">Update {version} is ready</p>
          <p className="mt-0.5 text-gray-600 dark:text-slate-400">
            Finish any open sale before restarting. Otherwise it installs when you close PharmaCare.
          </p>
          {error && <p className="mt-2 text-red-700 dark:text-red-300">{error}</p>}
          <button
            type="button"
            onClick={install}
            disabled={installing}
            className="mt-3 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {installing ? "Restarting..." : "Restart to update"}
          </button>
        </div>
        <button
          type="button"
          aria-label="Hide update notice"
          onClick={() => setVersion(null)}
          className="text-gray-400 hover:text-gray-600 dark:hover:text-slate-200"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
