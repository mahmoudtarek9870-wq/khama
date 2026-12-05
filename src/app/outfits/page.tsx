import React, { Suspense } from "react";
import { connection } from "next/server";
import { queryPublicOutfits } from "@/lib/outfits";
import { resolveServerGenderPreference } from "@/lib/gender-server";
import { OutfitsCatalogClient } from "@/components/OutfitsCatalogClient";

async function OutfitsLoader({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const sp = await searchParams;
  const [{ gender: initialGender, hasExplicitUrlParam }, outfits] =
    await Promise.all([
      resolveServerGenderPreference(sp),
      queryPublicOutfits({ includeUnavailable: true }),
    ]);
  return (
    <OutfitsCatalogClient
      outfits={outfits}
      initialGender={initialGender}
      hasExplicitUrlGender={hasExplicitUrlParam}
    />
  );
}

export default function OutfitsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense
      fallback={
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
          <div className="h-36 rounded-3xl bg-stone-200 animate-pulse" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="aspect-[4/5] rounded-2xl bg-stone-200 animate-pulse"
              />
            ))}
          </div>
        </div>
      }
    >
      <OutfitsLoader searchParams={searchParams} />
    </Suspense>
  );
}
