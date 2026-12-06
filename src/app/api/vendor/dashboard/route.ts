import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireVendorSession } from "@/lib/auth";
import { roundMoney } from "@/lib/constants";
import { formatOutfitDTO, OUTFIT_QUERY_INCLUDE } from "@/lib/outfits";
import { TelegramService } from "@/lib/telegram";
import { evaluateVendorPublishingReadiness } from "@/lib/vendor-onboarding";

export async function GET() {
  try {
    const auth = await requireVendorSession();
    if (!auth.user) return auth.errorResponse;

    const vendor = await prisma.vendor.findUnique({
      where: { id: auth.vendor.id },
    });

    if (!vendor) {
      return NextResponse.json({ error: "البراند غير موجود" }, { status: 404 });
    }

    const telegramLinkToken =
      vendor.telegramLinkToken ??
      (await TelegramService.ensureVendorLinkToken(vendor.id));

    const [vendorOrders, products, returns, promoCodes, categories, outfits] =
      await Promise.all([
        prisma.vendorOrder.findMany({
          where: {
            vendorId: vendor.id,
            status: { not: "PENDING_CONFIRMATION" },
          },
          orderBy: { updatedAt: "desc" },
          include: {
            order: {
              select: {
                id: true,
                orderNumber: true,
                customerName: true,
                customerPhone: true,
                shippingAddress: true,
                governorate: true,
                paymentMethod: true,
                paymentScope: true,
                paymentStatus: true,
                createdAt: true,
              },
            },
            items: {
              include: {
                variant: {
                  include: {
                    product: {
                      select: {
                        id: true,
                        title: true,
                        titleEn: true,
                        slug: true,
                      },
                    },
                    images: { orderBy: { sortOrder: "asc" }, take: 1 },
                  },
                },
              },
            },
          },
        }),
        prisma.product.findMany({
          where: { vendorId: vendor.id },
          orderBy: { createdAt: "desc" },
          include: {
            category: {
              select: { id: true, name: true, nameEn: true, slug: true },
            },
            variants: { orderBy: [{ colorName: "asc" }, { size: "asc" }] },
            images: { orderBy: { sortOrder: "asc" }, take: 2 },
          },
        }),
        prisma.returnRequest.findMany({
          where: { vendorOrder: { vendorId: vendor.id } },
          orderBy: { createdAt: "desc" },
          include: {
            customer: { select: { id: true, name: true, phone: true } },
            vendorOrder: {
              select: {
                id: true,
                status: true,
                order: { select: { orderNumber: true } },
              },
            },
            orderItem: {
              include: {
                variant: {
                  include: {
                    product: {
                      select: {
                        id: true,
                        title: true,
                        titleEn: true,
                        slug: true,
                      },
                    },
                  },
                },
              },
            },
          },
        }),
        prisma.promoCode.findMany({
          where: { vendorId: vendor.id },
          orderBy: { code: "asc" },
        }),
        prisma.category.findMany({
          orderBy: { name: "asc" },
        }),
        prisma.outfit.findMany({
          where: { vendorId: vendor.id },
          orderBy: { createdAt: "desc" },
          include: OUTFIT_QUERY_INCLUDE,
        }),
      ]);

    const nonCancelledOrders = vendorOrders.filter(
      (vo) => vo.status !== "CANCELLED" && vo.status !== "RETURNED"
    );
    const totalSales = roundMoney(
      nonCancelledOrders.reduce((sum, vo) => sum + vo.subtotal, 0)
    );
    const totalCommission = roundMoney(
      nonCancelledOrders.reduce((sum, vo) => sum + vo.commissionAmount, 0)
    );
    const netPayout = roundMoney(
      nonCancelledOrders.reduce((sum, vo) => sum + vo.netPayout, 0)
    );
    const activeOrdersCount = vendorOrders.filter((vo) =>
      ["CONFIRMED", "READY_FOR_PICKUP", "SHIPPED"].includes(vo.status)
    ).length;

    return NextResponse.json({
      vendor: { ...vendor, telegramLinkToken },
      readiness: evaluateVendorPublishingReadiness(vendor),
      kpis: {
        totalSales,
        totalCommission,
        netPayout,
        activeOrdersCount,
      },
      vendorOrders,
      products,
      returns,
      promoCodes,
      categories,
      outfits: outfits.map(formatOutfitDTO),
    });
  } catch {
    return NextResponse.json(
      { error: "تعذر تحميل بيانات لوحة التاجر" },
      { status: 500 }
    );
  }
}
