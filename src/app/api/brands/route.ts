import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { roundMoney } from "@/lib/constants";

export async function GET() {
  try {
    const vendors = await prisma.vendor.findMany({
      where: { status: "APPROVED" },
      include: {
        products: {
          where: { isActive: true },
          include: {
            reviews: { select: { rating: true } },
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    const brands = vendors.map((v) => {
      const ratings = v.products.flatMap((p) => p.reviews.map((r) => r.rating));
      const averageRating =
        ratings.length > 0
          ? roundMoney(ratings.reduce((a, b) => a + b, 0) / ratings.length)
          : 4.8;

      return {
        id: v.id,
        storeName: v.storeName,
        slug: v.slug,
        logoUrl: v.logoUrl,
        coverUrl: v.coverUrl,
        bio: v.bio,
        returnPolicy: v.returnPolicy,
        freeShippingThreshold: v.freeShippingThreshold,
        isVerified: v.isVerified,
        productCount: v.products.length,
        averageRating,
        reviewCount: ratings.length,
      };
    });

    return NextResponse.json({ brands });
  } catch {
    return NextResponse.json(
      { error: "تعذر تحميل قائمة البراندات" },
      { status: 500 }
    );
  }
}
