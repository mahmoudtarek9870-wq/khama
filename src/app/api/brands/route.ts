import { NextRequest, NextResponse } from "next/server";
import type { ProductSize } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import {
  ALL_SIZES,
  RANKING_CONFIG,
  isManualSortMode,
  normalizeSortMode,
} from "@/lib/ranking/ranking_config";
import { parseAffinityPayload } from "@/lib/ranking/VisitorAffinityTracker";
import {
  formatRankedStoreCardDTO,
  queryRankedStoresFromDb,
} from "@/lib/ranking/StoreRankingService";

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const sortMode = normalizeSortMode(sp.get("sort"));
    const searchQuery = sp.get("q")?.trim() || null;
    const styleFilter = sp.get("style")?.trim() || null;
    const priceTierFilter =
      sp.get("price_tier")?.trim() || sp.get("priceTier")?.trim() || null;

    const rawSize = sp.get("size")?.trim().toUpperCase();
    const selectedSize = ALL_SIZES.includes(rawSize as ProductSize)
      ? (rawSize as ProductSize)
      : null;

    const rawPage = Number(sp.get("page") ?? "1");
    const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;

    const rawPageSize = Number(
      sp.get("pageSize") ?? String(RANKING_CONFIG.onlineReranking.pageSize)
    );
    const pageSize =
      Number.isFinite(rawPageSize) && rawPageSize >= 1
        ? Math.min(100, Math.floor(rawPageSize))
        : RANKING_CONFIG.onlineReranking.pageSize;

    const debugRequested = sp.get("debug_rank") === "1";
    const currentUser = await getCurrentUser();
    const includeDebug = debugRequested && currentUser?.role === "ADMIN";

    // Strictly parse personalization & cart synergy ONLY for Default (recommended) sort
    const manualBypass = isManualSortMode(sortMode);
    const rawAffinity = !manualBypass
      ? request.headers.get("x-mersal-affinity") ?? sp.get("affinity")
      : null;
    const visitorProfile = rawAffinity
      ? parseAffinityPayload(rawAffinity)
      : null;

    const rawCartVariants = !manualBypass
      ? request.headers.get("x-mersal-cart") ?? ""
      : "";
    const cartVariantIds = rawCartVariants
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean)
      .slice(0, 30);

    const sessionId =
      request.headers.get("x-mersal-session")?.trim() ||
      currentUser?.id ||
      "guest-default";

    const ranked = await queryRankedStoresFromDb(prisma, {
      sort: sortMode,
      searchQuery,
      styleFilter,
      priceTierFilter,
      selectedSize,
      visitorProfile,
      cartVariantIds,
      sessionId,
      page,
      pageSize,
    });

    const brands = ranked.items.map((item) =>
      formatRankedStoreCardDTO(item, includeDebug)
    );

    return NextResponse.json({
      brands,
      meta: {
        totalCount: ranked.totalMatchingCount,
        page: ranked.page,
        pageSize: ranked.pageSize,
        totalPages: ranked.totalPages,
        sortMode: ranked.sortMode,
        personalizationAndPostProcessingBypassed:
          ranked.personalizationAndPostProcessingBypassed,
        availableStyleTags: ranked.availableStyleTags,
      },
      ...(includeDebug
        ? {
            debug_meta: {
              sort_mode: ranked.sortMode,
              personalization_and_post_processing_bypassed:
                ranked.personalizationAndPostProcessingBypassed,
            },
          }
        : {}),
    });
  } catch {
    return NextResponse.json(
      { error: "تعذر تحميل قائمة المتاجر" },
      { status: 500 }
    );
  }
}
