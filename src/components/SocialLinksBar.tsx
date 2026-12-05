"use client";

import React from "react";
import { useLocale } from "@/components/I18nProvider";
import { useAuthCart } from "@/components/AuthCartProvider";
import {
  SOCIAL_CHANNELS,
  SITE_CONTACT,
  type SocialChannelId,
} from "@/lib/site-config";

function SocialIcon({ id }: { id: SocialChannelId }) {
  switch (id) {
    case "whatsapp":
      return (
        <svg
          className="w-4 h-4 fill-current"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path d="M12.04 2a9.9 9.9 0 0 0-8.49 14.99L2 22l5.15-1.5A9.9 9.9 0 1 0 12.04 2Zm0 18.1a8.16 8.16 0 0 1-4.16-1.14l-.3-.18-3.05.89.89-2.97-.19-.31a8.18 8.18 0 1 1 6.81 3.71Zm4.49-6.11c-.25-.12-1.45-.72-1.68-.8-.22-.08-.39-.12-.55.12-.17.25-.63.8-.78.96-.14.17-.28.19-.53.06a6.68 6.68 0 0 1-1.97-1.22 7.36 7.36 0 0 1-1.36-1.7c-.14-.24-.01-.37.11-.5.11-.11.25-.28.37-.43.12-.14.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.55-1.33-.76-1.82-.2-.48-.4-.41-.55-.42h-.47c-.17 0-.43.06-.66.31-.23.25-.86.84-.86 2.05 0 1.21.88 2.38 1 2.54.12.17 1.74 2.65 4.21 3.72.59.25 1.05.41 1.4.52.59.19 1.13.16 1.55.1.48-.07 1.45-.59 1.66-1.17.2-.57.2-1.06.14-1.16-.06-.11-.23-.17-.47-.29Z" />
        </svg>
      );
    case "facebook":
      return (
        <svg
          className="w-4 h-4 fill-current"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.33-.04-1.56-.14-2.86-.14C11.93 2 10 3.66 10 6.7v2.8H7v4h3V22h4v-8.5Z" />
        </svg>
      );
    case "instagram":
      return (
        <svg
          className="w-4 h-4 fill-current"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path d="M7.5 2h9A5.5 5.5 0 0 1 22 7.5v9a5.5 5.5 0 0 1-5.5 5.5h-9A5.5 5.5 0 0 1 2 16.5v-9A5.5 5.5 0 0 1 7.5 2Zm0 2A3.5 3.5 0 0 0 4 7.5v9A3.5 3.5 0 0 0 7.5 20h9a3.5 3.5 0 0 0 3.5-3.5v-9A3.5 3.5 0 0 0 16.5 4h-9Zm4.5 3a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm5.25-2.5a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5Z" />
        </svg>
      );
    case "tiktok":
      return (
        <svg
          className="w-4 h-4 fill-current"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.34 0 .66.06.96.16V8.96a6.33 6.33 0 0 0-.96-.08A6.34 6.34 0 0 0 3 15.22a6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.33-6.34V8.81a8.26 8.26 0 0 0 4.83 1.55V6.91a4.8 4.8 0 0 1-.91-.22Z" />
        </svg>
      );
  }
}

interface SocialLinksBarProps {
  variant?: "dark" | "light";
  showLabels?: boolean;
}

export function SocialLinksBar({
  variant = "dark",
  showLabels = false,
}: SocialLinksBarProps) {
  const { locale } = useLocale();
  const { showToast } = useAuthCart();
  const isEn = locale === "en";

  const getHoverAccent = (id: SocialChannelId) => {
    switch (id) {
      case "whatsapp":
        return variant === "dark"
          ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500 hover:text-white hover:border-emerald-500"
          : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white hover:border-emerald-600";
      case "facebook":
        return variant === "dark"
          ? "border-stone-700 bg-stone-800/80 text-stone-200 hover:bg-blue-600 hover:text-white hover:border-blue-600"
          : "border-[#E6E0D6] bg-[#FAF8F5] text-stone-700 hover:bg-blue-600 hover:text-white hover:border-blue-600";
      case "instagram":
        return variant === "dark"
          ? "border-stone-700 bg-stone-800/80 text-stone-200 hover:bg-[#A45A45] hover:text-white hover:border-[#A45A45]"
          : "border-[#E6E0D6] bg-[#FAF8F5] text-stone-700 hover:bg-[#A45A45] hover:text-white hover:border-[#A45A45]";
      case "tiktok":
        return variant === "dark"
          ? "border-stone-700 bg-stone-800/80 text-stone-200 hover:bg-white hover:text-[#141414] hover:border-white"
          : "border-[#E6E0D6] bg-[#FAF8F5] text-stone-700 hover:bg-[#141414] hover:text-white hover:border-[#141414]";
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2.5">
      {SOCIAL_CHANNELS.map((item) => {
        const label = isEn ? item.labelEn : item.labelAr;
        const sizeClass = showLabels
          ? "px-3.5 py-2 rounded-full inline-flex items-center gap-2 text-xs font-extrabold border transition"
          : "w-9 h-9 rounded-full inline-flex items-center justify-center border transition";
        const className = `${sizeClass} ${getHoverAccent(item.id)}`;

        if (item.url) {
          return (
            <a
              key={item.id}
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={
                item.id === "whatsapp"
                  ? isEn
                    ? `Chat on WhatsApp (${SITE_CONTACT.whatsappDisplay})`
                    : `محادثة واتساب (${SITE_CONTACT.whatsappLocal})`
                  : label
              }
              title={
                item.id === "whatsapp"
                  ? `${label}: ${SITE_CONTACT.whatsappLocal}`
                  : label
              }
              className={className}
            >
              <SocialIcon id={item.id} />
              {showLabels && <span>{label}</span>}
            </a>
          );
        }

        return (
          <button
            suppressHydrationWarning
            key={item.id}
            type="button"
            onClick={() =>
              showToast(
                isEn
                  ? `Official ${item.labelEn} page link will be added soon`
                  : `سيتم ربط صفحة ${item.labelAr} الرسمية قريباً`,
                "info"
              )
            }
            aria-label={
              isEn ? `${label} (Coming soon)` : `${label} (قريباً)`
            }
            title={isEn ? `${label} — Soon` : `${label} — قريباً`}
            className={`${className} cursor-pointer`}
          >
            <SocialIcon id={item.id} />
            {showLabels && <span>{label}</span>}
          </button>
        );
      })}
    </div>
  );
}
