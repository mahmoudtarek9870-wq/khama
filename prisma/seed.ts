import {
  CourierName,
  DiscountType,
  FitFeedback,
  LedgerEntryType,
  LedgerStatus,
  OrderStatus,
  PaymentMethod,
  PaymentScope,
  PaymentStatus,
  PaymentVerificationStatus,
  PrismaClient,
  ProductSize,
  UserRole,
  VendorOrderStatus,
  VendorStatus,
} from "@prisma/client";
import { hashPassword } from "../src/lib/auth";
import {
  buildBrandAssetUrl,
  buildGarmentImageUrl,
  type GarmentType,
} from "../src/lib/garment-svg";
import { seedExtraStoresAndProducts } from "./seed-extra-stores";
import { seedEnglishTranslations } from "./seed-en-translations";
import { seedStoreRankingSignals } from "./seed-ranking-signals";
import { seedOutfits } from "./seed-outfits";

const prisma = new PrismaClient();

const STREETWEAR_CHART = JSON.stringify({
  unit: "سم",
  headers: ["المقاس", "عرض الصدر", "الطول الكلي", "عرض الكتف"],
  rows: [
    ["S", "116", "70", "54"],
    ["M", "122", "73", "56"],
    ["L", "128", "76", "58"],
    ["XL", "134", "79", "60"],
    ["XXL", "140", "82", "62"],
  ],
});

const BASICS_CHART = JSON.stringify({
  unit: "سم",
  headers: ["المقاس", "عرض الصدر", "الطول", "الكم"],
  rows: [
    ["XS", "98", "66", "21"],
    ["S", "104", "68", "22"],
    ["M", "110", "71", "23"],
    ["L", "116", "74", "24"],
    ["XL", "122", "76", "25"],
  ],
});

const WOMEN_CHART = JSON.stringify({
  unit: "سم",
  headers: ["المقاس", "محيط الصدر", "محيط الخصر", "الطول"],
  rows: [
    ["XS", "92", "74", "134"],
    ["S", "98", "80", "137"],
    ["M", "104", "86", "140"],
    ["L", "112", "94", "142"],
    ["XL", "120", "102", "144"],
  ],
});

const DENIM_CHART = JSON.stringify({
  unit: "سم",
  headers: ["المقاس", "محيط الخصر", "محيط الأرداف", "طول الرجل"],
  rows: [
    ["S", "76", "102", "103"],
    ["M", "82", "108", "105"],
    ["L", "88", "114", "107"],
    ["XL", "94", "120", "108"],
    ["XXL", "100", "126", "109"],
  ],
});

async function main() {
  console.log("🧹 Cleaning existing KHAMA data...");
  await prisma.phoneOtp.deleteMany();
  await prisma.authToken.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.storeMetricEvent.deleteMany();
  await prisma.vendorLedgerEntry.deleteMany();
  await prisma.vendorPayout.deleteMany();
  await prisma.wishlistItem.deleteMany();
  await prisma.returnRequest.deleteMany();
  await prisma.review.deleteMany();
  await prisma.orderItem.deleteMany();
  await prisma.vendorOrder.deleteMany();
  await prisma.order.deleteMany();
  await prisma.promoCode.deleteMany();
  await prisma.outfitItem.deleteMany();
  await prisma.outfit.deleteMany();
  await prisma.productImage.deleteMany();
  await prisma.productVariant.deleteMany();
  await prisma.product.deleteMany();
  await prisma.category.deleteMany();
  await prisma.vendor.deleteMany();
  await prisma.user.deleteMany();

  const defaultPass = hashPassword("khama123");
  const verifiedNow = new Date();

  console.log("👤 Seeding Users...");
  const [
    customerSara,
    customerYoussef,
    ,
    cairoUser,
    nileUser,
    settiUser,
    urbanUser,
    deltaUser,
  ] = await Promise.all([
    prisma.user.create({
      data: {
        name: "سارة المنصور",
        email: "customer@khama.eg",
        phone: "01012345678",
        passwordHash: defaultPass,
        role: UserRole.CUSTOMER,
        phoneVerifiedAt: verifiedNow,
        emailVerifiedAt: verifiedNow,
      },
    }),
    prisma.user.create({
      data: {
        name: "يوسف طارق",
        email: "youssef@khama.eg",
        phone: "01123456789",
        passwordHash: defaultPass,
        role: UserRole.CUSTOMER,
        phoneVerifiedAt: verifiedNow,
        emailVerifiedAt: verifiedNow,
      },
    }),
    prisma.user.create({
      data: {
        name: "إدارة خامة",
        email: "admin@khama.eg",
        phone: "01000000001",
        passwordHash: defaultPass,
        role: UserRole.ADMIN,
        phoneVerifiedAt: verifiedNow,
        emailVerifiedAt: verifiedNow,
      },
    }),
    prisma.user.create({
      data: {
        name: "عمر خالد — كايرو ستريت",
        email: "cairo-street@khama.eg",
        phone: "01091112233",
        passwordHash: defaultPass,
        role: UserRole.VENDOR,
        phoneVerifiedAt: verifiedNow,
        emailVerifiedAt: verifiedNow,
      },
    }),
    prisma.user.create({
      data: {
        name: "أحمد نيل — نيل بيزكس",
        email: "nile-basics@khama.eg",
        phone: "01092223344",
        passwordHash: defaultPass,
        role: UserRole.VENDOR,
        phoneVerifiedAt: verifiedNow,
        emailVerifiedAt: verifiedNow,
      },
    }),
    prisma.user.create({
      data: {
        name: "ندى الشافعي — سِتّي ستايل",
        email: "setti-style@khama.eg",
        phone: "01093334455",
        passwordHash: defaultPass,
        role: UserRole.VENDOR,
        phoneVerifiedAt: verifiedNow,
        emailVerifiedAt: verifiedNow,
      },
    }),
    prisma.user.create({
      data: {
        name: "كريم راضي — أوربان دنيم",
        email: "urban-denim@khama.eg",
        phone: "01094445566",
        passwordHash: defaultPass,
        role: UserRole.VENDOR,
        phoneVerifiedAt: verifiedNow,
        emailVerifiedAt: verifiedNow,
      },
    }),
    prisma.user.create({
      data: {
        name: "مريم حسن — دلتا لووم",
        email: "delta-loom@khama.eg",
        phone: "01095556677",
        passwordHash: defaultPass,
        role: UserRole.VENDOR,
        phoneVerifiedAt: verifiedNow,
        emailVerifiedAt: verifiedNow,
      },
    }),
    prisma.user.create({
      data: {
        name: "حساب التجربة الشامل (مالك المنصة)",
        email: "owner@khama.eg",
        phone: "01088888888",
        passwordHash: hashPassword("Owner1234"),
        role: UserRole.ADMIN,
        sandboxVendorSlug: "cairo-street",
        phoneVerifiedAt: verifiedNow,
        emailVerifiedAt: verifiedNow,
      },
    }),
    prisma.user.create({
      data: {
        name: "كريم محمود",
        email: "user@khama.eg",
        phone: "01077777777",
        passwordHash: hashPassword("User1234"),
        role: UserRole.CUSTOMER,
        phoneVerifiedAt: verifiedNow,
        emailVerifiedAt: verifiedNow,
      },
    }),
  ]);

  console.log("🏷️ Seeding Vendors (4 Approved + 1 Pending)...");
  const cairoStreet = await prisma.vendor.create({
    data: {
      userId: cairoUser.id,
      storeName: "كايرو ستريت",
      slug: "cairo-street",
      logoUrl: buildBrandAssetUrl({
        kind: "logo",
        name: "CAIRO ST",
        bg: "#141414",
        fg: "#FAF8F5",
      }),
      coverUrl: buildBrandAssetUrl({
        kind: "cover",
        name: "كايرو ستريت | CAIRO STREET",
        subtitle: "OVERSIZED EGYPTIAN STREETWEAR — EST. 2023",
        bg: "#18181B",
        fg: "#F5EFE6",
      }),
      bio: "براند ستريت وير مصري متولد في وسط البلد. نعتمد على خامات قطن ثقيلة 420 GSM وتصميمات أوفرسايز عملية تعكس روح شوارع القاهرة العصرية.",
      returnPolicy: "استبدال أو استرجاع مجاني خلال 14 يوم من الاستلام بشرط وجود التاج الأصلي وعدم الاستخدام.",
      socialHandle: "@cairostreet.eg",
      founderName: "عمر خالد",
      pickupGovernorate: "Cairo",
      governorate: "Cairo",
      targetAudience: "UNISEX",
      acceptedTermsAt: verifiedNow,
      pickupAddress: "14 شارع قصر النيل، الدور الثاني، وسط البلد، القاهرة",
      warehousePhone: "01091112233",
      payoutMethod: "INSTAPAY",
      payoutAccountName: "عمر خالد محمد",
      payoutDestination: "cairostreet@instapay",
      kycStatus: "VERIFIED",
      kycSubmittedAt: verifiedNow,
      kycReviewedAt: verifiedNow,
      commissionRate: 10.0,
      freeShippingThreshold: 1500,
      status: VendorStatus.APPROVED,
      isVerified: true,
    },
  });

  const nileBasics = await prisma.vendor.create({
    data: {
      userId: nileUser.id,
      storeName: "نيل بيزكس",
      slug: "nile-basics",
      logoUrl: buildBrandAssetUrl({
        kind: "logo",
        name: "NILE",
        bg: "#2D3A30",
        fg: "#F6F4EF",
      }),
      coverUrl: buildBrandAssetUrl({
        kind: "cover",
        name: "نيل بيزكس | NILE BASICS",
        subtitle: "100% HEAVYWEIGHT EGYPTIAN COTTON ESSENTIALS",
        bg: "#2D3A30",
        fg: "#FAF8F5",
      }),
      bio: "قطع أساسية يومية من أجود أقطان المحلة والمنصورة طويل التيلة، بقصّات مينيمال مريحة وثبات لوني يدوم لسنوات.",
      returnPolicy: "استبدال فوري للمقاسات خلال 14 يوم أو استرداد كامل خلال 7 أيام من تاريخ التوصيل.",
      socialHandle: "@nilebasics.eg",
      founderName: "أحمد نيل",
      pickupGovernorate: "Cairo",
      governorate: "Cairo",
      targetAudience: "MEN",
      acceptedTermsAt: verifiedNow,
      pickupAddress: "28 شارع 9، بجوار مترو المعادي، القاهرة",
      warehousePhone: "01092223344",
      payoutMethod: "INSTAPAY",
      payoutAccountName: "أحمد عبد الرحمن نيل",
      payoutDestination: "nilebasics@instapay",
      kycStatus: "VERIFIED",
      kycSubmittedAt: verifiedNow,
      kycReviewedAt: verifiedNow,
      commissionRate: 10.0,
      freeShippingThreshold: 1200,
      status: VendorStatus.APPROVED,
      isVerified: true,
    },
  });

  const settiStyle = await prisma.vendor.create({
    data: {
      userId: settiUser.id,
      storeName: "سِتّي ستايل",
      slug: "setti-style",
      logoUrl: buildBrandAssetUrl({
        kind: "logo",
        name: "SETTI",
        bg: "#5E3A2E",
        fg: "#FAF6F2",
      }),
      coverUrl: buildBrandAssetUrl({
        kind: "cover",
        name: "سِتّي ستايل | SETTI STYLE",
        subtitle: "MODERN MODEST WEAR — DESIGNED IN CAIRO",
        bg: "#5E3A2E",
        fg: "#FAF6F2",
      }),
      bio: "أزياء حريمي محتشمة ومعاصرة تمزج بين الانسيابية والقصّات الراقية من أقمشة الكتان المصري والكريب الفاخر.",
      returnPolicy: "إمكانية الاستبدال أو الاسترجاع خلال 14 يوم على جميع العبايات والفساتين والملابس الجاهزة.",
      socialHandle: "@settistyle.eg",
      founderName: "ندى الشافعي",
      pickupGovernorate: "Giza",
      governorate: "Giza",
      targetAudience: "WOMEN",
      acceptedTermsAt: verifiedNow,
      pickupAddress: "9 شارع التحرير، الدقي، الجيزة",
      warehousePhone: "01093334455",
      payoutMethod: "MOBILE_WALLET",
      payoutAccountName: "ندى محمود الشافعي",
      payoutDestination: "01093334455",
      kycStatus: "VERIFIED",
      kycSubmittedAt: verifiedNow,
      kycReviewedAt: verifiedNow,
      commissionRate: 12.0,
      freeShippingThreshold: 1400,
      status: VendorStatus.APPROVED,
      isVerified: true,
    },
  });

  const urbanDenim = await prisma.vendor.create({
    data: {
      userId: urbanUser.id,
      storeName: "أوربان دنيم",
      slug: "urban-denim",
      logoUrl: buildBrandAssetUrl({
        kind: "logo",
        name: "URBAN",
        bg: "#1E3148",
        fg: "#F3F6FA",
      }),
      coverUrl: buildBrandAssetUrl({
        kind: "cover",
        name: "أوربان دنيم | URBAN DENIM",
        subtitle: "WIDE-LEG SELVEDGE & WASHED DENIM STUDIO",
        bg: "#1E3148",
        fg: "#F3F6FA",
      }),
      bio: "استوديو متخصص في الجينز الواسع وجواكت الدنيم المغسولة يدوياً في مصر بخياطة متينة ووزن دنيم 14 أونصة.",
      returnPolicy: "استبدال مجاني للمقاس خلال 14 يوم أو استرجاع خلال 10 أيام عبر المندوب.",
      socialHandle: "@urbandenim.eg",
      founderName: "كريم راضي",
      pickupGovernorate: "Alexandria",
      governorate: "Alexandria",
      targetAudience: "UNISEX",
      acceptedTermsAt: verifiedNow,
      pickupAddress: "42 شارع فؤاد، محطة الرمل، الإسكندرية",
      warehousePhone: "01094445566",
      payoutMethod: "BANK_TRANSFER",
      payoutAccountName: "كريم راضي السيد",
      payoutDestination: "EG380019000500000000263180002",
      payoutBankName: "CIB Egypt",
      kycStatus: "VERIFIED",
      kycSubmittedAt: verifiedNow,
      kycReviewedAt: verifiedNow,
      commissionRate: 10.0,
      freeShippingThreshold: 1800,
      status: VendorStatus.APPROVED,
      isVerified: true,
    },
  });

  // Pending brand application for immediate Admin approval testing
  await prisma.vendor.create({
    data: {
      userId: deltaUser.id,
      storeName: "دلتا لووم",
      slug: "delta-loom",
      logoUrl: buildBrandAssetUrl({
        kind: "logo",
        name: "DELTA",
        bg: "#6C584C",
        fg: "#FAF8F5",
      }),
      coverUrl: buildBrandAssetUrl({
        kind: "cover",
        name: "دلتا لووم | DELTA LOOM",
        subtitle: "ARTISANAL EGYPTIAN KNITWEAR",
        bg: "#6C584C",
        fg: "#FAF8F5",
      }),
      bio: "براند ناشئ من طنطا متخصص في التريكو والكاردجان الصيفي والشتوي بغزل مصري طبيعي 100%.",
      returnPolicy: "استبدال خلال 14 يوم واسترجاع خلال 7 أيام من تاريخ استلام الشحنة.",
      socialHandle: "@deltaloom.eg",
      founderName: "مريم حسن",
      pickupGovernorate: "Delta",
      governorate: "Delta",
      targetAudience: "WOMEN",
      acceptedTermsAt: verifiedNow,
      kycStatus: "NOT_SUBMITTED",
      commissionRate: 10.0,
      freeShippingThreshold: 1300,
      status: VendorStatus.PENDING,
      isVerified: false,
    },
  });

  console.log("📂 Seeding Categories...");
  const catMen = await prisma.category.create({
    data: { name: "رجالي", slug: "men" },
  });
  const catWomen = await prisma.category.create({
    data: { name: "حريمي", slug: "women" },
  });
  const catStreetwear = await prisma.category.create({
    data: { name: "ستريت وير", slug: "streetwear" },
  });
  const catBasics = await prisma.category.create({
    data: { name: "بيزكس", slug: "basics" },
  });

  // Subcategories (for parent-child hierarchy)
  await Promise.all([
    prisma.category.create({
      data: { name: "هوديز أوفرسايز", slug: "hoodies", parentId: catStreetwear.id },
    }),
    prisma.category.create({
      data: { name: "جينز ودنيم", slug: "denim", parentId: catMen.id },
    }),
    prisma.category.create({
      data: { name: "كيمونو وعبايات", slug: "abaya-kimono", parentId: catWomen.id },
    }),
    prisma.category.create({
      data: { name: "تيشيرتات قطن", slug: "cotton-tees", parentId: catBasics.id },
    }),
  ]);

  type SeedProductInput = {
    vendorId: string;
    brandLabel: string;
    categoryId: string;
    gender?: "MEN" | "WOMEN" | "UNISEX";
    title: string;
    slug: string;
    description: string;
    basePrice: number;
    sizeChartJson: string;
    garmentType: GarmentType;
    badge: string;
    colors: {
      colorName: string;
      colorHex: string;
      sizes: { size: ProductSize; stock: number; priceOverride?: number }[];
    }[];
  };

  const productCatalog: SeedProductInput[] = [
    // 1-4: Cairo Street
    {
      vendorId: cairoStreet.id,
      brandLabel: "CAIRO STREET",
      categoryId: catStreetwear.id,
      title: "هودي أوفرسايز وسط البلد 420 جم",
      slug: "wust-elbalad-heavy-hoodie",
      description:
        "هودي شتوي ثقيل مصنوع من قطن مصري مبطن ميلتون بوزن 420 جرام/متر، كتف ساقط وقصّة واسعة مريحة مع جيب كنغرو وخياطة مزدوجة.",
      basePrice: 1250,
      sizeChartJson: STREETWEAR_CHART,
      garmentType: "hoodie",
      badge: "420 GSM COTTON",
      colors: [
        {
          colorName: "أسود فحمي",
          colorHex: "#18181B",
          sizes: [
            { size: "S", stock: 8 },
            { size: "M", stock: 12 },
            { size: "L", stock: 0 }, // out of stock demo
            { size: "XL", stock: 6 },
          ],
        },
        {
          colorName: "رملي فاتح",
          colorHex: "#D6CBB8",
          sizes: [
            { size: "S", stock: 5 },
            { size: "M", stock: 9 },
            { size: "L", stock: 7 },
            { size: "XL", stock: 4 },
          ],
        },
        {
          colorName: "أخضر زيتوني",
          colorHex: "#445446",
          sizes: [
            { size: "M", stock: 6 },
            { size: "L", stock: 5 },
            { size: "XL", stock: 0 },
          ],
        },
      ],
    },
    {
      vendorId: cairoStreet.id,
      brandLabel: "CAIRO STREET",
      categoryId: catStreetwear.id,
      title: "تيشيرت بوكسي مطبوع — إصدار الزمالك",
      slug: "zamalek-boxy-heavy-tee",
      description:
        "تيشيرت بوكسي بقصّة مربعة عصرية ورقبة عريضة مضلعة 2.5 سم، قماش سنجل جيرسي ثقيل 260 جرام مقاوم للانكماش.",
      basePrice: 650,
      sizeChartJson: STREETWEAR_CHART,
      garmentType: "tee",
      badge: "260 GSM BOXY",
      colors: [
        {
          colorName: "أبيض عاجي",
          colorHex: "#F3EFE6",
          sizes: [
            { size: "S", stock: 10 },
            { size: "M", stock: 14 },
            { size: "L", stock: 8 },
            { size: "XL", stock: 0 },
          ],
        },
        {
          colorName: "عنابي داكن",
          colorHex: "#622532",
          sizes: [
            { size: "S", stock: 7 },
            { size: "M", stock: 11 },
            { size: "L", stock: 9 },
          ],
        },
      ],
    },
    {
      vendorId: cairoStreet.id,
      brandLabel: "CAIRO STREET",
      categoryId: catStreetwear.id,
      title: "بنطلون كارجو ريب ستوب جيوب متعددة",
      slug: "ripstop-utility-cargo-pants",
      description:
        "بنطلون كارجو واسع من قماش الريب ستوب القطني المتين، مزود بـ 6 جيوب عملية وأربطة قابلة للتعديل عند الكاحل.",
      basePrice: 1150,
      sizeChartJson: DENIM_CHART,
      garmentType: "cargo",
      badge: "RIPSTOP CARGO",
      colors: [
        {
          colorName: "كاكاو ترابي",
          colorHex: "#5C4D42",
          sizes: [
            { size: "S", stock: 5 },
            { size: "M", stock: 10 },
            { size: "L", stock: 8 },
            { size: "XL", stock: 3 },
          ],
        },
        {
          colorName: "أسود مطفي",
          colorHex: "#1C1C20",
          sizes: [
            { size: "M", stock: 9 },
            { size: "L", stock: 7 },
            { size: "XL", stock: 5 },
          ],
        },
      ],
    },
    {
      vendorId: cairoStreet.id,
      brandLabel: "CAIRO STREET",
      categoryId: catMen.id,
      title: "سويت شيرت كرو نيك مغسول — غسلة حجرية",
      slug: "stone-washed-crewneck",
      description:
        "سويت شيرت أوفرسايز بمعالجة حجرية تمنحه ملمساً ناعماً ومظهراً فينتدج فريداً مع ياقة V كلاسيكية.",
      basePrice: 980,
      sizeChartJson: STREETWEAR_CHART,
      garmentType: "crewneck",
      badge: "STONE WASHED",
      colors: [
        {
          colorName: "رمادي فحمي",
          colorHex: "#3F4146",
          sizes: [
            { size: "S", stock: 6 },
            { size: "M", stock: 9 },
            { size: "L", stock: 4 },
            { size: "XL", stock: 2 },
          ],
        },
        {
          colorName: "أزرق سحابي",
          colorHex: "#627A94",
          sizes: [
            { size: "M", stock: 7 },
            { size: "L", stock: 6 },
            { size: "XL", stock: 0 },
          ],
        },
      ],
    },

    // 5-8: Nile Basics
    {
      vendorId: nileBasics.id,
      brandLabel: "NILE BASICS",
      categoryId: catBasics.id,
      title: "تيشيرت قطن مصري فاخر 240 جم",
      slug: "egyptian-cotton-essential-tee",
      description:
        "التيشيرت الأساسي اليومي من قطن مصري 100% مغزول حلقي بوزن 240 جرام، ملمس حريري ناعم وتفصيل مثالي للاستخدام طوال العام.",
      basePrice: 480,
      sizeChartJson: BASICS_CHART,
      garmentType: "tee",
      badge: "100% EGYPTIAN COTTON",
      colors: [
        {
          colorName: "أبيض ناصع",
          colorHex: "#F4F4F0",
          sizes: [
            { size: "XS", stock: 10 },
            { size: "S", stock: 15 },
            { size: "M", stock: 18 },
            { size: "L", stock: 12 },
            { size: "XL", stock: 6 },
          ],
        },
        {
          colorName: "كحلي عميق",
          colorHex: "#1E293B",
          sizes: [
            { size: "S", stock: 9 },
            { size: "M", stock: 14 },
            { size: "L", stock: 10 },
            { size: "XL", stock: 0 },
          ],
        },
        {
          colorName: "بيج رملي",
          colorHex: "#D4C4AE",
          sizes: [
            { size: "S", stock: 8 },
            { size: "M", stock: 11 },
            { size: "L", stock: 7 },
          ],
        },
      ],
    },
    {
      vendorId: nileBasics.id,
      brandLabel: "NILE BASICS",
      categoryId: catBasics.id,
      title: "قميص أوفرشيرت كتان طبيعي",
      slug: "nile-linen-overshirt",
      description:
        "قميص كتان مصري مهوى مثالي لأجواء القاهرة الدافئة، بأزرار صدف طبيعية وجيب أمامي مائل وقصّة ريلاكسد أنيقة.",
      basePrice: 890,
      sizeChartJson: BASICS_CHART,
      garmentType: "shirt",
      badge: "PURE LINEN",
      colors: [
        {
          colorName: "أوف وايت طبيعي",
          colorHex: "#EFEAE0",
          sizes: [
            { size: "S", stock: 7 },
            { size: "M", stock: 11 },
            { size: "L", stock: 8 },
            { size: "XL", stock: 4 },
          ],
        },
        {
          colorName: "أخضر ميرمية",
          colorHex: "#6D7F6E",
          sizes: [
            { size: "S", stock: 5 },
            { size: "M", stock: 8 },
            { size: "L", stock: 6 },
          ],
        },
      ],
    },
    {
      vendorId: nileBasics.id,
      brandLabel: "NILE BASICS",
      categoryId: catBasics.id,
      title: "سويت بانتس قطن فرينش تيري واسع",
      slug: "french-terry-wide-sweatpants",
      description:
        "بنطلون رياضي من الفرينش تيري غير المبطن بوزن 360 جرام مناسب لكل الفصول، خصر مطاطي مريح وأرجل مستقيمة.",
      basePrice: 780,
      sizeChartJson: DENIM_CHART,
      garmentType: "sweatpants",
      badge: "360 GSM TERRY",
      colors: [
        {
          colorName: "رمادي هيذر",
          colorHex: "#9CA3AF",
          sizes: [
            { size: "S", stock: 9 },
            { size: "M", stock: 12 },
            { size: "L", stock: 7 },
            { size: "XL", stock: 5 },
          ],
        },
        {
          colorName: "أسود كلاسيك",
          colorHex: "#18181B",
          sizes: [
            { size: "S", stock: 6 },
            { size: "M", stock: 10 },
            { size: "L", stock: 0 },
            { size: "XL", stock: 4 },
          ],
        },
      ],
    },
    {
      vendorId: nileBasics.id,
      brandLabel: "NILE BASICS",
      categoryId: catMen.id,
      title: "كرو نيك بيزك قطن ميرسرايزد",
      slug: "mercerized-basic-crewneck",
      description:
        "سويت شيرت أساسي بلمعة خفيفة وملمس فائق النعومة بفضل معالجة الميرسرايزد للقطن المصري، لا يوبر ولا يتغير لونه.",
      basePrice: 820,
      sizeChartJson: BASICS_CHART,
      garmentType: "crewneck",
      badge: "MERCERIZED",
      colors: [
        {
          colorName: "بني إسبريسو",
          colorHex: "#3D2B24",
          sizes: [
            { size: "S", stock: 5 },
            { size: "M", stock: 9 },
            { size: "L", stock: 7 },
            { size: "XL", stock: 3 },
          ],
        },
        {
          colorName: "بيج شوفان",
          colorHex: "#E3DACB",
          sizes: [
            { size: "M", stock: 8 },
            { size: "L", stock: 6 },
          ],
        },
      ],
    },

    // 9-12: Setti Style
    {
      vendorId: settiStyle.id,
      brandLabel: "SETTI STYLE",
      categoryId: catWomen.id,
      title: "كيمونو كتان مفتوح بحزام خصر — المعادي",
      slug: "maadi-linen-wrap-kimono",
      description:
        "كيمونو أنيق وعصري من مزيج الكتان والفيسكوز الطبيعي، بأكمام واسعة وانسيابية ناعمة تناسب الإطلالات اليومية والمناسبات.",
      basePrice: 1380,
      sizeChartJson: WOMEN_CHART,
      garmentType: "abaya",
      badge: "MODEST LUXE",
      colors: [
        {
          colorName: "بيج تين",
          colorHex: "#D8C5B0",
          sizes: [
            { size: "XS", stock: 4 },
            { size: "S", stock: 9 },
            { size: "M", stock: 11 },
            { size: "L", stock: 6 },
            { size: "XL", stock: 0 },
          ],
        },
        {
          colorName: "زيتي حكيم",
          colorHex: "#55685A",
          sizes: [
            { size: "S", stock: 6 },
            { size: "M", stock: 8 },
            { size: "L", stock: 5 },
          ],
        },
      ],
    },
    {
      vendorId: settiStyle.id,
      brandLabel: "SETTI STYLE",
      categoryId: catWomen.id,
      title: "فستان ميدي بليسيه كريب حريري",
      slug: "pleated-crepe-modest-dress",
      description:
        "فستان محتشم بأكمام طويلة وقصّة مريحة عند الخصر مع كسرات طولية تمنح إطلالة مميزة وخامة غير شفافة تماماً.",
      basePrice: 1490,
      sizeChartJson: WOMEN_CHART,
      garmentType: "dress",
      badge: "SILK CREPE",
      colors: [
        {
          colorName: "تيراكوتا دافئ",
          colorHex: "#A45A45",
          sizes: [
            { size: "S", stock: 6 },
            { size: "M", stock: 10 },
            { size: "L", stock: 7 },
            { size: "XL", stock: 3 },
          ],
        },
        {
          colorName: "كحلي ليلي",
          colorHex: "#1F2A44",
          sizes: [
            { size: "S", stock: 5 },
            { size: "M", stock: 8 },
            { size: "L", stock: 4 },
          ],
        },
      ],
    },
    {
      vendorId: settiStyle.id,
      brandLabel: "SETTI STYLE",
      categoryId: catWomen.id,
      title: "بليزر حريمي أوفرسايز بياقة كلاسيك",
      slug: "relaxed-tailored-women-blazer",
      description:
        "بليزر بقصّة مريحة مبطنة بالكامل ببطانة قطنية ناعمة، مثالي للتنسيق فوق القمصان أو الفساتين لإطلالة عمل عصرية.",
      basePrice: 1650,
      sizeChartJson: WOMEN_CHART,
      garmentType: "blazer",
      badge: "TAILORED CUT",
      colors: [
        {
          colorName: "رمادي دافئ",
          colorHex: "#7C7770",
          sizes: [
            { size: "S", stock: 5 },
            { size: "M", stock: 8 },
            { size: "L", stock: 6 },
            { size: "XL", stock: 2 },
          ],
        },
        {
          colorName: "أسود فاحم",
          colorHex: "#18181B",
          sizes: [
            { size: "S", stock: 7 },
            { size: "M", stock: 0 },
            { size: "L", stock: 5 },
          ],
        },
      ],
    },
    {
      vendorId: settiStyle.id,
      brandLabel: "SETTI STYLE",
      categoryId: catWomen.id,
      title: "عباية سِتّي العملية كريب إماراتي",
      slug: "setti-everyday-crepe-abaya",
      description:
        "عباية مفتوحة بتفاصيل خياطة دقيقة وجيوب جانبية مخفية، عملية وخفيفة الحركة لكل يوم مع طرحة متناسقة.",
      basePrice: 1550,
      sizeChartJson: WOMEN_CHART,
      garmentType: "abaya",
      badge: "EVERYDAY ABAYA",
      colors: [
        {
          colorName: "موكا فاتح",
          colorHex: "#8C7362",
          sizes: [
            { size: "S", stock: 6 },
            { size: "M", stock: 9 },
            { size: "L", stock: 8 },
            { size: "XL", stock: 4 },
          ],
        },
        {
          colorName: "أسود ملكي",
          colorHex: "#121214",
          sizes: [
            { size: "S", stock: 10 },
            { size: "M", stock: 12 },
            { size: "L", stock: 9 },
          ],
        },
      ],
    },

    // 13-16: Urban Denim
    {
      vendorId: urbanDenim.id,
      brandLabel: "URBAN DENIM",
      categoryId: catMen.id,
      title: "جينز باجي وايد ليج 14 أونصة — غسلة ثلجية",
      slug: "baggy-wide-leg-14oz-jeans",
      description:
        "بنطلون جينز وايد ليج بقصّة مريحة من دنيم قطني 100% وزن 14 أونصة، مغسول بالإنزيمات لمظهر ناعم وخياطة برتقالية مزدوجة.",
      basePrice: 1350,
      sizeChartJson: DENIM_CHART,
      garmentType: "jeans",
      badge: "14 OZ DENIM",
      colors: [
        {
          colorName: "أزرق ثلجي مغسول",
          colorHex: "#5C7FA3",
          sizes: [
            { size: "S", stock: 7 },
            { size: "M", stock: 11 },
            { size: "L", stock: 9 },
            { size: "XL", stock: 0 },
            { size: "XXL", stock: 4 },
          ],
        },
        {
          colorName: "إنديجو خام داكن",
          colorHex: "#24364E",
          sizes: [
            { size: "S", stock: 6 },
            { size: "M", stock: 10 },
            { size: "L", stock: 8 },
            { size: "XL", stock: 5 },
          ],
        },
      ],
    },
    {
      vendorId: urbanDenim.id,
      brandLabel: "URBAN DENIM",
      categoryId: catStreetwear.id,
      title: "جاكيت دنيم بوكسي كروب — تراكر 90s",
      slug: "cropped-90s-denim-trucker-jacket",
      description:
        "جاكيت جينز بوكسي قصير مستوحى من تسعينات القاهرة، أزرار معدنية محفورة وجيوب صدرية بغطاء وخامة دنيم متماسكة.",
      basePrice: 1790,
      sizeChartJson: STREETWEAR_CHART,
      garmentType: "jacket",
      badge: "VINTAGE WASH",
      colors: [
        {
          colorName: "أزرق عتيق",
          colorHex: "#3F5E82",
          sizes: [
            { size: "S", stock: 4 },
            { size: "M", stock: 7 },
            { size: "L", stock: 5 },
            { size: "XL", stock: 2 },
          ],
        },
        {
          colorName: "رمادي مغسول",
          colorHex: "#4B4E54",
          sizes: [
            { size: "M", stock: 6 },
            { size: "L", stock: 4 },
            { size: "XL", stock: 0 },
          ],
        },
      ],
    },
    {
      vendorId: urbanDenim.id,
      brandLabel: "URBAN DENIM",
      categoryId: catMen.id,
      title: "جينز كاربنتر ستريت — خياطة بارزة",
      slug: "carpenter-contrast-stitch-jeans",
      description:
        "بنطلون جينز بستايل الكاربنتر مع حلقة جانبية وجيوب خلفية مزدوجة وخياطة تباين باللون البيج.",
      basePrice: 1420,
      sizeChartJson: DENIM_CHART,
      garmentType: "jeans",
      badge: "CARPENTER FIT",
      colors: [
        {
          colorName: "أسود مغسول",
          colorHex: "#2A2B30",
          sizes: [
            { size: "S", stock: 5 },
            { size: "M", stock: 8 },
            { size: "L", stock: 6 },
            { size: "XL", stock: 4 },
          ],
        },
        {
          colorName: "رملي إكرو",
          colorHex: "#DDD5C5",
          sizes: [
            { size: "M", stock: 7 },
            { size: "L", stock: 5 },
          ],
        },
      ],
    },
    {
      vendorId: urbanDenim.id,
      brandLabel: "URBAN DENIM",
      categoryId: catWomen.id,
      title: "قميص دنيم خفيف أوفرسايز حريمي",
      slug: "lightweight-denim-overshirt-women",
      description:
        "قميص جينز خفيف الوزن بوزن 8 أونصة يناسب الطبقات اليومية طوال السنة، بأزرار كبس معدنية وقصّة مريحة.",
      basePrice: 1080,
      sizeChartJson: WOMEN_CHART,
      garmentType: "shirt",
      badge: "8 OZ SHIRT",
      colors: [
        {
          colorName: "أزرق سماوي مغسول",
          colorHex: "#7A9BB8",
          sizes: [
            { size: "XS", stock: 4 },
            { size: "S", stock: 8 },
            { size: "M", stock: 10 },
            { size: "L", stock: 6 },
          ],
        },
        {
          colorName: "أبيض أوف وايت",
          colorHex: "#EFECE4",
          sizes: [
            { size: "S", stock: 5 },
            { size: "M", stock: 7 },
            { size: "L", stock: 0 },
          ],
        },
      ],
    },
  ];

  console.log("👕 Seeding 16 Products, Variants & Dynamic Color Images...");
  const createdProducts: {
    id: string;
    slug: string;
    title: string;
    vendorId: string;
    variants: { id: string; size: ProductSize; colorName: string; price: number }[];
  }[] = [];

  for (const [pIdx, p] of productCatalog.entries()) {
    const resolvedGender =
      p.gender ??
      (p.categoryId === catWomen.id
        ? "WOMEN"
        : p.categoryId === catMen.id
        ? "MEN"
        : "UNISEX");
    const product = await prisma.product.create({
      data: {
        vendorId: p.vendorId,
        categoryId: p.categoryId,
        gender: resolvedGender,
        title: p.title,
        slug: p.slug,
        description: p.description,
        basePrice: p.basePrice,
        sizeChartJson: p.sizeChartJson,
        isActive: true,
      },
    });

    const createdVariants: {
      id: string;
      size: ProductSize;
      colorName: string;
      price: number;
    }[] = [];

    for (const [cIdx, color] of p.colors.entries()) {
      const frontImgUrl = buildGarmentImageUrl({
        type: p.garmentType,
        colorHex: color.colorHex,
        brand: p.brandLabel,
        badge: p.badge,
        view: "front",
      });
      const detailImgUrl = buildGarmentImageUrl({
        type: p.garmentType,
        colorHex: color.colorHex,
        brand: p.brandLabel,
        badge: p.badge,
        view: "detail",
      });

      // Product-level main image for first color
      if (cIdx === 0) {
        await prisma.productImage.create({
          data: {
            productId: product.id,
            variantId: null,
            imageUrl: frontImgUrl,
            sortOrder: 0,
          },
        });
      }

      for (const [sIdx, s] of color.sizes.entries()) {
        const sku = `KHM-${pIdx + 1}-${cIdx + 1}-${s.size}`;
        const variant = await prisma.productVariant.create({
          data: {
            productId: product.id,
            size: s.size,
            colorName: color.colorName,
            colorHex: color.colorHex,
            sku,
            stockQuantity: s.stock,
            priceOverride: s.priceOverride ?? null,
          },
        });

        createdVariants.push({
          id: variant.id,
          size: variant.size,
          colorName: variant.colorName,
          price: s.priceOverride ?? p.basePrice,
        });

        // Attach front and detail color-synced images to the first size variant of each color
        // plus front image to each variant for effortless cart/order rendering
        await prisma.productImage.create({
          data: {
            productId: product.id,
            variantId: variant.id,
            imageUrl: frontImgUrl,
            sortOrder: cIdx * 10 + sIdx * 2 + 1,
          },
        });

        if (sIdx === 0) {
          await prisma.productImage.create({
            data: {
              productId: product.id,
              variantId: variant.id,
              imageUrl: detailImgUrl,
              sortOrder: cIdx * 10 + 2,
            },
          });
        }
      }
    }

    createdProducts.push({
      id: product.id,
      slug: product.slug,
      title: product.title,
      vendorId: product.vendorId,
      variants: createdVariants,
    });
  }

  console.log("⭐ Seeding Sample Reviews with Fit Feedback...");
  const hoodie = createdProducts[0]!;
  const tee = createdProducts[1]!;
  const nileTee = createdProducts[4]!;
  const kimono = createdProducts[8]!;
  const dress = createdProducts[9]!;
  const jeans = createdProducts[12]!;
  const jacket = createdProducts[13]!;

  await prisma.review.createMany({
    data: [
      {
        productId: hoodie.id,
        customerId: customerSara.id,
        rating: 5,
        fitFeedback: FitFeedback.TRUE_TO_SIZE,
        comment: "الخامة تقيلة جداً ومحترمة، والتقفيل ممتاز. الأوفرسايز مظبوط فعلاً.",
      },
      {
        productId: hoodie.id,
        customerId: customerYoussef.id,
        rating: 5,
        fitFeedback: FitFeedback.RUNS_LARGE,
        comment: "قماشة 420 جم دافية جداً في شتاء القاهرة، لو بتحب المقاس قريب من الجسم خد مقاس أصغر.",
      },
      {
        productId: hoodie.id,
        customerId: cairoUser.id,
        rating: 4,
        fitFeedback: FitFeedback.TRUE_TO_SIZE,
        comment: "لون الأسود الفحمي ثابت مع الغسيل وشكل الهودي شيك في اللبس.",
      },
      {
        productId: tee.id,
        customerId: customerYoussef.id,
        rating: 5,
        fitFeedback: FitFeedback.TRUE_TO_SIZE,
        comment: "قصّة البوكسي مظبوطة والرقبة مش بتوسع بعد الغسيل.",
      },
      {
        productId: nileTee.id,
        customerId: customerSara.id,
        rating: 5,
        fitFeedback: FitFeedback.TRUE_TO_SIZE,
        comment: "أحسن تيشيرت قطن مصري اشتريته أونلاين، ناعم جداً وخامته محترمة.",
      },
      {
        productId: nileTee.id,
        customerId: customerYoussef.id,
        rating: 4,
        fitFeedback: FitFeedback.RUNS_SMALL,
        comment: "المقاس ضيق سنة بسيطة على الكتفين، أنصح بمقاس أكبر لو بتحب الراحة.",
      },
      {
        productId: kimono.id,
        customerId: customerSara.id,
        rating: 5,
        fitFeedback: FitFeedback.TRUE_TO_SIZE,
        comment: "الكتان بارد ومريح في الخروج الصباحي، اللون البيج طلع زي الصور بالضبط.",
      },
      {
        productId: dress.id,
        customerId: customerSara.id,
        rating: 5,
        fitFeedback: FitFeedback.TRUE_TO_SIZE,
        comment: "الكريب انسيابي ومش شفاف نهائي، تجربة شيك جداً من سِتّي ستايل.",
      },
      {
        productId: jeans.id,
        customerId: customerYoussef.id,
        rating: 5,
        fitFeedback: FitFeedback.RUNS_LARGE,
        comment: "دنيم تقيل وأصلي 14 أونصة، الوسط أوسع حاجة بسيطة وده مريح في الستريت ستايل.",
      },
      {
        productId: jacket.id,
        customerId: customerYoussef.id,
        rating: 4,
        fitFeedback: FitFeedback.RUNS_SMALL,
        comment: "قصّة كروب ممتازة لكن الأكمام طولها مظبوط على مقاسك، لو طويل اطلب مقاس أكبر.",
      },
    ],
  });

  console.log("🎟️ Seeding Promo Codes (KHAMA10 & CAIRO15)...");
  await prisma.promoCode.createMany({
    data: [
      {
        code: "KHAMA10",
        vendorId: null,
        discountType: DiscountType.PERCENT,
        discountValue: 10,
        minOrderValue: 500,
        isActive: true,
      },
      {
        code: "CAIRO15",
        vendorId: cairoStreet.id,
        discountType: DiscountType.PERCENT,
        discountValue: 15,
        minOrderValue: 600,
        isActive: true,
      },
    ],
  });

  console.log("📦 Seeding Sample Orders (DELIVERED + CONFIRMED + PENDING_CONFIRMATION)...");
  // Order 1: DELIVERED multi-vendor order (Cairo Street + Nile Basics)
  const vHoodie = hoodie.variants[0]!; // 1250 EGP
  const vNileTee = nileTee.variants[1]!; // 480 EGP (qty 2 = 960)
  const vo1Sub = vHoodie.price; // 1250 (shipping 60 Cairo -> under 1500)
  const vo2Sub = vNileTee.price * 2; // 960 (shipping 60 Cairo -> under 1200)
  const order1Sub = vo1Sub + vo2Sub; // 2210
  const order1Ship = 60 + 60; // 120
  const order1Discount = 221; // KHAMA10 = 10%
  const order1Total = order1Sub + order1Ship - order1Discount; // 2109

  const deliveredOrder = await prisma.order.create({
    data: {
      orderNumber: "KHM-261101",
      customerId: customerSara.id,
      customerName: "سارة المنصور",
      customerPhone: "01012345678",
      shippingAddress: "14 شارع البرازيل، الزمالك",
      governorate: "Cairo",
      subtotalAmount: order1Sub,
      shippingTotal: order1Ship,
      discountAmount: order1Discount,
      totalAmount: order1Total,
      promoCodeUsed: "KHAMA10",
      status: OrderStatus.COMPLETED,
      paymentMethod: PaymentMethod.INSTAPAY,
      paymentScope: PaymentScope.FULL,
      paidAmount: order1Total,
      remainingCodAmount: 0,
      paymentReceiptUrl: "/uploads/demo-instapay-receipt.svg",
      senderReference: "sara.m@instapay",
      paymentVerificationStatus: PaymentVerificationStatus.APPROVED,
      paymentStatus: PaymentStatus.PAID,
      confirmedAt: new Date(Date.now() - 5 * 86400_000),
      vendorOrders: {
        create: [
          {
            vendorId: cairoStreet.id,
            subtotal: vo1Sub,
            shippingFee: 60,
            discountAllocated: 125,
            commissionAmount: 125, // 10% of 1250
            netPayout: 1125,
            status: VendorOrderStatus.DELIVERED,
            courierName: CourierName.BOSTA,
            trackingNumber: "BOSTA-EG-88412",
            actualShippingCost: 55,
            codCollectedAmount: 0,
            readyAt: new Date(Date.now() - 4 * 86400_000),
            shippedAt: new Date(Date.now() - 3 * 86400_000),
            deliveredAt: new Date(Date.now() - 2 * 86400_000),
            telegramNotifiedAt: new Date(Date.now() - 5 * 86400_000),
            items: {
              create: [
                {
                  variantId: vHoodie.id,
                  quantity: 1,
                  unitPrice: vHoodie.price,
                },
              ],
            },
          },
          {
            vendorId: nileBasics.id,
            subtotal: vo2Sub,
            shippingFee: 60,
            discountAllocated: 96,
            commissionAmount: 96, // 10% of 960
            netPayout: 864,
            status: VendorOrderStatus.DELIVERED,
            courierName: CourierName.MYLERZ,
            trackingNumber: "MYL-EG-44219",
            actualShippingCost: 58,
            codCollectedAmount: 0,
            readyAt: new Date(Date.now() - 4 * 86400_000),
            shippedAt: new Date(Date.now() - 3 * 86400_000),
            deliveredAt: new Date(Date.now() - 2 * 86400_000),
            telegramNotifiedAt: new Date(Date.now() - 5 * 86400_000),
            items: {
              create: [
                {
                  variantId: vNileTee.id,
                  quantity: 2,
                  unitPrice: vNileTee.price,
                },
              ],
            },
          },
        ],
      },
    },
    include: {
      vendorOrders: true,
    },
  });

  // Seed idempotent ledger entries for deliveredOrder sub-orders (UNSETTLED)
  for (const vo of deliveredOrder.vendorOrders) {
    const rate = vo.vendorId === cairoStreet.id ? 10 : 10;
    const comm = Math.round(vo.subtotal * (rate / 100) * 100) / 100;
    const net = Math.round((vo.subtotal - comm) * 100) / 100;
    await prisma.vendorLedgerEntry.create({
      data: {
        vendorId: vo.vendorId,
        vendorOrderId: vo.id,
        entryType: LedgerEntryType.ORDER_DELIVERY,
        grossAmount: vo.subtotal,
        commissionRate: rate,
        commissionAmount: comm,
        deductions: 0,
        netPayable: net,
        status: LedgerStatus.UNSETTLED,
        notes: `مستحق طلب ${deliveredOrder.orderNumber}`,
      },
    });
  }

  // Order 2: CONFIRMED / READY_FOR_PICKUP COD multi-vendor order (Setti Style + Urban Denim)
  const vKimono = kimono.variants[1]!; // 1380
  const vJeans = jeans.variants[1]!; // 1350
  const vo3Sub = vKimono.price; // 1380 (Giza shipping 60, under 1400)
  const vo4Sub = vJeans.price; // 1350 (Giza shipping 60, under 1800)
  const order2Sub = vo3Sub + vo4Sub; // 2730
  const order2Ship = 60 + 60; // 120
  const order2Total = order2Sub + order2Ship;

  await prisma.order.create({
    data: {
      orderNumber: "KHM-261102",
      customerId: customerSara.id,
      customerName: "سارة المنصور",
      customerPhone: "01012345678",
      shippingAddress: "28 شارع التحرير، الدقي",
      governorate: "Giza",
      subtotalAmount: order2Sub,
      shippingTotal: order2Ship,
      discountAmount: 0,
      totalAmount: order2Total,
      promoCodeUsed: null,
      status: OrderStatus.CONFIRMED,
      paymentMethod: PaymentMethod.COD,
      paymentScope: PaymentScope.NONE,
      paidAmount: 0,
      remainingCodAmount: order2Total,
      paymentVerificationStatus: PaymentVerificationStatus.NOT_REQUIRED,
      paymentStatus: PaymentStatus.PENDING,
      confirmedAt: new Date(Date.now() - 86400_000),
      vendorOrders: {
        create: [
          {
            vendorId: settiStyle.id,
            subtotal: vo3Sub,
            shippingFee: 60,
            discountAllocated: 0,
            commissionAmount: Math.round(vo3Sub * 0.12 * 100) / 100, // 12%
            netPayout: Math.round((vo3Sub - vo3Sub * 0.12) * 100) / 100,
            status: VendorOrderStatus.READY_FOR_PICKUP,
            readyAt: new Date(Date.now() - 43200_000),
            telegramNotifiedAt: new Date(Date.now() - 86400_000),
            trackingNumber: null,
            items: {
              create: [
                {
                  variantId: vKimono.id,
                  quantity: 1,
                  unitPrice: vKimono.price,
                },
              ],
            },
          },
          {
            vendorId: urbanDenim.id,
            subtotal: vo4Sub,
            shippingFee: 60,
            discountAllocated: 0,
            commissionAmount: Math.round(vo4Sub * 0.1 * 100) / 100, // 10%
            netPayout: Math.round((vo4Sub - vo4Sub * 0.1) * 100) / 100,
            status: VendorOrderStatus.CONFIRMED,
            telegramNotifiedAt: new Date(Date.now() - 86400_000),
            trackingNumber: null,
            items: {
              create: [
                {
                  variantId: vJeans.id,
                  quantity: 1,
                  unitPrice: vJeans.price,
                },
              ],
            },
          },
        ],
      },
    },
  });

  // Order 3: PENDING_CONFIRMATION with INSTAPAY shipping deposit pending admin review
  const vYoussefHoodie = hoodie.variants[1]!; // 1250 EGP
  const order3Sub = vYoussefHoodie.price;
  const order3Ship = 70; // Alexandria
  const order3Total = order3Sub + order3Ship;

  await prisma.order.create({
    data: {
      orderNumber: "KHM-261103",
      customerId: customerYoussef.id,
      customerName: "يوسف طارق",
      customerPhone: "01123456789",
      shippingAddress: "12 طريق الجيش، سيدي جابر، الإسكندرية",
      governorate: "Alexandria",
      subtotalAmount: order3Sub,
      shippingTotal: order3Ship,
      discountAmount: 0,
      totalAmount: order3Total,
      promoCodeUsed: null,
      status: OrderStatus.PENDING_CONFIRMATION,
      paymentMethod: PaymentMethod.INSTAPAY,
      paymentScope: PaymentScope.SHIPPING_DEPOSIT,
      paidAmount: order3Ship,
      remainingCodAmount: order3Sub,
      paymentReceiptUrl: "/uploads/demo-instapay-receipt.svg",
      senderReference: "01123456789 / IPA-99210",
      paymentVerificationStatus: PaymentVerificationStatus.PENDING_REVIEW,
      paymentStatus: PaymentStatus.PENDING,
      vendorOrders: {
        create: [
          {
            vendorId: cairoStreet.id,
            subtotal: order3Sub,
            shippingFee: order3Ship,
            discountAllocated: 0,
            commissionAmount: Math.round(order3Sub * 0.1 * 100) / 100,
            netPayout: Math.round((order3Sub - order3Sub * 0.1) * 100) / 100,
            status: VendorOrderStatus.PENDING_CONFIRMATION,
            items: {
              create: [
                {
                  variantId: vYoussefHoodie.id,
                  quantity: 1,
                  unitPrice: vYoussefHoodie.price,
                },
              ],
            },
          },
        ],
      },
    },
  });

  console.log("❤️ Seeding Wishlist Items...");
  await prisma.wishlistItem.createMany({
    data: [
      { userId: customerSara.id, productId: kimono.id },
      { userId: customerSara.id, productId: jacket.id },
    ],
  });

  await seedExtraStoresAndProducts({
    prisma,
    defaultPasswordHash: defaultPass,
    categoriesBySlug: {
      men: catMen.id,
      women: catWomen.id,
      streetwear: catStreetwear.id,
      basics: catBasics.id,
    },
    reviewerCustomerIds: [customerSara.id, customerYoussef.id],
  });

  await seedEnglishTranslations(prisma);

  await seedOutfits(prisma);

  await seedStoreRankingSignals({
    prisma,
    defaultPasswordHash: defaultPass,
  });

  console.log("✅ Seed completed successfully!");
}

main()
  .catch((e) => {
    console.error("❌ Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
