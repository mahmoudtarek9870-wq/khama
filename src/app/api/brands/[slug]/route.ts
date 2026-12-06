import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { queryCatalogProducts } from "@/lib/catalog";
import { roundMoney } from "@/lib/constants";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const vendor = await prisma.vendor.findUnique({
      where: { slug },
      select: {
        id: true,
        storeName: true,
        storeNameEn: true,
        slug: true,
        logoUrl: true,
        coverUrl: true,
        bio: true,
        bioEn: true,
        returnPolicy: true,
        returnPolicyEn: true,
        socialHandle: true,
        freeShippingThreshold: true,
        status: true,
        isVerified: true,
      },
    });

    if (!vendor || vendor.status !== "APPROVED") {
      return NextResponse.json(
        { error: "البراند غير موجود أو غير نشط" },
        { status: 404 }
      );
    }

    const products = await queryCatalogProducts({ vendorIdOnly: vendor.id });
    const reviews = await prisma.review.findMany({
      where: { product: { vendorId: vendor.id } },
      select: { rating: true },
    });

    const averageRating =
      reviews.length > 0
        ? roundMoney(
            reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
          )
        : 4.8;

    return NextResponse.json({
      brand: {
        id: vendor.id,
        storeName: vendor.storeName,
        storeNameEn: vendor.storeNameEn,
        slug: vendor.slug,
        logoUrl: vendor.logoUrl,
        coverUrl: vendor.coverUrl,
        bio: vendor.bio,
        bioEn: vendor.bioEn,
        returnPolicy: vendor.returnPolicy,
        returnPolicyEn: vendor.returnPolicyEn,
        socialHandle: vendor.socialHandle,
        freeShippingThreshold: vendor.freeShippingThreshold,
        isVerified: vendor.isVerified,
        averageRating,
        reviewCount: reviews.length,
      },
      products,
    });
  } catch {
    return NextResponse.json(
      { error: "تعذر تحميل صفحة البراند" },
      { status: 500 }
    );
  }
}
