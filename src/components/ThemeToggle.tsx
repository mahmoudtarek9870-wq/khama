"use client";

import React, { useEffect, useSyncExternalStore } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { useLocale } from "@/components/I18nProvider";

export type ThemeMode = "system" | "dark" | "light";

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
  const mode = useSyncExternalStore<ThemeMode>(
    subscribeTheme,
    getStoredMode,
    () => "system"
  );

  useEffect(() => {
    applyThemeToDom(mode);
  }, [mode]);

  const cycleMode = () => {
    const next: ThemeMode =
      mode === "system" ? "dark" : mode === "dark" ? "light" : "system";
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore
    }
    applyThemeToDom(next);
    window.dispatchEvent(new Event(THEME_EVENT));
  };

  const label =
    mode === "system"
      ? t("themeAuto")
      : mode === "dark"
      ? t("themeDark")
      : t("themeLight");

  return (
    <button
      suppressHydrationWarning
      type="button"
      onClick={cycleMode}
      title={t("themeButtonTitle", { mode: label })}
      aria-label={t("themeButtonAria", { mode: label })}
      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border border-[#E6E0D6] bg-white hover:border-[#141414] text-xs font-bold text-[#141414] transition cursor-pointer"
    >
      {mode === "system" ? (
        <Monitor className="w-3.5 h-3.5 text-[#A45A45]" />
      ) : mode === "dark" ? (
        <Moon className="w-3.5 h-3.5 text-[#D99B52]" />
      ) : (
        <Sun className="w-3.5 h-3.5 text-amber-500" />
      )}
      <span className="hidden lg:inline">{label}</span>
    </button>
  );
}
