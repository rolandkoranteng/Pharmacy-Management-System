import React from "react";

export function PharmaCareMark({ className = "w-8 h-8" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="pc-hex-grad" x1="4" y1="2" x2="36" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6366F1" />
          <stop offset="55%" stopColor="#4F46E5" />
          <stop offset="100%" stopColor="#312E81" />
        </linearGradient>
        <linearGradient id="pc-mint-grad" x1="12" y1="22" x2="28" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34D399" />
          <stop offset="100%" stopColor="#10B981" />
        </linearGradient>
      </defs>

      {/* Rounded apothecary hexagon */}
      <path
        d="M17.5 3.1a5 5 0 0 1 5 0l10.2 5.9a5 5 0 0 1 2.5 4.33v11.84a5 5 0 0 1-2.5 4.33l-10.2 5.9a5 5 0 0 1-5 0l-10.2-5.9a5 5 0 0 1-2.5-4.33V13.33A5 5 0 0 1 7.3 9L17.5 3.1Z"
        fill="url(#pc-hex-grad)"
      />

      {/* Tilted split-capsule: upper solid white half + lower emerald half */}
      <g transform="rotate(-40 20 20)">
        {/* Capsule outer outline */}
        <rect x="14.2" y="9" width="11.6" height="22" rx="5.8" fill="white" fillOpacity="0.18" stroke="white" strokeWidth="1.7" />
        {/* Upper half solid white */}
        <path
          d="M14.2 14.8a5.8 5.8 0 0 1 11.6 0V20H14.2v-5.2Z"
          fill="white"
        />
        {/* Lower half emerald accent */}
        <path
          d="M15.1 20h9.8v5.2a4.9 4.9 0 0 1-9.8 0V20Z"
          fill="url(#pc-mint-grad)"
        />
      </g>
    </svg>
  );
}

export function PharmaCareLogo({
  size = "md",
  showSubtitle = true,
}: {
  size?: "sm" | "md" | "lg";
  showSubtitle?: boolean;
}) {
  const iconSize = size === "lg" ? "w-10 h-10" : size === "sm" ? "w-7 h-7" : "w-8 h-8";
  const titleSize = size === "lg" ? "text-lg" : size === "sm" ? "text-sm" : "text-base";

  return (
    <div className="flex items-center gap-2.5">
      <PharmaCareMark className={`${iconSize} shrink-0 drop-shadow-sm`} />
      <div className="leading-tight">
        <span className={`font-bold ${titleSize} tracking-tight block text-gray-900 dark:text-slate-100`}>
          Pharma<span className="text-indigo-600 dark:text-indigo-400">Care</span>
        </span>
        {showSubtitle && (
          <span className="text-[10.5px] text-gray-400 dark:text-slate-500 font-medium block">
            Management System
          </span>
        )}
      </div>
    </div>
  );
}
