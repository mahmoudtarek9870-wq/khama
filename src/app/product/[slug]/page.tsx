import React, { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { roundMoney } from "@/lib/constants";
import {
  ProductDetailClient,
  type ProductDetailData,
} from "@/components/ProductDetailClient";
import { normalizeProductGender } from "@/lib/gender";
import { decodeRouteSlug, isSafeRouteSlug } from "@/lib/slugs";

async function ProductLoader({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  await connection();
  const { slug: rawSlug } = await params;
  const slug = decodeRouteSlug(rawSlug);
  if (!isSafeRouteSlug(slug)) {
    notFound();
  }

  const product = await prisma.product.findUnique({
    where: { slug },
    include: {
      category: { select: { id: true, name: true, nameEn: true, slug: true } },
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

  if (!product) {
    notFound();
  }

  const brandReviewStats = await prisma.review.aggregate({
    where: { product: { vendorId: product.vendorId } },
    _avg: { rating: true },
    _count: { _all: true },
  });

  const brandAverageRating =
    brandReviewStats._count._all > 0 && brandReviewStats._avg.rating !== null
      ? roundMoney(brandReviewStats._avg.rating)
      : 0;

  const totalReviews = product.reviews.length;
  const averageRating =
    totalReviews > 0
      ? roundMoney(
          product.reviews.reduce((s, r) => s + r.rating, 0) / totalReviews
        )
      : 0;

  const runsSmall = product.reviews.filter(
    (r) => r.fitFeedback === "RUNS_SMALL"
  ).length;
  const trueToSize = product.reviews.filter(
    (r) => r.fitFeedback === "TRUE_TO_SIZE"
  ).length;
  const runsLarge = product.reviews.filter(
    (r) => r.fitFeedback === "RUNS_LARGE"
  ).length;

  const dto: ProductDetailData = {
    id: product.id,
    title: product.title,
    titleEn: product.titleEn,
    slug: product.slug,
    gender: normalizeProductGender(product.gender),
    description: product.description,
    descriptionEn: product.descriptionEn,
    basePrice: product.basePrice,
    sizeChartJson: product.sizeChartJson,
    category: product.category,
    vendor: product.vendor,
    variants: product.variants,
    images: product.images,
    reviews: product.reviews.map((r) => ({
      id: r.id,
      rating: r.rating,
      fitFeedback: r.fitFeedback,
      comment: r.comment,
      createdAt: r.createdAt.toISOString(),
      customer: r.customer,
    })),
    averageRating,
    reviewCount: totalReviews,
    fitSummary: {
      total: totalReviews,
      runsSmallPct:
        totalReviews > 0 ? Math.round((runsSmall / totalReviews) * 100) : 0,
      trueToSizePct:
        totalReviews > 0 ? Math.round((trueToSize / totalReviews) * 100) : 0,
      runsLargePct:
        totalReviews > 0 ? Math.round((runsLarge / totalReviews) * 100) : 0,
    },
    brandStats: {
      averageRating: brandAverageRating,
      reviewCount: brandReviewStats._count._all,
    },
  };

  return <ProductDetailClient initialProduct={dto} />;
}

export default function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-6 aspect-[4/5] rounded-3xl bg-stone-200 animate-pulse" />
          <div className="lg:col-span-6 space-y-4">
            <div className="h-8 w-40 rounded-full bg-stone-200 animate-pulse" />
            <div className="h-12 w-full rounded-xl bg-stone-200 animate-pulse" />
            <div className="h-40 w-full rounded-2xl bg-stone-200 animate-pulse" />
          </div>
        </div>
      }
    >
      <ProductLoader params={params} />
    </Suspense>
  );
}
