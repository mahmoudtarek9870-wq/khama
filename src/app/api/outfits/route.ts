import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { queryPublicOutfits } from "@/lib/outfits";
import { parseGenderPreferenceQuery } from "@/lib/validations";
import {
  MAX_AFFINITY_HEADER_BYTES,
  parseAffinityPayload,
} from "@/lib/ranking/VisitorAffinityTracker";

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const genderCheck = parseGenderPreferenceQuery(sp.get("gender"));
    if (!genderCheck.ok) {
      return NextResponse.json({ error: genderCheck.error }, { status: 400 });
    }
    const gender = genderCheck.gender;

    const vendorSlug = sp.get("vendor")?.trim();
    const includeUnavailable = sp.get("includeUnavailable") !== "0";
    const rawLimit = sp.get("limit");
    const parsedLimit =
      rawLimit && Number.isFinite(Number(rawLimit))
        ? Math.min(50, Math.max(1, Math.floor(Number(rawLimit))))
        : undefined;

    let vendorId: string | undefined;
    if (vendorSlug) {
      const v = await prisma.vendor.findUnique({
        where: { slug: vendorSlug },
        select: { id: true, status: true },
      });
      if (!v || v.status !== "APPROVED") {
        return NextResponse.json({ outfits: [] });
      }
      vendorId = v.id;
    }

    const rawAffinityHeader = request.headers.get("x-mersal-affinity");
    const boundedAffinity =
      rawAffinityHeader && rawAffinityHeader.length <= MAX_AFFINITY_HEADER_BYTES
        ? parseAffinityPayload(rawAffinityHeader)
        : null;

    const outfits = await queryPublicOutfits({
      vendorId,
      gender,
      genderAffinityWeights: boundedAffinity?.gender_weights,
      limit: parsedLimit,
      includeUnavailable,
    });

    return NextResponse.json(
      { outfits },
      {
        headers: {
          "Cache-Control": boundedAffinity
            ? "private, no-store"
            : "public, s-maxage=60, stale-while-revalidate=300",
          Vary: "x-mersal-affinity",
        },
      }
    );
  } catch {
    return NextResponse.json(
      { error: "تعذر تحميل الأطقم" },
      { status: 500 }
    );
  }
}
