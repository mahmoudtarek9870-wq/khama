import { NextRequest, NextResponse } from "next/server";
import { queryPublicOutfitBySlug } from "@/lib/outfits";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const outfit = await queryPublicOutfitBySlug(decodeURIComponent(slug));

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
