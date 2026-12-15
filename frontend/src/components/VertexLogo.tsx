import React from "react";

export function VertexLogo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        width="28"
        height="28"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect x="1" y="1" width="30" height="30" rx="7" fill="#080808" stroke="#242424" strokeWidth="1.2" />
        <path
          d="M7.5 9.5L16 24L24.5 9.5"
          stroke="#F5F5F5"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M11.8 9.5L16 17L20.2 9.5"
          stroke="#00E5B0"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="16" cy="24" r="1.6" fill="#00E5B0" />
      </svg>
      {!compact && (
        <div className="flex items-baseline gap-1.5">
          <span className="font-display text-sm font-bold tracking-[0.14em] text-[#F5F5F5]">VERTEX</span>
          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#111111] border border-[#242424] text-[#00E5B0]">
            2.0
          </span>
        </div>
      )}
    </div>
  );
}
