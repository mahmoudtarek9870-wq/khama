import React from "react";

export interface MersalLogoMarkProps {
  className?: string;
  /**
   * "auto": uses Obsidian (#0C0C0E) in Light Mode and Warm Ivory (#F7F5F0) in Dark Mode.
   * "onDark": always renders Warm Ivory (#F7F5F0) for dark surfaces like the Footer.
   */
  tone?: "auto" | "onDark";
  title?: string;
}

/**
 * Vector architectural MERSAL "Under One Roof" emblem:
 * Pitched roof & two vertical pillars in `currentColor` + three intersecting terracotta M-arches.
 */
export function MersalLogoMark({
  className = "w-7 h-7",
  tone = "auto",
  title,
}: MersalLogoMarkProps) {
  const toneClass =
    tone === "onDark"
      ? "text-[#F7F5F0]"
      : "text-[#0C0C0E] dark:text-[#F7F5F0]";
  const archStrokeClass =
    tone === "onDark"
      ? "stroke-[#B86A54]"
      : "stroke-[#A45A45] dark:stroke-[#B86A54]";

  return (
    <svg
      viewBox="0 0 100 84"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden={title ? undefined : true}
      role={title ? "img" : undefined}
      aria-label={title}
      className={`inline-block shrink-0 ${toneClass} ${className}`.trim()}
    >
      {/* Inner intersecting M-arches in MERSAL Terracotta */}
      <g className={archStrokeClass} strokeWidth="4.6">
        <path
          d="M29 29.5C40 29.5 50 37 50 54C50 37 60 29.5 71 29.5"
          strokeLinecap="butt"
          strokeLinejoin="round"
        />
        <path d="M50 52V78" strokeLinecap="butt" />
        <path
          d="M34.75 78V43C34.75 31 41 24 50 19.5C59 24 65.25 31 65.25 43V78"
          strokeLinecap="butt"
          strokeLinejoin="miter"
        />
      </g>

      {/* Outer pitched roof + hollow architectural pillars */}
      <g fill="currentColor">
        <path d="M50 6L98 34H84L50 14.2L16 34H2L50 6Z" />
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M16 32L29 24.5V78H16V32ZM19.8 34V74H25.2V31.5L19.8 34Z"
        />
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M71 24.5L84 32V78H71V24.5ZM74.8 31.5V74H80.2V34L74.8 31.5Z"
        />
      </g>
    </svg>
  );
}
