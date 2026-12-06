"use client";

import React, { useRef, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useLocale } from "@/components/I18nProvider";

export interface PasswordInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> {
  isEn?: boolean;
  wrapperClassName?: string;
}

/**
 * Shared password field with an accessible Eye/EyeOff visibility toggle button
 * that preserves cursor position when toggling mid-typing.
 */
export function PasswordInput({
  isEn,
  wrapperClassName = "relative w-full",
  className = "",
  ...props
}: PasswordInputProps) {
  const { locale } = useLocale();
  const en = isEn ?? locale === "en";
  const [visible, setVisible] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const toggleLabel = visible
    ? en
      ? "Hide password"
      : "إخفاء كلمة المرور"
    : en
    ? "Show password"
    : "إظهار كلمة المرور";

  const handleToggle = () => {
    const el = inputRef.current;
    const start = el?.selectionStart ?? null;
    const end = el?.selectionEnd ?? null;
    setVisible((prev) => !prev);
    requestAnimationFrame(() => {
      const target = inputRef.current;
      if (!target) return;
      target.focus({ preventScroll: true });
      if (start !== null && end !== null) {
        try {
          target.setSelectionRange(start, end);
        } catch {
          // ignore if browser blocks setSelectionRange
        }
      }
    });
  };

  return (
    <div className={wrapperClassName}>
      <input
        ref={inputRef}
        suppressHydrationWarning
        {...props}
        type={visible ? "text" : "password"}
        className={`${className} pe-10`.trim()}
      />
      <button
        suppressHydrationWarning
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={handleToggle}
        aria-label={toggleLabel}
        aria-pressed={visible}
        title={toggleLabel}
        className="absolute inset-y-0 end-0 flex items-center justify-center w-10 text-stone-500 hover:text-[#141414] dark:text-stone-400 dark:hover:text-stone-100 transition cursor-pointer"
      >
        {visible ? (
          <EyeOff className="w-4 h-4" />
        ) : (
          <Eye className="w-4 h-4" />
        )}
      </button>
    </div>
  );
}
