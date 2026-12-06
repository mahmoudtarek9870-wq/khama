"use client";

import React, { useEffect, useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { useLocale } from "@/components/I18nProvider";

export type ThemeMode = "system" | "dark" | "light";
export type ResolvedTheme = "dark" | "light";

const STORAGE_KEY = "mersal_theme";
const THEME_EVENT = "mersal-theme-change";

function getStoredMode(): ThemeMode {
  if (typeof window === "undefined") return "system";
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    if (val === "dark" || val === "light" || val === "system") return val;
  } catch {
    // ignore storage restrictions
  }
  return "system";
}

function getResolvedTheme(): ResolvedTheme {
  const mode = getStoredMode();
  if (mode === "dark" || mode === "light") return mode;
  if (
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-color-scheme: dark)").matches
  ) {
    return "dark";
  }
  return "light";
}

function applyThemeToDom(mode: ThemeMode) {
  if (typeof document === "undefined") return;
  const prefersDark =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-color-scheme: dark)").matches;
  const isDark = mode === "dark" || (mode === "system" && prefersDark);
  document.documentElement.classList.toggle("dark", isDark);
  document.documentElement.style.colorScheme = isDark ? "dark" : "light";
}

function subscribeTheme(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
  const onSystemChange = () => {
    if (getStoredMode() === "system") {
      applyThemeToDom("system");
    }
    callback();
  };
  const onCustomChange = () => callback();

  window.addEventListener(THEME_EVENT, onCustomChange);
  window.addEventListener("storage", onCustomChange);
  mq?.addEventListener?.("change", onSystemChange);

  return () => {
    window.removeEventListener(THEME_EVENT, onCustomChange);
    window.removeEventListener("storage", onCustomChange);
    mq?.removeEventListener?.("change", onSystemChange);
  };
}

export function ThemeToggle() {
  const { t } = useLocale();
  const resolvedTheme = useSyncExternalStore<ResolvedTheme>(
    subscribeTheme,
    getResolvedTheme,
    () => "light"
  );

  useEffect(() => {
    applyThemeToDom(getStoredMode());
  }, [resolvedTheme]);

  const toggleTheme = () => {
    const next: ResolvedTheme = resolvedTheme === "dark" ? "light" : "dark";
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore
    }
    applyThemeToDom(next);
    window.dispatchEvent(new Event(THEME_EVENT));
  };

  const isDark = resolvedTheme === "dark";
  const label = isDark ? t("themeDark") : t("themeLight");
  const tooltip = isDark
    ? t("themeDarkSwitchTitle")
    : t("themeLightSwitchTitle");

  return (
    <button
      suppressHydrationWarning
      type="button"
      onClick={toggleTheme}
      title={tooltip}
      aria-label={tooltip}
      aria-pressed={isDark}
      className="inline-flex items-center gap-1.5 px-1.5 sm:px-2.5 py-1.5 rounded-full border border-[#E6E0D6] bg-white hover:border-[#141414] text-xs font-bold text-[#141414] transition cursor-pointer shrink-0"
    >
      {isDark ? (
        <Moon className="w-3.5 h-3.5 text-[#D99B52]" />
      ) : (
        <Sun className="w-3.5 h-3.5 text-amber-500" />
      )}
      <span className="hidden lg:inline">{label}</span>
    </button>
  );
}
