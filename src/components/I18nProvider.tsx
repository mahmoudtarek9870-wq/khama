"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  LOCALE_COOKIE_MAX_AGE,
  LOCALE_COOKIE_NAME,
  getDirection,
  localizedField,
  normalizeLocale,
  translate,
  type Locale,
  type TranslationKey,
} from "@/lib/i18n";

interface I18nContextValue {
  locale: Locale;
  dir: "rtl" | "ltr";
  setLocale: (next: Locale) => void;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  localize: (arValue: string, enValue?: string | null) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

function applyLocaleToDocument(locale: Locale) {
  if (typeof document === "undefined") return;
  document.documentElement.lang = locale;
  document.documentElement.dir = getDirection(locale);
}

function readLocaleCookie(): Locale | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(
    /(?:^|;\s*)mersal_locale=(en|ar)(?:;|$)/
  );
  return match ? normalizeLocale(match[1]) : null;
}

export function I18nProvider({
  initialLocale,
  children,
}: {
  initialLocale: Locale;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [locale, setLocaleState] = useState<Locale>(() =>
    normalizeLocale(initialLocale)
  );

  useEffect(() => {
    Promise.resolve().then(() => {
      const effective = readLocaleCookie() ?? normalizeLocale(initialLocale);
      setLocaleState(effective);
      applyLocaleToDocument(effective);
    });
  }, [initialLocale]);

  const setLocale = useCallback(
    (nextRaw: Locale) => {
      const next = normalizeLocale(nextRaw);
      if (typeof document !== "undefined") {
        document.cookie = `${LOCALE_COOKIE_NAME}=${next}; path=/; max-age=${LOCALE_COOKIE_MAX_AGE}; SameSite=Lax`;
      }
      applyLocaleToDocument(next);
      setLocaleState(next);
      // Re-render Server Components with updated cookie while preserving current URL & query params
      router.refresh();
    },
    [router]
  );

  const t = useCallback(
    (key: TranslationKey, vars?: Record<string, string | number>) =>
      translate(locale, key, vars),
    [locale]
  );

  const localize = useCallback(
    (arValue: string, enValue?: string | null) =>
      localizedField(locale, arValue, enValue),
    [locale]
  );

  return (
    <I18nContext.Provider
      value={{
        locale,
        dir: getDirection(locale),
        setLocale,
        t,
        localize,
      }}
    >
      {children}
    </I18nContext.Provider>
  );
}

export function useLocale(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error("useLocale must be used inside <I18nProvider>");
  }
  return ctx;
}
