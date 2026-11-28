import React, { Suspense } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BadgeCheck,
  Sparkles,
  Store,
  Truck,
  ShieldCheck,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { queryCatalogProducts } from "@/lib/catalog";
import { formatEGP } from "@/lib/constants";
import { ProductCard } from "@/components/ProductCard";

const QUICK_CATEGORIES = [
  {
    slug: "men",
    title: "رجالي",
    subtitle: "قصّات عصرية وخامات متينة",
    accent: "bg-[#1E293B] text-white",
  },
  {
    slug: "women",
    title: "حريمي",
    subtitle: "أزياء محتشمة وانسيابية راقية",
    accent: "bg-[#5E3A2E] text-white",
  },
  {
    slug: "streetwear",
    title: "ستريت وير",
    subtitle: "أوفرسايز 420 جم وكارجو عملي",
    accent: "bg-[#141414] text-white",
  },
  {
    slug: "basics",
    title: "بيزكس",
    subtitle: "قطن مصري 100% يومي",
    accent: "bg-[#2D3A30] text-white",
  },
];

async function HomeDynamicSections() {
  const [brands, latestDrops] = await Promise.all([
    prisma.vendor.findMany({
      where: { status: "APPROVED" },
      orderBy: { createdAt: "asc" },
      include: {
        _count: { select: { products: { where: { isActive: true } } } },
      },
    }),
    queryCatalogProducts({ sort: "newest", limit: 8 }),
  ]);

  return (
    <>
      {/* Featured Local Brands Strip */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 mt-14">
        <div className="flex items-end justify-between gap-4 mb-6">
          <div>
            <span className="text-xs font-bold text-[#A45A45] tracking-wide">
              صُنع بأيادٍ مصرية
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold mt-1">
              براندات مصرية مختارة
            </h2>
          </div>
          <Link
            href="/shop"
            className="text-sm font-bold text-[#141414] hover:text-[#A45A45] inline-flex items-center gap-1"
          >
            <span>عرض كل المنتجات</span>
            <ArrowLeft className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {brands.map((brand) => (
            <Link
              key={brand.id}
              href={`/brand/${brand.slug}`}
              className="group bg-white rounded-2xl border border-[#E6E0D6] p-5 hover:border-[#141414] hover:shadow-md transition flex flex-col justify-between gap-4"
            >
              <div className="flex items-start gap-3.5">
                <img
                  src={brand.logoUrl}
                  alt={brand.storeName}
                  className="w-14 h-14 rounded-xl object-cover border border-stone-200 shrink-0"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-extrabold text-base text-[#141414] group-hover:text-[#A45A45] transition truncate">
                      {brand.storeName}
                    </h3>
                    {brand.isVerified && (
                      <BadgeCheck className="w-4 h-4 text-[#A45A45] shrink-0" />
                    )}
                  </div>
                  <p className="text-xs text-stone-500 mt-0.5">
                    {brand._count.products} قطع متوفرة
                  </p>
                </div>
              </div>

              <p className="text-xs text-stone-600 line-clamp-2 leading-relaxed">
                {brand.bio}
              </p>

              <div className="pt-3 border-t border-stone-100 flex items-center justify-between text-[11px] font-semibold">
                <span className="text-emerald-800">
                  {brand.freeShippingThreshold
                    ? `شحن مجاني فوق ${formatEGP(brand.freeShippingThreshold)}`
                    : "شحن موحد للمحافظات"}
                </span>
                <span className="text-[#141414] group-hover:translate-x-[-3px] transition-transform">
                  زيارة المتجر ←
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Latest Drops Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 mt-16">
        <div className="flex items-end justify-between gap-4 mb-6">
          <div>
            <span className="text-xs font-bold text-[#A45A45]">
              وصل حديثاً · NEW DROPS
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold mt-1">
              أحدث إصدارات البراندات
            </h2>
          </div>
          <Link
            href="/shop?sort=newest"
            className="text-sm font-bold text-[#141414] hover:text-[#A45A45] inline-flex items-center gap-1"
          >
            <span>اكتشف الكل</span>
            <ArrowLeft className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {latestDrops.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>
    </>
  );
}

function HomeSectionsFallback() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 mt-14 space-y-12">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-44 rounded-2xl bg-stone-200/70 animate-pulse"
          />
        ))}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {Array.from({ length: 8 }).map((_, i) => (
          <div
            key={i}
            className="h-96 rounded-2xl bg-stone-200/70 animate-pulse"
          />
        ))}
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <div className="pb-6">
      {/* Editorial Hero Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 sm:pt-10">
        <div className="relative rounded-3xl overflow-hidden bg-[#141414] text-[#FAF8F5] border border-stone-800">
          <div className="grid grid-cols-1 lg:grid-cols-12 items-center">
            <div className="lg:col-span-7 p-8 sm:p-12 lg:p-16 space-y-6">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 text-xs font-bold tracking-wide text-[#E7D8C3]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>موسم القاهرة ٢٠٢٦ · براندات محلية ١٠٠٪</span>
              </div>

              <h1 className="text-3xl sm:text-5xl lg:text-[52px] font-extrabold leading-[1.2]">
                خامة مصرية أصلية.
                <br />
                <span className="text-[#D99B52]">براندات تصنع الفارق.</span>
              </h1>

              <p className="text-sm sm:text-base text-stone-300 leading-relaxed max-w-xl">
                منصة <strong className="text-white">خامة | KHAMA</strong> تجمع
                أبرز براندات الأزياء والستريت وير المصرية الصاعدة في تجربة تسوق
                واحدة — أقطان ثقيلة، دنيم متين، وسياسة استبدال واضحة مباشرة من
                البراند.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  href="/shop"
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-[#FAF8F5] text-[#141414] font-extrabold text-sm hover:bg-[#E7D8C3] transition"
                >
                  <span>تسوق أحدث الإصدارات</span>
                  <ArrowLeft className="w-4 h-4" />
                </Link>
                <Link
                  href="/sell-with-us"
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full border border-stone-600 text-[#FAF8F5] font-bold text-sm hover:border-white hover:bg-white/5 transition"
                >
                  <Store className="w-4 h-4" />
                  <span>انضم كبراند مصري</span>
                </Link>
              </div>

              <div className="grid grid-cols-3 gap-4 pt-6 border-t border-stone-800 max-w-lg text-xs">
                <div className="flex items-center gap-2 text-stone-300">
                  <Truck className="w-4 h-4 text-[#D99B52] shrink-0" />
                  <span>توصيل لجميع محافظات مصر</span>
                </div>
                <div className="flex items-center gap-2 text-stone-300">
                  <ShieldCheck className="w-4 h-4 text-[#D99B52] shrink-0" />
                  <span>دفع عند الاستلام أو إنستاباي</span>
                </div>
                <div className="flex items-center gap-2 text-stone-300">
                  <BadgeCheck className="w-4 h-4 text-[#D99B52] shrink-0" />
                  <span>خامات مفحوصة ومعتمدة</span>
                </div>
              </div>
            </div>

            {/* Hero Editorial Visual Mosaic */}
            <div className="lg:col-span-5 p-6 sm:p-10 lg:pl-12 grid grid-cols-2 gap-4 bg-gradient-to-br from-stone-900 to-[#141414]">
              <div className="space-y-4">
                <div className="rounded-2xl overflow-hidden bg-[#F2EEE8] aspect-[4/5] border border-stone-700/60 shadow-xl">
                  <img
                    src="/api/garment-svg?type=hoodie&color=%2318181B&brand=CAIRO%20STREET&badge=420%20GSM"
                    alt="هودي وسط البلد"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="rounded-xl bg-stone-800/80 p-3 text-xs">
                  <span className="text-[#D99B52] font-bold block">
                    كود خصم المنصة
                  </span>
                  <span className="text-white font-extrabold tracking-wider">
                    KHAMA10 — خصم ١٠٪
                  </span>
                </div>
              </div>
              <div className="space-y-4 pt-6">
                <div className="rounded-2xl overflow-hidden bg-[#F2EEE8] aspect-[4/5] border border-stone-700/60 shadow-xl">
                  <img
                    src="/api/garment-svg?type=abaya&color=%2355685A&brand=SETTI%20STYLE&badge=MODEST%20LUXE"
                    alt="كيمونو كتان المعادي"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="rounded-2xl overflow-hidden bg-[#F2EEE8] aspect-[4/3] border border-stone-700/60 shadow-xl">
                  <img
                    src="/api/garment-svg?type=jacket&color=%233F5E82&brand=URBAN%20DENIM&badge=14%20OZ"
                    alt="جاكيت دنيم"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Category Quick Cards */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 mt-12">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {QUICK_CATEGORIES.map((cat) => (
            <Link
              key={cat.slug}
              href={`/shop?category=${cat.slug}`}
              className={`group rounded-2xl p-6 ${cat.accent} flex flex-col justify-between min-h-[132px] hover:scale-[1.01] transition-transform shadow-sm`}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-extrabold">{cat.title}</h3>
                <ArrowLeft className="w-4 h-4 opacity-70 group-hover:translate-x-[-4px] transition-transform" />
              </div>
              <p className="text-xs opacity-85 mt-4">{cat.subtitle}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* Featured Brands & Latest Drops */}
      <Suspense fallback={<HomeSectionsFallback />}>
        <HomeDynamicSections />
      </Suspense>

      {/* Sell With Us CTA Banner */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 mt-20">
        <div className="rounded-3xl bg-[#F2EEE8] border border-[#E6E0D6] p-8 sm:p-12 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <span className="inline-block px-3 py-1 rounded-full bg-[#A45A45]/10 text-[#A45A45] text-xs font-bold">
              للبراندات المصرية الصاعدة
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#141414]">
              عندك براند ملابس محلي؟ اعرض كوليكشنك على خامة
            </h2>
            <p className="text-sm text-stone-600 leading-relaxed">
              نوفر لك واجهة متجر مستقلة، لوحة تحكم كاملة لإدارة المخزون
              والمقاسات والطلبات، وتحصيل آمن بدون تعقيدات تقنية.
            </p>
          </div>
          <Link
            href="/sell-with-us"
            className="shrink-0 inline-flex items-center gap-2 px-7 py-4 rounded-full bg-[#141414] text-white font-extrabold text-sm hover:bg-[#A45A45] transition"
          >
            <Store className="w-4 h-4" />
            <span>سجّل براندك الآن</span>
          </Link>
        </div>
      </section>
    </div>
  );
}
