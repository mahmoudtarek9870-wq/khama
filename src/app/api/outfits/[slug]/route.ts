import { NextRequest, NextResponse } from "next/server";
import { queryPublicOutfitBySlug } from "@/lib/outfits";
import { decodeRouteSlug, isSafeRouteSlug } from "@/lib/slugs";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug: rawSlug } = await context.params;
    const slug = decodeRouteSlug(rawSlug);
    if (!isSafeRouteSlug(slug)) {
      return NextResponse.json(
        { error: "الطقم غير موجود أو غير متاح حالياً" },
        { status: 404 }
      );
    }
    const outfit = await queryPublicOutfitBySlug(slug);

    if (!outfit) {
      return NextResponse.json(
        { error: "الطقم غير موجود أو غير متاح حالياً" },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { outfit },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { error: "تعذر تحميل تفاصيل الطقم" },
      { status: 500 }
    );
  }
}
