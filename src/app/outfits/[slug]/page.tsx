import React, { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { queryPublicOutfitBySlug } from "@/lib/outfits";
import { decodeRouteSlug, isSafeRouteSlug } from "@/lib/slugs";
import { OutfitDetailClient } from "@/components/OutfitDetailClient";

async function OutfitDetailLoader({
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

  const outfit = await queryPublicOutfitBySlug(slug);
  if (!outfit) {
    notFound();
  }

  return <OutfitDetailClient initialOutfit={outfit} />;
}

export default function OutfitDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 aspect-[4/5] rounded-3xl bg-stone-200 animate-pulse" />
          <div className="lg:col-span-7 space-y-4">
            <div className="h-12 w-2/3 rounded-2xl bg-stone-200 animate-pulse" />
            <div className="h-44 rounded-2xl bg-stone-200 animate-pulse" />
            <div className="h-44 rounded-2xl bg-stone-200 animate-pulse" />
          </div>
        </div>
      }
    >
      <OutfitDetailLoader params={params} />
    </Suspense>
  );
}
