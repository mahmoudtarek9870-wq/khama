import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { roundMoney } from "@/lib/constants";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const product = await prisma.product.findUnique({
      where: { slug },
      include: {
        category: true,
        vendor: true,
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

    if (!product) {
      return NextResponse.json(
        { error: "المنتج غير موجود" },
        { status: 404 }
      );
    }

    // Compute brand rating across all its reviews
    const brandReviews = await prisma.review.findMany({
      where: { product: { vendorId: product.vendorId } },
      select: { rating: true },
    });
    const brandAverageRating =
      brandReviews.length > 0
        ? roundMoney(
            brandReviews.reduce((s, r) => s + r.rating, 0) / brandReviews.length
          )
        : 4.8;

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

    return NextResponse.json({
      product: {
        ...product,
        averageRating,
        reviewCount: totalReviews,
        fitSummary,
        brandStats: {
          averageRating: brandAverageRating,
          reviewCount: brandReviews.length,
        },
      },
    });
  } catch {
    return NextResponse.json(
      { error: "حدث خطأ أثناء تحميل تفاصيل المنتج" },
      { status: 500 }
    );
  }
}
