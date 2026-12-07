import { fileURLToPath } from "node:url";
import path from "node:path";
import type { PrismaClient } from "@prisma/client";
import { prisma } from "../src/lib/prisma";

export interface ProductionCategorySeed {
  slug: string;
  name: string;
  nameEn: string;
}

export const PRODUCTION_CATEGORIES: readonly ProductionCategorySeed[] = [
  { slug: "t-shirts", name: "تيشرت", nameEn: "T-Shirts" },
  { slug: "hoodies", name: "هودي", nameEn: "Hoodies" },
  { slug: "pants", name: "بنطلون", nameEn: "Pants" },
  { slug: "sweatshirts", name: "سويت شيرت", nameEn: "Sweatshirts" },
  { slug: "jackets", name: "جواكت وأوفرشيرت", nameEn: "Jackets & Overshirts" },
  { slug: "shirts", name: "قمصان", nameEn: "Shirts" },
  { slug: "sets", name: "أطقم كاملة", nameEn: "Sets & Tracksuits" },
  { slug: "shorts", name: "شورتات", nameEn: "Shorts" },
  { slug: "accessories", name: "إكسسوارات", nameEn: "Accessories" },
];

/**
 * Idempotently upserts the core bilingual production categories by unique slug.
 * Never deletes existing categories or inserts demo products/vendors.
 */
export async function seedProductionCategories(client: PrismaClient) {
  const results = [];
  for (const cat of PRODUCTION_CATEGORIES) {
    const upserted = await client.category.upsert({
      where: { slug: cat.slug },
      update: {
        name: cat.name,
        nameEn: cat.nameEn,
        parentId: null,
      },
      create: {
        slug: cat.slug,
        name: cat.name,
        nameEn: cat.nameEn,
        parentId: null,
      },
      select: {
        id: true,
        slug: true,
        name: true,
        nameEn: true,
      },
    });
    results.push(upserted);
  }
  return results;
}

async function main() {
  try {
    const categories = await seedProductionCategories(prisma);
    console.log(`Upserted ${categories.length} production categories:`);
    for (const c of categories) {
      console.log(` - ${c.slug} (${c.name} | ${c.nameEn ?? ""})`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

const isDirectExecution =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  main().catch((err) => {
    console.error("Failed to seed production categories:", err);
    process.exit(1);
  });
}
