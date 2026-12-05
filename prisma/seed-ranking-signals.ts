import {
  CourierName,
  FitFeedback,
  OrderStatus,
  PaymentMethod,
  PaymentScope,
  PaymentStatus,
  PaymentVerificationStatus,
  PrismaClient,
  StoreMetricType,
  UserRole,
  VendorOrderStatus,
} from "@prisma/client";
import { computeAndPersistAllStoreRankings } from "../src/lib/ranking/OfflineRankingService";

interface StoreProfileMeta {
  governorate: string;
  courier: CourierName;
  ageDays: number;
  recentOrders: number;
  olderOrders: number;
  impressions30d: number;
  addToCart30d: number;
  prepHours: number;
  extraReviews: number[];
  codRejectionBuyerCount?: number;
}

const STORE_META_BY_SLUG: Record<string, StoreProfileMeta> = {
  "cairo-street": {
    governorate: "Cairo",
    courier: CourierName.BOSTA,
    ageDays: 140,
    recentOrders: 6,
    olderOrders: 3,
    impressions30d: 920,
    addToCart30d: 48,
    prepHours: 10,
    extraReviews: [5, 5, 5, 4],
  },
  "nile-basics": {
    governorate: "Cairo",
    courier: CourierName.TURBO,
    ageDays: 120,
    recentOrders: 5,
    olderOrders: 2,
    impressions30d: 850,
    addToCart30d: 36,
    prepHours: 12,
    extraReviews: [5, 4, 5],
    codRejectionBuyerCount: 1, // Tests unjustified COD rejection does NOT penalize store
  },
  "setti-style": {
    governorate: "Giza",
    courier: CourierName.MYLERZ,
    ageDays: 110,
    recentOrders: 4,
    olderOrders: 2,
    impressions30d: 640,
    addToCart30d: 29,
    prepHours: 14,
    extraReviews: [5, 5, 4],
  },
  "urban-denim": {
    governorate: "Cairo",
    courier: CourierName.BOSTA,
    ageDays: 95,
    recentOrders: 4,
    olderOrders: 1,
    impressions30d: 580,
    addToCart30d: 22,
    prepHours: 16,
    extraReviews: [4, 5, 4],
  },
  "alex-harbor": {
    governorate: "Alexandria",
    courier: CourierName.BOSTA,
    ageDays: 65,
    recentOrders: 3,
    olderOrders: 1,
    impressions30d: 180, // Rising low-impression high-CTR Explore candidate
    addToCart30d: 24,
    prepHours: 11,
    extraReviews: [5, 5, 5],
  },
  "maadi-linen": {
    governorate: "Cairo",
    courier: CourierName.MYLERZ,
    ageDays: 80,
    recentOrders: 3,
    olderOrders: 1,
    impressions30d: 460,
    addToCart30d: 18,
    prepHours: 15,
    extraReviews: [5, 4, 5],
  },
  "zamalek-studio": {
    governorate: "Cairo",
    courier: CourierName.SIDEUP,
    ageDays: 55,
    recentOrders: 2,
    olderOrders: 1,
    impressions30d: 410,
    addToCart30d: 16,
    prepHours: 18,
    extraReviews: [4, 5],
  },
  "shubra-clique": {
    governorate: "Cairo",
    courier: CourierName.BOSTA,
    ageDays: 42,
    recentOrders: 4,
    olderOrders: 0,
    impressions30d: 150, // Rising low-impression high-CTR Explore candidate
    addToCart30d: 22,
    prepHours: 9,
    extraReviews: [5, 5],
  },
  "dumyati-knits": {
    governorate: "Delta",
    courier: CourierName.TURBO,
    ageDays: 70,
    recentOrders: 2,
    olderOrders: 1,
    impressions30d: 350,
    addToCart30d: 14,
    prepHours: 20,
    extraReviews: [4, 4, 5],
  },
  "giza-cotton": {
    governorate: "Giza",
    courier: CourierName.BOSTA,
    ageDays: 50,
    recentOrders: 5,
    olderOrders: 1,
    impressions30d: 620,
    addToCart30d: 32,
    prepHours: 12,
    extraReviews: [5, 5, 4, 5],
  },
  "asyut-heritage": {
    governorate: "UpperEgypt",
    courier: CourierName.SIDEUP,
    ageDays: 38,
    recentOrders: 2,
    olderOrders: 0,
    impressions30d: 260,
    addToCart30d: 12,
    prepHours: 22,
    extraReviews: [5, 4],
  },
  "red-sea-flow": {
    governorate: "UpperEgypt",
    courier: CourierName.TURBO,
    ageDays: 28,
    recentOrders: 2,
    olderOrders: 0,
    impressions30d: 210,
    addToCart30d: 10,
    prepHours: 16,
    extraReviews: [4, 5],
  },
  "mohandessin-look": {
    governorate: "Giza",
    courier: CourierName.MYLERZ,
    ageDays: 60,
    recentOrders: 3,
    olderOrders: 1,
    impressions30d: 440,
    addToCart30d: 19,
    prepHours: 14,
    extraReviews: [5, 4, 5],
  },
  "portsaid-workwear": {
    governorate: "Delta",
    courier: CourierName.TURBO,
    ageDays: 45,
    recentOrders: 2,
    olderOrders: 1,
    impressions30d: 390,
    addToCart30d: 15,
    prepHours: 19,
    extraReviews: [4, 4],
  },
  "taj-linen": {
    governorate: "Giza",
    courier: CourierName.MYLERZ,
    ageDays: 10, // Cold-start (<14 days)
    recentOrders: 2,
    olderOrders: 0,
    impressions30d: 140,
    addToCart30d: 14,
    prepHours: 12,
    extraReviews: [5, 5],
  },
  "fustat-atelier": {
    governorate: "Cairo",
    courier: CourierName.SIDEUP,
    ageDays: 75,
    recentOrders: 2,
    olderOrders: 2,
    impressions30d: 510,
    addToCart30d: 17,
    prepHours: 17,
    extraReviews: [5, 4, 5],
  },
  "southside-cairo": {
    governorate: "Cairo",
    courier: CourierName.BOSTA,
    ageDays: 33,
    recentOrders: 3,
    olderOrders: 0,
    impressions30d: 310,
    addToCart30d: 16,
    prepHours: 13,
    extraReviews: [4, 5],
  },
  "october-motion": {
    governorate: "Giza",
    courier: CourierName.TURBO,
    ageDays: 8, // Cold-start (<14 days)
    recentOrders: 1,
    olderOrders: 0,
    impressions30d: 120,
    addToCart30d: 11,
    prepHours: 10,
    extraReviews: [5],
  },
  "mansoura-seams": {
    governorate: "Delta",
    courier: CourierName.BOSTA,
    ageDays: 48,
    recentOrders: 2,
    olderOrders: 1,
    impressions30d: 290,
    addToCart30d: 12,
    prepHours: 15,
    extraReviews: [4, 5],
  },
  "heliopolis-mode": {
    governorate: "Cairo",
    courier: CourierName.MYLERZ,
    ageDays: 5, // Cold-start newest store!
    recentOrders: 1,
    olderOrders: 0,
    impressions30d: 95,
    addToCart30d: 10,
    prepHours: 9,
    extraReviews: [5],
  },
};

export async function seedStoreRankingSignals(params: {
  prisma: PrismaClient;
  defaultPasswordHash: string;
}) {
  const { prisma, defaultPasswordHash } = params;
  console.log("📊 Seeding historical ranking signals & store telemetry...");

  const now = new Date();
  const msPerDay = 86_400_000;
  const msPerHour = 3_600_000;

  // Dedicated verified historical shoppers so anti-gaming 7-day rolling caps let multi-customer ratings shine cleanly
  const buyerConfigs = [
    { name: "أمير حسام", email: "amir.buyer@khama.eg", phone: "01020001001" },
    { name: "نادية شريف", email: "nadia.buyer@khama.eg", phone: "01020001002" },
    { name: "كريم أشرف", email: "karim.buyer@khama.eg", phone: "01020001003" },
    { name: "سلمى هشام", email: "salma.buyer@khama.eg", phone: "01020001004" },
    { name: "رامي عادل", email: "rami.buyer@khama.eg", phone: "01020001005" },
    { name: "مريم وائل", email: "mariam.buyer@khama.eg", phone: "01020001006" },
  ];

  const buyers = await Promise.all(
    buyerConfigs.map((b) =>
      prisma.user.create({
        data: {
          name: b.name,
          email: b.email,
          phone: b.phone,
          passwordHash: defaultPasswordHash,
          role: UserRole.CUSTOMER,
        },
      })
    )
  );

  const vendors = await prisma.vendor.findMany({
    where: { status: "APPROVED" },
    include: {
      products: {
        where: { isActive: true },
        include: {
          variants: { take: 1 },
        },
      },
    },
  });

  let orderCounter = 3001;

  for (const vendor of vendors) {
    const meta = STORE_META_BY_SLUG[vendor.slug] ?? {
      governorate: "Cairo",
      courier: CourierName.BOSTA,
      ageDays: 30,
      recentOrders: 2,
      olderOrders: 0,
      impressions30d: 250,
      addToCart30d: 10,
      prepHours: 14,
      extraReviews: [5],
    };

    const vendorCreatedAt = new Date(now.getTime() - meta.ageDays * msPerDay);
    await prisma.vendor.update({
      where: { id: vendor.id },
      data: {
        governorate: meta.governorate,
        preferredCourier: meta.courier,
        createdAt: vendorCreatedAt,
      },
    });

    const firstProd = vendor.products[0];
    const firstVar = firstProd?.variants[0];
    if (!firstProd || !firstVar) continue;

    // Historical recent & older Delivered+Paid orders from distinct verified customers
    const orderOffsetsDays: number[] = [];
    for (let i = 0; i < meta.recentOrders; i++) {
      orderOffsetsDays.push(2 + i * 4);
    }
    for (let i = 0; i < meta.olderOrders; i++) {
      orderOffsetsDays.push(36 + i * 10);
    }

    for (let idx = 0; idx < orderOffsetsDays.length; idx++) {
      const buyer = buyers[idx % buyers.length]!;
      const prodForOrder = vendor.products[idx % vendor.products.length]!;
      const varForOrder = prodForOrder.variants[0] ?? firstVar;
      const orderTime = new Date(
        now.getTime() - orderOffsetsDays[idx]! * msPerDay
      );
      const confirmedAt = new Date(orderTime.getTime() + 2 * msPerHour);
      const readyAt = new Date(
        confirmedAt.getTime() + meta.prepHours * msPerHour
      );
      const shippedAt = new Date(readyAt.getTime() + 6 * msPerHour);
      const deliveredAt = new Date(shippedAt.getTime() + 24 * msPerHour);

      orderCounter += 1;
      const subtotal = prodForOrder.basePrice;
      const commission = Math.round(subtotal * (vendor.commissionRate / 100) * 100) / 100;

      await prisma.order.create({
        data: {
          orderNumber: `KHM-H${orderCounter}`,
          customerId: buyer.id,
          customerName: buyer.name,
          customerPhone: buyer.phone,
          shippingAddress: "طلب تاريخي مكتمل",
          governorate: meta.governorate,
          subtotalAmount: subtotal,
          shippingTotal: 60,
          discountAmount: 0,
          totalAmount: subtotal + 60,
          status: OrderStatus.COMPLETED,
          paymentMethod: PaymentMethod.COD,
          paymentScope: PaymentScope.NONE,
          paidAmount: subtotal + 60,
          remainingCodAmount: 0,
          paymentVerificationStatus: PaymentVerificationStatus.NOT_REQUIRED,
          paymentStatus: PaymentStatus.PAID,
          confirmedAt,
          createdAt: orderTime,
          vendorOrders: {
            create: [
              {
                vendorId: vendor.id,
                subtotal,
                shippingFee: 60,
                discountAllocated: 0,
                commissionAmount: commission,
                netPayout: Math.round((subtotal - commission) * 100) / 100,
                status: VendorOrderStatus.DELIVERED,
                courierName: meta.courier,
                trackingNumber: `RANK-${orderCounter}`,
                readyAt,
                shippedAt,
                deliveredAt,
                items: {
                  create: [
                    {
                      variantId: varForOrder.id,
                      quantity: 1,
                      unitPrice: subtotal,
                    },
                  ],
                },
              },
            ],
          },
        },
      });
    }

    // Optional buyer COD rejection to demonstrate zero store penalty
    if (meta.codRejectionBuyerCount && meta.codRejectionBuyerCount > 0) {
      const buyer = buyers[buyers.length - 1]!;
      orderCounter += 1;
      await prisma.order.create({
        data: {
          orderNumber: `KHM-COD-${orderCounter}`,
          customerId: buyer.id,
          customerName: buyer.name,
          customerPhone: buyer.phone,
          shippingAddress: "عنوان تجربة رفض COD",
          governorate: "Giza",
          subtotalAmount: firstProd.basePrice,
          shippingTotal: 60,
          discountAmount: 0,
          totalAmount: firstProd.basePrice + 60,
          status: OrderStatus.CANCELLED,
          paymentMethod: PaymentMethod.COD,
          paymentScope: PaymentScope.NONE,
          paidAmount: 0,
          remainingCodAmount: firstProd.basePrice + 60,
          paymentVerificationStatus: PaymentVerificationStatus.NOT_REQUIRED,
          paymentStatus: PaymentStatus.FAILED,
          createdAt: new Date(now.getTime() - 4 * msPerDay),
          vendorOrders: {
            create: [
              {
                vendorId: vendor.id,
                subtotal: firstProd.basePrice,
                shippingFee: 60,
                discountAllocated: 0,
                commissionAmount: 0,
                netPayout: 0,
                status: VendorOrderStatus.CANCELLED,
                cancelReason: "UNJUSTIFIED_COD_REJECTION",
                cancelledByUserRole: UserRole.CUSTOMER,
                cancelledAfterConfirm: false,
                items: {
                  create: [
                    {
                      variantId: firstVar.id,
                      quantity: 1,
                      unitPrice: firstProd.basePrice,
                    },
                  ],
                },
              },
            ],
          },
        },
      });
    }

    // Verified reviews linked to historical Delivered+Paid buyers
    const reviewRows = meta.extraReviews.map((rating, idx) => ({
      productId: vendor.products[idx % vendor.products.length]!.id,
      customerId: buyers[idx % buyers.length]!.id,
      rating,
      fitFeedback: FitFeedback.TRUE_TO_SIZE,
      comment: "خامة ممتازة ومقاس مضبوط وتوصيل سريع",
      createdAt: new Date(now.getTime() - (idx + 1) * 2 * msPerDay),
    }));
    if (reviewRows.length > 0) {
      await prisma.review.createMany({ data: reviewRows });
    }

    // Metric events for conversion rate & rising-store CTR detection
    const metricEvents: Array<{
      vendorId: string;
      eventType: StoreMetricType;
      createdAt: Date;
    }> = [];
    const impSampleCount = Math.min(200, Math.round(meta.impressions30d / 5));
    // Actually store exact representative count cleanly by creating scaled counts (1 row = 1 impression up to reasonable SQLite seed volume, max 920 rows total -> let's store direct count up to 1000 rows per store? 20*400 = 8000 rows in createMany takes ~40ms on SQLite!)
    for (let i = 0; i < meta.impressions30d; i++) {
      metricEvents.push({
        vendorId: vendor.id,
        eventType: StoreMetricType.IMPRESSION,
        createdAt: new Date(now.getTime() - ((i % 25) + 1) * msPerDay),
      });
    }
    void impSampleCount;
    for (let i = 0; i < meta.addToCart30d; i++) {
      metricEvents.push({
        vendorId: vendor.id,
        eventType: StoreMetricType.ADD_TO_CART,
        createdAt: new Date(now.getTime() - ((i % 20) + 1) * msPerDay),
      });
    }
    if (metricEvents.length > 0) {
      await prisma.storeMetricEvent.createMany({ data: metricEvents });
    }
  }

  console.log("🧮 Computing Layer 1 Offline Store Rankings...");
  const ranked = await computeAndPersistAllStoreRankings(prisma);
  console.log(`🏆 Persisted Layer 1 rankings for ${ranked.length} stores.`);
}
