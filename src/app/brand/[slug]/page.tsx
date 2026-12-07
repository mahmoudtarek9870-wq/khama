import React, { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { queryCatalogProducts } from "@/lib/catalog";
import { queryPublicOutfits } from "@/lib/outfits";
import { roundMoney } from "@/lib/constants";
import { decodeRouteSlug, isSafeRouteSlug } from "@/lib/slugs";
import { BrandStoreClient } from "@/components/BrandStoreClient";

async function BrandLoader({ params }: { params: Promise<{ slug: string }> }) {
  await connection();
  const { slug: rawSlug } = await params;
  const slug = decodeRouteSlug(rawSlug);
  if (!isSafeRouteSlug(slug)) {
    notFound();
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
      bayesianRating: true,
      primaryStyleTag: true,
      styleTagsJson: true,
      priceTier: true,
    },
  });

  if (!vendor || vendor.status !== "APPROVED") {
    notFound();
  }

  const [products, outfits, reviewAgg] = await Promise.all([
    queryCatalogProducts({ vendorIdOnly: vendor.id }),
    queryPublicOutfits({ vendorId: vendor.id, includeUnavailable: false }),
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

  let styleTags: string[] = [vendor.primaryStyleTag];
  try {
    const parsed = JSON.parse(vendor.styleTagsJson);
    if (Array.isArray(parsed) && parsed.length > 0) {
      styleTags = parsed;
    }
  } catch {
    // fallback to primaryStyleTag
  }

  return (
    <BrandStoreClient
      brand={{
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
        primaryStyleTag: vendor.primaryStyleTag,
        styleTags,
        priceTier: vendor.priceTier,
      }}
      products={products}
      outfits={outfits}
    />
  );
}

export default function BrandPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
          <div className="h-72 rounded-3xl bg-stone-200 animate-pulse" />
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-5">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-96 rounded-2xl bg-stone-200 animate-pulse"
              />
            ))}
          </div>
        </div>
      }
    >
      <BrandLoader params={params} />
    </Suspense>
  );
}
