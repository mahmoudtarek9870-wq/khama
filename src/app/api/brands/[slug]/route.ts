import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { queryCatalogProducts } from "@/lib/catalog";
import { roundMoney } from "@/lib/constants";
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
        { error: "البراند غير موجود أو غير نشط" },
        { status: 404 }
      );
    }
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

    const [products, reviewAgg] = await Promise.all([
      queryCatalogProducts({ vendorIdOnly: vendor.id }),
      prisma.review.aggregate({
        where: { product: { vendorId: vendor.id } },
        _avg: { rating: true },
        _count: { _all: true },
      }),
    ]);

    const averageRating =
      reviewAgg._count._all > 0 && reviewAgg._avg.rating !== null
        ? roundMoney(reviewAgg._avg.rating)
        : 0;

    return NextResponse.json(
      {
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
          reviewCount: reviewAgg._count._all,
        },
        products,
      },
      {
        headers: {
          "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
          Vary: "x-mersal-affinity, x-mersal-cart, x-mersal-session",
        },
      }
    );
  } catch {
    return NextResponse.json(
      { error: "تعذر تحميل صفحة البراند" },
      { status: 500 }
    );
  }
}
