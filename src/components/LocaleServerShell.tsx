import React from "react";
import { getServerLocale } from "@/lib/i18n/server";
import { I18nProvider } from "@/components/I18nProvider";

export async function LocaleServerShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const locale = await getServerLocale();
  return <I18nProvider initialLocale={locale}>{children}</I18nProvider>;
}
