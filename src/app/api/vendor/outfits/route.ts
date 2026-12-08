import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireVendorSession } from "@/lib/auth";
import { roundMoney } from "@/lib/constants";
import { assertSameOrigin, parseJsonBody } from "@/lib/http";
import { formatOutfitDTO, OUTFIT_QUERY_INCLUDE } from "@/lib/outfits";
import { suggestOutfitGender } from "@/lib/gender";
import { revalidateStorefrontPaths } from "@/lib/revalidate-storefront";
import { generateAsciiSlug } from "@/lib/slugs";
import { vendorOutfitCreateSchema } from "@/lib/validations";

export async function GET() {
  try {
    const auth = await requireVendorSession();
    if (!auth.user) return auth.errorResponse;

    const rows = await prisma.outfit.findMany({
      where: { vendorId: auth.vendor.id },
      orderBy: { createdAt: "desc" },
      include: OUTFIT_QUERY_INCLUDE,
    });

    return NextResponse.json({ outfits: rows.map(formatOutfitDTO) });
  } catch {
    return NextResponse.json(
      { error: "تعذر تحميل قائمة الأطقم" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const auth = await requireVendorSession();
    if (!auth.user) return auth.errorResponse;

    const json = await parseJsonBody(request);
    if (json.errorResponse) return json.errorResponse;
    const parsed = vendorOutfitCreateSchema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات الطقم غير صالحة" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const ownedActiveProducts = await prisma.product.findMany({
      where: {
        id: { in: data.productIds },
        vendorId: auth.vendor.id,
        isActive: true,
      },
      select: { id: true, basePrice: true, gender: true },
    });

    if (ownedActiveProducts.length !== data.productIds.length) {
      return NextResponse.json(
        { error: "جميع القطع المختارة يجب أن تكون نشطة وتابعة لمتجرك فقط" },
        { status: 400 }
      );
    }

    const resolvedGender =
      data.gender ?? suggestOutfitGender(ownedActiveProducts.map((p) => p.gender));

    const individualSum = roundMoney(
      ownedActiveProducts.reduce((sum, p) => sum + p.basePrice, 0)
    );
    const bundlePrice = roundMoney(data.bundlePrice);

    if (bundlePrice <= 0 || bundlePrice > individualSum) {
      return NextResponse.json(
        {
          error: `سعر الطقم يجب أن يكون أكبر من صفر وألا يتجاوز مجموع القطع (${individualSum} ج.م)`,
        },
        { status: 400 }
      );
    }

    const slug = generateAsciiSlug({
      englishText: data.titleEn,
      primaryText: data.title,
      fallbackPrefix: "outfit",
    });

    const created = await prisma.outfit.create({
      data: {
        vendorId: auth.vendor.id,
        slug,
        title: data.title,
        titleEn: data.titleEn ?? null,
        description: data.description ?? null,
        descriptionEn: data.descriptionEn ?? null,
        gender: resolvedGender,
        imageUrl: data.imageUrl,
        bundlePrice,
        isActive: data.isActive ?? true,
        items: {
          create: data.productIds.map((productId, idx) => ({
            productId,
            sortOrder: idx,
          })),
        },
      },
      include: OUTFIT_QUERY_INCLUDE,
    });

    revalidateStorefrontPaths({
      vendorSlugs: [auth.vendor.slug],
      outfitSlugs: [created.slug],
    });

    return NextResponse.json(
      { outfit: formatOutfitDTO(created) },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "تعذر إنشاء الطقم، يرجى التحقق من البيانات" },
      { status: 500 }
    );
  }
}
