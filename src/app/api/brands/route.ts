import { NextRequest, NextResponse } from "next/server";
import type { ProductSize } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { parseGenderPreferenceQuery } from "@/lib/validations";
import {
  ALL_SIZES,
  RANKING_CONFIG,
  isManualSortMode,
  normalizeSortMode,
} from "@/lib/ranking/ranking_config";
import {
  MAX_AFFINITY_HEADER_BYTES,
  parseAffinityPayload,
} from "@/lib/ranking/VisitorAffinityTracker";
import {
  formatRankedStoreCardDTO,
  queryRankedStoresFromDb,
} from "@/lib/ranking/StoreRankingService";

const MAX_CART_HEADER_BYTES = 2048;

export async function GET(request: NextRequest) {
  try {
    const ip = getClientIp(request);
    const brandsLimit = checkRateLimit({
      key: `brands:${ip}`,
      limit: 120,
      windowMs: 60 * 1000,
    });
    if (brandsLimit.response) return brandsLimit.response;

    const sp = request.nextUrl.searchParams;
    const genderCheck = parseGenderPreferenceQuery(sp.get("gender"));
    if (!genderCheck.ok) {
      return NextResponse.json({ error: genderCheck.error }, { status: 400 });
    }
    const genderPreference = genderCheck.gender ?? "ALL";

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
    // Guard against oversized/malformed custom headers (max 4KB / 2KB bounds).
    const manualBypass = isManualSortMode(sortMode);
    const rawAffinityHeader = !manualBypass
      ? request.headers.get("x-mersal-affinity") ?? sp.get("affinity")
      : null;
    const rawAffinity =
      rawAffinityHeader && rawAffinityHeader.length <= MAX_AFFINITY_HEADER_BYTES
        ? rawAffinityHeader
        : null;
    const visitorProfile = rawAffinity
      ? parseAffinityPayload(rawAffinity)
      : null;

    const rawCartHeader = !manualBypass
      ? request.headers.get("x-mersal-cart") ?? ""
      : "";
    const boundedCartHeader =
      rawCartHeader.length <= MAX_CART_HEADER_BYTES
        ? rawCartHeader
        : rawCartHeader.slice(0, MAX_CART_HEADER_BYTES);
    const cartVariantIds = boundedCartHeader
      .split(",")
      .map((id) => id.trim())
      .filter((id) => id.length > 0 && id.length <= 64)
      .slice(0, 30);

    const rawSessionHeader = request.headers.get("x-mersal-session")?.trim() ?? "";
    const cleanSessionHeader = rawSessionHeader
      .replace(/[^a-zA-Z0-9_-]/g, "")
      .slice(0, 128);
    const sessionId =
      cleanSessionHeader || currentUser?.id || "guest-default";

    const ranked = await queryRankedStoresFromDb(prisma, {
      sort: sortMode,
      searchQuery,
      styleFilter,
      priceTierFilter,
      selectedSize,
      genderPreference,
      visitorProfile,
      cartVariantIds,
      sessionId,
      page,
      pageSize,
    });

    const brands = ranked.items.map((item) =>
      formatRankedStoreCardDTO(item, includeDebug)
    );

    const isUnpersonalizedPublic =
      !debugRequested &&
      !rawAffinity &&
      !rawCartHeader &&
      !rawSessionHeader &&
      !currentUser;

    return NextResponse.json(
      {
        brands,
        meta: {
          totalCount: ranked.totalMatchingCount,
          page: ranked.page,
          pageSize: ranked.pageSize,
          totalPages: ranked.totalPages,
          sortMode: ranked.sortMode,
          genderPreference,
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
      },
      {
        headers: {
          "Cache-Control": isUnpersonalizedPublic
            ? "public, s-maxage=60, stale-while-revalidate=300"
            : "private, no-store",
          Vary: "x-mersal-affinity, x-mersal-cart, x-mersal-session, Cookie",
        },
      }
    );
  } catch {
    return NextResponse.json(
      { error: "تعذر تحميل قائمة المتاجر" },
      { status: 500 }
    );
  }
}
