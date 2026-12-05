"use client";

import React, { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLocale } from "@/components/I18nProvider";
import type { GenderPreference } from "@/lib/gender";

interface HomePaginationControlsProps {
  page: number;
  totalPages: number;
  activeCategory?: string;
  activeGender?: GenderPreference;
}

function buildPageHref(
  category: string | undefined,
  gender: GenderPreference | undefined,
  page: number
): string {
  const params = new URLSearchParams();
  if (gender && gender !== "ALL") {
    params.set("gender", gender);
  } else if (category) {
    params.set("category", category);
  }
  if (page > 1) params.set("page", String(page));
  const qs = params.toString();
  return qs ? `/?${qs}` : "/";
}

function jumpToPageTop() {
  if (typeof window === "undefined") return;
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }
  window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
  requestAnimationFrame(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
  });
}

export function HomePaginationControls({
  page,
  totalPages,
  activeCategory,
  activeGender,
}: HomePaginationControlsProps) {
  const router = useRouter();
  const { locale } = useLocale();
  const isEn = locale === "en";
  const scopeKey = `${activeGender ?? "ALL"}:${activeCategory ?? "all"}:${page}`;
  const prevStateRef = useRef(scopeKey);

  useEffect(() => {
    if (prevStateRef.current !== scopeKey) {
      prevStateRef.current = scopeKey;
      jumpToPageTop();
    }
  }, [scopeKey]);

  const navigateToPage = (targetPage: number) => {
    jumpToPageTop();
    router.push(buildPageHref(activeCategory, activeGender, targetPage), {
      scroll: false,
    });
  };

  const hasNextPage = page < totalPages;
  const hasPrevPage = page > 1;
  const PrevIcon = isEn ? ChevronLeft : ChevronRight;
  const NextIcon = isEn ? ChevronRight : ChevronLeft;

  return (
    <div className="rounded-2xl bg-white border border-[#E6E0D6] p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
      <div className="text-xs sm:text-sm font-bold text-stone-700 text-center sm:text-start">
        {hasNextPage ? (
          isEn ? (
            <span>
              Viewing <strong className="text-[#141414]">Page {page}</strong> of{" "}
              <strong className="text-[#141414]">{totalPages}</strong> — more
              products available next.
            </span>
          ) : (
            <span>
              أنت في <strong className="text-[#141414]">صفحة {page}</strong> من{" "}
              <strong className="text-[#141414]">{totalPages}</strong> — يوجد صفحات
              تالية لعرض باقي المنتجات.
            </span>
          )
        ) : isEn ? (
          <span>
            Final page (<strong className="text-[#141414]">Page {page}</strong> of{" "}
            <strong className="text-[#141414]">{totalPages}</strong>) — all
            available products shown.
          </span>
        ) : (
          <span>
            أنت في آخر صفحة (<strong className="text-[#141414]">صفحة {page}</strong> من{" "}
            <strong className="text-[#141414]">{totalPages}</strong>) — تم عرض
            جميع المنتجات المتاحة.
          </span>
        )}
      </div>

      {totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          {hasPrevPage && (
            <button
              suppressHydrationWarning
              type="button"
              onClick={() => navigateToPage(page - 1)}
              className="px-3 py-1.5 rounded-full border border-[#E6E0D6] bg-[#FAF8F5] text-xs font-bold hover:border-[#141414] inline-flex items-center gap-1 cursor-pointer"
            >
              <PrevIcon className="w-3.5 h-3.5" />
              <span>{isEn ? "Previous" : "السابق"}</span>
            </button>
          )}

          {(() => {
            const nums = new Set<number>([1, totalPages]);
            for (
              let n = Math.max(1, page - 2);
              n <= Math.min(totalPages, page + 2);
              n++
            ) {
              nums.add(n);
            }
            const sorted = Array.from(nums).sort((a, b) => a - b);
            const items: Array<number | "ellipsis"> = [];
            for (let i = 0; i < sorted.length; i++) {
              const cur = sorted[i]!;
              if (i > 0 && cur - sorted[i - 1]! > 1) {
                items.push("ellipsis");
              }
              items.push(cur);
            }
            return items.map((item, idx) =>
              item === "ellipsis" ? (
                <span
                  key={`el-${idx}`}
                  className="px-2 text-xs font-bold text-stone-400"
                >
                  ...
                </span>
              ) : (
                <button
                  suppressHydrationWarning
                  key={item}
                  type="button"
                  onClick={() => navigateToPage(item)}
                  className={`px-3 py-1.5 rounded-full text-xs font-extrabold transition cursor-pointer ${
                    item === page
                      ? "bg-[#141414] text-white"
                      : "bg-[#FAF8F5] border border-[#E6E0D6] text-stone-700 hover:border-[#141414]"
                  }`}
                >
                  {isEn ? `Page ${item}` : `صفحة ${item}`}
                </button>
              )
            );
          })()}

          {hasNextPage && (
            <button
              suppressHydrationWarning
              type="button"
              onClick={() => navigateToPage(page + 1)}
              className="px-4 py-1.5 rounded-full bg-[#141414] text-white text-xs font-extrabold hover:bg-[#A45A45] transition inline-flex items-center gap-1 cursor-pointer"
            >
              <span>{isEn ? `Next (Page ${page + 1})` : `التالي (صفحة ${page + 1})`}</span>
              <NextIcon className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
