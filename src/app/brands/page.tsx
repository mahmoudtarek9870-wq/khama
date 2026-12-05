import React, { Suspense } from "react";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { resolveServerGenderPreference } from "@/lib/gender-server";
import {
  RANKING_CONFIG,
  normalizeSortMode,
  normalizeStyleTag,
  type StorePriceTier,
} from "@/lib/ranking/ranking_config";
import {
  formatRankedStoreCardDTO,
  queryRankedStoresFromDb,
} from "@/lib/ranking/StoreRankingService";
import {
  BrandsDirectoryClient,
  type BrandsQueryState,
} from "@/components/BrandsDirectoryClient";

async function StoresGridLoader({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const sp = await searchParams;
  const rawSort = typeof sp.sort === "string" ? sp.sort.trim() : undefined;
  const rawStyle = typeof sp.style === "string" ? sp.style.trim() : undefined;
  const rawPriceTier =
    typeof sp.price_tier === "string"
      ? sp.price_tier.trim()
      : typeof sp.priceTier === "string"
      ? sp.priceTier.trim()
      : undefined;
  const rawPage = typeof sp.page === "string" ? Number(sp.page) : 1;
  const debugRank = sp.debug_rank === "1";

  const sort = normalizeSortMode(rawSort);
  const style =
    rawStyle && rawStyle !== "all" ? normalizeStyleTag(rawStyle) : "all";
  const priceTier: "all" | StorePriceTier =
    rawPriceTier === "budget" ||
    rawPriceTier === "mid" ||
    rawPriceTier === "premium"
      ? rawPriceTier
      : "all";
  const page =
    Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;

  const [{ gender }, currentUser] = await Promise.all([
    resolveServerGenderPreference(sp),
    getCurrentUser(),
  ]);
  const isAdmin = currentUser?.role === "ADMIN";
  const includeDebug = debugRank && isAdmin;

  const ranked = await queryRankedStoresFromDb(prisma, {
    sort,
    styleFilter: style === "all" ? null : style,
    priceTierFilter: priceTier === "all" ? null : priceTier,
    genderPreference: gender,
    sessionId: currentUser?.id ?? "guest-default",
    page,
    pageSize: RANKING_CONFIG.onlineReranking.pageSize,
  });

  const initialBrands = ranked.items.map((item) =>
    formatRankedStoreCardDTO(item, includeDebug)
  );

  const initialState: BrandsQueryState = {
    sort,
    style,
    priceTier,
    page: ranked.page,
    debugRank: includeDebug,
  };

  return (
    <BrandsDirectoryClient
      initialBrands={initialBrands}
      initialMeta={{
        totalCount: ranked.totalMatchingCount,
        page: ranked.page,
        pageSize: ranked.pageSize,
        totalPages: ranked.totalPages,
        sortMode: ranked.sortMode,
        personalizationAndPostProcessingBypassed:
          ranked.personalizationAndPostProcessingBypassed,
        availableStyleTags: ranked.availableStyleTags,
      }}
      initialState={initialState}
      isAdmin={isAdmin}
    />
  );
}

export default function StoresDirectoryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <Suspense
        fallback={
          <div className="space-y-5">
            <div className="h-12 w-72 rounded-2xl bg-stone-200 animate-pulse" />
            <div className="h-28 rounded-2xl bg-stone-200 animate-pulse" />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div
                  key={i}
                  className="h-48 rounded-2xl bg-stone-200 animate-pulse"
                />
              ))}
            </div>
          </div>
        }
      >
        <StoresGridLoader searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
