import type { PrismaClient } from "@prisma/client";
import { buildBrandAssetUrl } from "../src/lib/garment-svg";

interface SeedOutfitDef {
  vendorSlug: string;
  slug: string;
  gender: "MEN" | "WOMEN" | "UNISEX";
  title: string;
  titleEn: string;
  description: string;
  descriptionEn: string;
  bundlePrice: number;
  productSlugs: string[];
  assetName: string;
  assetSubtitle: string;
  bg: string;
}

const DEMO_OUTFITS: SeedOutfitDef[] = [
  {
    vendorSlug: "cairo-street",
    slug: "downtown-winter-streetwear-look",
    gender: "UNISEX",
    title: "طقم ستريت وسط البلد الشتوي",
    titleEn: "Downtown Winter Streetwear Look",
    description:
      "إطلالة متكاملة لشارع القاهرة تجمع هودي وسط البلد الثقيل 420 GSM مع تيشيرت الزمالك البوكسي وبنطلون الكارجو ريب ستوب.",
    descriptionEn:
      "A complete Downtown Cairo streetwear fit pairing our 420 GSM hoodie with the boxy tee and ripstop utility cargo pants.",
    bundlePrice: 2590, // individual sum: 1250 + 650 + 1150 = 3050 (~15% off)
    productSlugs: [
      "wust-elbalad-heavy-hoodie",
      "zamalek-boxy-heavy-tee",
      "ripstop-utility-cargo-pants",
    ],
    assetName: "CAIRO STREET",
    assetSubtitle: "3 PIECES · DOWNTOWN FIT",
    bg: "#232328",
  },
  {
    vendorSlug: "cairo-street",
    slug: "zamalek-casual-weekend-look",
    gender: "MEN",
    title: "طقم الخروج الكاجوال — الزمالك",
    titleEn: "Zamalek Casual Weekend Fit",
    description:
      "تنسيق عملي مريح لعطلة نهاية الأسبوع يجمع سويت شيرت الغسلة الحجرية مع بنطلون الكارجو متعدد الجيوب.",
    descriptionEn:
      "An effortless weekend uniform combining the stone-washed oversized crewneck with multi-pocket ripstop cargo trousers.",
    bundlePrice: 1850, // individual sum: 980 + 1150 = 2130 (~13% off)
    productSlugs: [
      "stone-washed-crewneck",
      "ripstop-utility-cargo-pants",
    ],
    assetName: "CAIRO STREET",
    assetSubtitle: "2 PIECES · WEEKEND EDIT",
    bg: "#3F4146",
  },
  {
    vendorSlug: "nile-basics",
    slug: "nile-linen-cotton-everyday-set",
    gender: "UNISEX",
    title: "طقم نيل بيزكس اليومي من القطن والكتان",
    titleEn: "Nile Basics Linen & Cotton Set",
    description:
      "طبقات صباحية باردة ومريحة من القطن المصري والكتان الطبيعي: تيشيرت 240 GSM + قميص أوفرشيرت كتان + سويت بانتس واسع.",
    descriptionEn:
      "Breathable everyday layering crafted from Egyptian cotton and linen: 240 GSM tee, linen overshirt, and French terry sweatpants.",
    bundlePrice: 1790, // individual sum: 480 + 890 + 780 = 2150 (~17% off)
    productSlugs: [
      "egyptian-cotton-essential-tee",
      "nile-linen-overshirt",
      "french-terry-wide-sweatpants",
    ],
    assetName: "NILE BASICS",
    assetSubtitle: "3 PIECES · DAILY LAYERS",
    bg: "#2D3A30",
  },
  {
    vendorSlug: "setti-style",
    slug: "maadi-modest-linen-crepe-look",
    gender: "WOMEN",
    title: "إطلالة المعادي المحتشمة الكاملة",
    titleEn: "Maadi Modest Linen & Crepe Look",
    description:
      "تنسيق انسيابي راقٍ يجمع كيمونو الكتان بحزام الخصر مع الفستان البليسيه الكريب لإطلالة نهارية ومسائية متكاملة.",
    descriptionEn:
      "Fluid modest layering pairing the belted Maadi linen wrap kimono over our silky pleated crepe dress.",
    bundlePrice: 2450, // individual sum: 1380 + 1490 = 2870 (~15% off)
    productSlugs: [
      "maadi-linen-wrap-kimono",
      "pleated-crepe-modest-dress",
    ],
    assetName: "SETTI STYLE",
    assetSubtitle: "2 PIECES · MODEST LUXE",
    bg: "#5E3A2E",
  },
  {
    vendorSlug: "urban-denim",
    slug: "90s-double-denim-trucker-set",
    gender: "MEN",
    title: "طقم الدنيم المزدوج — تراكر 90s",
    titleEn: "90s Double Denim Trucker Set",
    description:
      "عودة لكلاسيكيات التسعينات بدينيم مصري ثقيل: جاكيت تراكر كروب مع بنطلون جينز وايد ليج 14 أونصة.",
    descriptionEn:
      "90s double denim revival pairing the cropped boxy trucker jacket with heavyweight 14oz wide-leg jeans.",
    bundlePrice: 2690, // individual sum: 1790 + 1350 = 3140 (~14% off)
    productSlugs: [
      "cropped-90s-denim-trucker-jacket",
      "baggy-wide-leg-14oz-jeans",
    ],
    assetName: "URBAN DENIM",
    assetSubtitle: "2 PIECES · 14 OZ DENIM",
    bg: "#24364E",
  },
  {
    vendorSlug: "setti-style",
    slug: "refined-workwear-blazer-dress-edit",
    gender: "WOMEN",
    title: "إطلالة العمل الراقية — بليزر وفستان",
    titleEn: "Refined Workwear Blazer & Dress Edit",
    description:
      "إطلالة رسمية عملية تجمع البليزر الحريمي الأوفرسايز المبطن بالقطن فوق الفستان البليسيه المحتشم بسعر باقة مخفّض.",
    descriptionEn:
      "Polished office layering combining the relaxed cotton-lined women's blazer with the pleated crepe modest dress.",
    bundlePrice: 2650, // individual sum: 1650 + 1490 = 3140 (~16% off)
    productSlugs: [
      "relaxed-tailored-women-blazer",
      "pleated-crepe-modest-dress",
    ],
    assetName: "SETTI STYLE",
    assetSubtitle: "2 PIECES · WORKWEAR EDIT",
    bg: "#4F4640",
  },
];

export async function seedOutfits(prisma: PrismaClient) {
  console.log("👗 Seeding 6 Shop-the-Look Outfits...");

  const vendorSlugs = Array.from(new Set(DEMO_OUTFITS.map((o) => o.vendorSlug)));
  const productSlugs = Array.from(
    new Set(DEMO_OUTFITS.flatMap((o) => o.productSlugs))
  );

  const [vendors, products] = await Promise.all([
    prisma.vendor.findMany({
      where: { slug: { in: vendorSlugs } },
      select: { id: true, slug: true },
    }),
    prisma.product.findMany({
      where: { slug: { in: productSlugs } },
      select: { id: true, slug: true, vendorId: true },
    }),
  ]);

  const vendorBySlug = new Map(vendors.map((v) => [v.slug, v]));
  const productBySlug = new Map(products.map((p) => [p.slug, p]));

  for (const def of DEMO_OUTFITS) {
    const vendor = vendorBySlug.get(def.vendorSlug);
    if (!vendor) continue;

    const matchedProducts = def.productSlugs
      .map((s) => productBySlug.get(s))
      .filter((p): p is NonNullable<typeof p> => Boolean(p && p.vendorId === vendor.id));

    if (matchedProducts.length < 2) continue;

    const imageUrl = buildBrandAssetUrl({
      kind: "lookbook",
      name: def.assetName,
      subtitle: def.assetSubtitle,
      bg: def.bg,
      fg: "#FAF8F5",
    });

    await prisma.outfit.upsert({
      where: { slug: def.slug },
      update: {
        gender: def.gender,
        title: def.title,
        titleEn: def.titleEn,
        description: def.description,
        descriptionEn: def.descriptionEn,
        imageUrl,
        bundlePrice: def.bundlePrice,
        isActive: true,
      },
      create: {
        vendorId: vendor.id,
        slug: def.slug,
        gender: def.gender,
        title: def.title,
        titleEn: def.titleEn,
        description: def.description,
        descriptionEn: def.descriptionEn,
        imageUrl,
        bundlePrice: def.bundlePrice,
        isActive: true,
        items: {
          create: matchedProducts.map((p, idx) => ({
            productId: p.id,
            sortOrder: idx,
          })),
        },
      },
    });
  }
}
