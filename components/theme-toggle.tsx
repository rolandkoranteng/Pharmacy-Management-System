"use client";

import * as React from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const isDark = mounted && resolvedTheme === "dark";
  const isLight = mounted && resolvedTheme === "light";

  return (
    <div
      role="group"
      aria-label="Theme mode"
      className="inline-flex items-center p-1 rounded-xl bg-gray-100/90 dark:bg-[#151b2b] border-[0.5px] border-black/5 dark:border-white/10"
    >
      <button
        type="button"
        onClick={() => setTheme("light")}
        aria-label="Light mode"
        aria-pressed={isLight}
        title="Light mode"
        className={`w-8 h-8 flex items-center justify-center rounded-lg transition-all cursor-pointer ${
          isLight
            ? "bg-white text-amber-500 shadow-sm border-[0.5px] border-black/5"
            : "text-gray-400 hover:text-gray-700 dark:text-slate-400 dark:hover:text-slate-200"
        }`}
      >
        <Sun className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => setTheme("dark")}
        aria-label="Dark mode"
        aria-pressed={isDark}
        title="Dark mode"
        className={`w-8 h-8 flex items-center justify-center rounded-lg transition-all cursor-pointer ${
          isDark
            ? "bg-[#0f1117] text-indigo-400 shadow-sm border-[0.5px] border-white/10"
            : "text-gray-400 hover:text-gray-700 dark:text-slate-400 dark:hover:text-slate-200"
        }`}
      >
        <Moon className="h-4 w-4" />
      </button>
    </div>
  );
}
