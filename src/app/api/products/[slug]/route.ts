import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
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
        { error: "المنتج غير موجود" },
        { status: 404 }
      );
    }
    const product = await prisma.product.findUnique({
      where: { slug },
      include: {
        category: {
          select: { id: true, name: true, nameEn: true, slug: true },
        },
        vendor: {
          select: {
            id: true,
            storeName: true,
            storeNameEn: true,
            slug: true,
            logoUrl: true,
            bio: true,
            bioEn: true,
            returnPolicy: true,
            returnPolicyEn: true,
            freeShippingThreshold: true,
            isVerified: true,
            status: true,
          },
        },
        variants: true,
        images: { orderBy: { sortOrder: "asc" } },
        reviews: {
          orderBy: { createdAt: "desc" },
          include: {
            customer: { select: { id: true, name: true } },
          },
        },
      },
    });

    if (!product || !product.isActive || product.vendor.status !== "APPROVED") {
      return NextResponse.json(
        { error: "المنتج غير موجود" },
        { status: 404 }
      );
    }

    const { status: _vendorStatus, ...publicVendor } = product.vendor;
    void _vendorStatus;

    // Compute brand rating across all its reviews
    const brandReviewAgg = await prisma.review.aggregate({
      where: { product: { vendorId: product.vendorId } },
      _avg: { rating: true },
      _count: { _all: true },
    });
    const brandAverageRating =
      brandReviewAgg._count._all > 0 && brandReviewAgg._avg.rating !== null
        ? roundMoney(brandReviewAgg._avg.rating)
        : 0;

    const totalReviews = product.reviews.length;
    const averageRating =
      totalReviews > 0
        ? roundMoney(
            product.reviews.reduce((s, r) => s + r.rating, 0) / totalReviews
          )
        : 0;

    const runsSmallCount = product.reviews.filter(
      (r) => r.fitFeedback === "RUNS_SMALL"
    ).length;
    const trueToSizeCount = product.reviews.filter(
      (r) => r.fitFeedback === "TRUE_TO_SIZE"
    ).length;
    const runsLargeCount = product.reviews.filter(
      (r) => r.fitFeedback === "RUNS_LARGE"
    ).length;

    const fitSummary = {
      total: totalReviews,
      runsSmallPct:
        totalReviews > 0 ? Math.round((runsSmallCount / totalReviews) * 100) : 0,
      trueToSizePct:
        totalReviews > 0 ? Math.round((trueToSizeCount / totalReviews) * 100) : 0,
      runsLargePct:
        totalReviews > 0 ? Math.round((runsLargeCount / totalReviews) * 100) : 0,
    };

    return NextResponse.json(
      {
        product: {
          ...product,
          vendor: publicVendor,
          averageRating,
          reviewCount: totalReviews,
          fitSummary,
          brandStats: {
            averageRating: brandAverageRating,
            reviewCount: brandReviewAgg._count._all,
          },
        },
      },
      {
        headers: {
          "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
        },
      }
    );
  } catch {
    return NextResponse.json(
      { error: "حدث خطأ أثناء تحميل تفاصيل المنتج" },
      { status: 500 }
    );
  }
}
