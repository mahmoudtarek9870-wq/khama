"use client";

import React, { useEffect, useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { useLocale } from "@/components/I18nProvider";

export type ThemeMode = "light" | "dark";
export type ResolvedTheme = ThemeMode;

const STORAGE_KEY = "mersal_theme";
const THEME_EVENT = "mersal-theme-change";

function getStoredTheme(): ResolvedTheme {
  if (typeof window === "undefined") return "light";
  try {
    return localStorage.getItem(STORAGE_KEY) === "dark" ? "dark" : "light";
  } catch {
    // ignore storage restrictions
  }
  return "light";
}

function applyThemeToDom(theme: ResolvedTheme) {
  if (typeof document === "undefined") return;
  const isDark = theme === "dark";
  document.documentElement.classList.toggle("dark", isDark);
  document.documentElement.style.colorScheme = isDark ? "dark" : "light";
}

function subscribeTheme(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onCustomChange = () => callback();
  const onStorageChange = (e: StorageEvent) => {
    if (!e.key || e.key === STORAGE_KEY) {
      callback();
    }
  };

  window.addEventListener(THEME_EVENT, onCustomChange);
  window.addEventListener("storage", onStorageChange);

  return () => {
    window.removeEventListener(THEME_EVENT, onCustomChange);
    window.removeEventListener("storage", onStorageChange);
  };
}

export function ThemeToggle() {
  const { t } = useLocale();
  const resolvedTheme = useSyncExternalStore<ResolvedTheme>(
    subscribeTheme,
    getStoredTheme,
    () => "light"
  );

  useEffect(() => {
    applyThemeToDom(resolvedTheme);
  }, [resolvedTheme]);

  const toggleTheme = () => {
    const next: ResolvedTheme = resolvedTheme === "dark" ? "light" : "dark";
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage restrictions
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
