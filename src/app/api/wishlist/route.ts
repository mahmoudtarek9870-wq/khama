import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { assertSameOrigin, parseJsonBody } from "@/lib/http";
import { roundMoney } from "@/lib/constants";

const toggleSchema = z.object({
  productId: z.string().min(1),
});

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ items: [], productIds: [] });
    }

    const rows = await prisma.wishlistItem.findMany({
      where: { userId: user.id },
      include: {
        product: {
          include: {
            category: { select: { id: true, name: true, slug: true } },
            vendor: {
              select: {
                id: true,
                storeName: true,
                slug: true,
                isVerified: true,
                freeShippingThreshold: true,
              },
            },
            images: { orderBy: { sortOrder: "asc" } },
            variants: true,
            reviews: { select: { rating: true } },
          },
        },
      },
    });

    const items = rows
      .filter((r) => r.product.isActive)
      .map((r) => {
        const p = r.product;
        const reviewCount = p.reviews.length;
        const averageRating =
          reviewCount > 0
            ? roundMoney(
                p.reviews.reduce((s, rev) => s + rev.rating, 0) / reviewCount
              )
            : 0;
        const colorMap = new Map<
          string,
          { colorName: string; colorHex: string; imageUrl: string }
        >();
        for (const v of p.variants) {
          if (!colorMap.has(v.colorHex)) {
            const img =
              p.images.find((i) => i.variantId === v.id)?.imageUrl ??
              p.images[0]?.imageUrl ??
              `/api/garment-svg?type=tee&color=${encodeURIComponent(v.colorHex)}`;
            colorMap.set(v.colorHex, {
              colorName: v.colorName,
              colorHex: v.colorHex,
              imageUrl: img,
            });
          }
        }
        return {
          id: p.id,
          title: p.title,
          slug: p.slug,
          description: p.description,
          basePrice: p.basePrice,
          createdAt: p.createdAt.toISOString(),
          category: p.category,
          vendor: p.vendor,
          images: p.images,
          variants: p.variants,
          colors: Array.from(colorMap.values()),
          availableSizes: Array.from(
            new Set(p.variants.filter((v) => v.stockQuantity > 0).map((v) => v.size))
          ),
          averageRating,
          reviewCount,
          totalStock: p.variants.reduce((s, v) => s + v.stockQuantity, 0),
        };
      });

    return NextResponse.json({
      items,
      productIds: items.map((i) => i.id),
    });
  } catch {
    return NextResponse.json(
      { error: "تعذر تحميل المفضلة" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "يرجى تسجيل الدخول لإضافة المنتجات إلى المفضلة" },
        { status: 401 }
      );
    }

    const json = await parseJsonBody(request);
    if (json.errorResponse) return json.errorResponse;
    const parsed = toggleSchema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json({ error: "معرف المنتج غير صالح" }, { status: 400 });
    }

    const existing = await prisma.wishlistItem.findUnique({
      where: {
        userId_productId: {
          userId: user.id,
          productId: parsed.data.productId,
        },
      },
    });

    if (existing) {
      await prisma.wishlistItem.delete({ where: { id: existing.id } });
      return NextResponse.json({ wishlisted: false });
    }

    const targetProduct = await prisma.product.findUnique({
      where: { id: parsed.data.productId },
      select: { id: true, isActive: true },
    });
    if (!targetProduct || !targetProduct.isActive) {
      return NextResponse.json(
        { error: "المنتج غير موجود" },
        { status: 404 }
      );
    }

    await prisma.wishlistItem.create({
      data: {
        userId: user.id,
        productId: parsed.data.productId,
      },
    });
    return NextResponse.json({ wishlisted: true }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "تعذر تحديث المفضلة" },
      { status: 500 }
    );
  }
}
